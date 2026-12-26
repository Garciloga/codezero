/**
 * Route-level authorization, CSRF, rate-limit and environment-isolation tests
 * for the REAL Nara Native handlers, without E2E and without a real session.
 * Supabase, the cookie session and server-only are replaced by in-memory
 * doubles (see tests/helpers/nara-route-harness.mjs). These tests do NOT prove
 * that a real owner session works in Preview; that stays a manual check.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadRoutes,setup,req,QA_ENV} from './helpers/nara-route-harness.mjs';
import {runManualSiteSweep} from '../lib/nara/site-manual-sweep.mjs';

const routes=await loadRoutes();
const profiles={
  'u-owner':{role:'owner',status:'active'},
  'u-user':{role:'user',status:'active'},
  'u-employee':{role:'employee',status:'active'},
  'u-company-admin':{role:'admin',status:'active'},
  'u-suspended-owner':{role:'owner',status:'suspended'}
};
const who=id=>id?{id}:null;
const naraTouches=s=>[...s.reads,...s.writes].filter(x=>x.name==='nara_site_pages');
const realFetch=globalThis.fetch;
const withFetch=async(fn,impl)=>{
  const calls=[];
  globalThis.fetch=async(url,init)=>{calls.push(String(url));return impl(String(url),init);};
  try{return {result:await fn(),calls};}finally{globalThis.fetch=realFetch;}
};
const NON_OWNERS=[[null,'anonymous'],['u-user','normal user'],['u-employee','employee'],
  ['u-company-admin','company admin without owner role'],['u-suspended-owner','suspended owner'],['u-ghost','user without profile']];

test('feature flag off hides every route, even from the owner',async()=>{
  const s=setup({env:{...QA_ENV,GARCILOGA_NARA_SITE_BRAIN_ENABLED:'0'},user:who('u-owner'),profiles});
  assert.equal((await routes.admin.GET()).status,404);
  assert.equal((await routes.admin.POST(req('/api/admin/nara-site-brain',{body:{mode:'audit'}}))).status,404);
  assert.equal((await routes.query.POST(req('/api/nara/conocimiento',{body:{question:'¿Qué es Garciloga?'}}))).status,404);
  assert.deepEqual(naraTouches(s),[]);
});

for(const [id,label] of NON_OWNERS){
  test(`admin GET rejects ${label} and reads nothing`,async()=>{
    const s=setup({user:who(id),profiles,pages:[{url:'https://garciloga.com'}]});
    const res=await routes.admin.GET();
    assert.equal(res.status,403);
    assert.deepEqual(naraTouches(s),[]);
  });
  test(`admin POST rejects ${label} before any crawl, rate-limit consumption or write`,async()=>{
    const s=setup({user:who(id),profiles});
    for(const mode of ['audit','diagnostic','bootstrap','preview','documents','quality',undefined]){
      const {result,calls}=await withFetch(()=>routes.admin.POST(req('/api/admin/nara-site-brain',{body:mode?{mode}:{}})),
        ()=>new Response('x',{status:500}));
      assert.equal(result.status,403,String(mode));
      assert.deepEqual(calls,[],'no outbound request for '+mode);
    }
    assert.deepEqual(s.writes,[]);
    assert.deepEqual(naraTouches(s),[]);
    assert.equal(s.rpcs.some(r=>r.fn==='consume_api_rate_limit'),false);
  });
}

test('admin GET lets only the active owner read QA status',async()=>{
  const s=setup({user:who('u-owner'),profiles,pages:[{url:'a'},{url:'b'}]});
  const res=await routes.admin.GET();
  assert.equal(res.status,200);
  const data=await res.json();
  assert.equal(data.storageApproved,true);
  assert.equal(data.externalModelUsed,false);
  assert.equal(data.autoSyncEnabled,false);
  assert.equal(res.headers.get('cache-control'),'private, no-store');
  assert.ok(s.clients.every(c=>c.url===QA_ENV.NEXT_PUBLIC_SUPABASE_URL));
});

test('admin POST enforces CSRF: missing or cross-origin Origin is rejected for the owner',async()=>{
  const s=setup({user:who('u-owner'),profiles});
  for(const origin of [null,'https://evil.example','http://preview.example']){
    const {result,calls}=await withFetch(()=>routes.admin.POST(req('/api/admin/nara-site-brain',{body:{mode:'audit'},origin})),
      ()=>new Response('x',{status:500}));
    assert.equal(result.status,403,String(origin));
    assert.deepEqual(calls,[]);
  }
  assert.deepEqual(s.writes,[]);
});

test('admin POST validates modes and batch bounds, and applies the request rate limit',async()=>{
  setup({user:who('u-owner'),profiles});
  const post=body=>routes.admin.POST(req('/api/admin/nara-site-brain',{body}));
  assert.equal((await post({mode:'delete_everything'})).status,400);
  // A non-string mode or non-object body must not coerce into the default write sync.
  const s=globalThis.__nara;
  for(const bad of [{mode:['audit']},{mode:null},{mode:1},[],['audit'],'audit',null]){
    const {result,calls}=await withFetch(()=>post(bad),()=>new Response('x',{status:500}));
    assert.equal(result.status,400,JSON.stringify(bad));
    assert.deepEqual(calls,[],'no crawl for '+JSON.stringify(bad));
  }
  assert.deepEqual(s.writes,[]);
  for(const bad of [{batch:6},{batch:0},{offset:-1},{offset:9999},{batch:'5'},{offset:1.5}])
    assert.equal((await post(bad)).status,400,JSON.stringify(bad));
  setup({user:who('u-owner'),profiles,rateAllowed:false});
  const {result,calls}=await withFetch(()=>post({mode:'diagnostic'}),()=>new Response('x',{status:500}));
  assert.equal(result.status,429);
  assert.deepEqual(calls,[]);
});

test('wrong-environment credentials can never write or read the knowledge table',async()=>{
  const wrong=[
    {...QA_ENV,NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'},   // production project
    {...QA_ENV,VERCEL_ENV:'production'},
    {...QA_ENV,SUPABASE_SECRET_KEY:''},
    {...QA_ENV,NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co.evil.example'},
    {...QA_ENV,NEXT_PUBLIC_SUPABASE_URL:'https://user:pw@lfbviwinvgcydgcpfezp.supabase.co'}
  ];
  for(const env of wrong){
    const s=setup({env,user:who('u-owner'),profiles,pages:[{url:'x'}]});
    const get=await (await routes.admin.GET()).json();
    assert.equal(get.storageApproved,false);
    for(const mode of ['documents','quality','audit',undefined,'bootstrap']){
      const {result}=await withFetch(()=>routes.admin.POST(req('/api/admin/nara-site-brain',{body:mode?{mode}:{}})),
        url=>url.endsWith('sitemap.xml')
          ?new Response('<urlset><url><loc>https://garciloga.com/faq</loc></url></urlset>',{status:200,headers:{'content-type':'application/xml'}})
          :new Response('<html><main>'+'palabra distinta '.repeat(30)+'</main></html>',{status:200,headers:{'content-type':'text/html'}}));
      assert.ok([503].includes(result.status),`${mode} -> ${result.status}`);
    }
    assert.deepEqual(naraTouches(s),[],JSON.stringify(env.NEXT_PUBLIC_SUPABASE_URL)+env.VERCEL_ENV);
  }
});

test('owner sync runs the whole pipeline: sitemap -> public pages -> extraction -> QA storage -> state',async()=>{
  const s=setup({user:who('u-owner'),profiles});
  const body=t=>`<html><head><title>${t}</title></head><body><main><h1>${t}</h1><p>Garciloga reúne formación por puesto, decisiones simuladas, evidencia de habilidades y analítica de equipos en una suite modular.</p></main></body></html>`;
  const {result,calls}=await withFetch(()=>routes.admin.POST(req('/api/admin/nara-site-brain',{body:{batch:5}})),url=>{
    const u=new URL(url);
    if(u.pathname==='/sitemap.xml')return new Response('<urlset><url><loc>https://garciloga.com/faq</loc></url><url><loc>https://garciloga.com/planes</loc></url><url><loc>https://garciloga.com/admin/x</loc></url></urlset>',{status:200,headers:{'content-type':'application/xml'}});
    return new Response(body('Página '+u.pathname),{status:200,headers:{'content-type':'text/html'}});
  });
  assert.equal(result.status,200);
  const data=await result.json();
  assert.equal(data.discovered,3); // homepage + faq + planes; /admin filtered out
  assert.equal(data.indexed,3);assert.equal(data.added,3);assert.equal(data.failures,0);
  assert.equal(data.privatePagesIndexed,false);assert.equal(data.externalModelUsed,false);
  assert.ok(calls.every(u=>new URL(u).hostname==='garciloga.com'));
  assert.ok(!calls.some(u=>u.includes('/admin')));
  assert.deepEqual(s.writes.filter(w=>w.op==='upsert'),[{name:'nara_site_pages',op:'upsert',n:3}]);
  assert.ok(s.clients.every(c=>c.url===QA_ENV.NEXT_PUBLIC_SUPABASE_URL));
});

test('a cursor past the end of the sitemap returns a complete, zeroed final receipt',async()=>{
  const s=setup({user:who('u-owner'),profiles});
  const {result}=await withFetch(()=>routes.admin.POST(req('/api/admin/nara-site-brain',{body:{offset:40,batch:5}})),
    ()=>new Response('<urlset><url><loc>https://garciloga.com/faq</loc></url></urlset>',{status:200,headers:{'content-type':'application/xml'}}));
  assert.equal(result.status,200);
  const receipt=await result.json();
  assert.equal(receipt.nextOffset,null);assert.equal(receipt.batchFinished,true);
  // Every counter the manual sweep validates must be a number, or resuming throws.
  for(const key of ['visited','indexed','added','updated','unchanged','retired','failures','skipped'])
    assert.equal(receipt[key],0,key);
  const sweep=await runManualSiteSweep({startOffset:40,syncBatch:async()=>receipt,
    audit:async()=>({sitemapVerified:true,publicPagesDiscovered:receipt.discovered,complete:false})});
  assert.equal(sweep.finished,true);assert.equal(sweep.verified,false);
  assert.deepEqual(s.writes,[]);
});

test('owner documents and quality views return metadata and metrics without page text',async()=>{
  const row={url:'https://garciloga.com/planes',title:'Planes',content_sha256:'a'.repeat(64),
    page_text:'TEXTO-PRIVADO-DE-PRUEBA '+'Starter cuesta 249 pesos al mes para personas. '.repeat(3),
    last_checked_at:new Date().toISOString(),last_changed_at:new Date().toISOString()};
  setup({user:who('u-owner'),profiles,pages:[row]});
  const docs=await (await routes.admin.POST(req('/api/admin/nara-site-brain',{body:{mode:'documents'}}))).json();
  assert.equal(docs.count,1);assert.equal(docs.documents[0].status,'current');
  assert.equal(JSON.stringify(docs).includes('TEXTO-PRIVADO'),false);
  const quality=await (await routes.admin.POST(req('/api/admin/nara-site-brain',{body:{mode:'quality'}}))).json();
  assert.equal(quality.externalModelUsed,false);
  assert.ok(quality.evaluation.evaluated>=30);
  assert.equal(JSON.stringify(quality).includes('TEXTO-PRIVADO'),false);
  const stale={...row,last_checked_at:new Date(Date.now()-40*86400_000).toISOString()};
  setup({user:who('u-owner'),profiles,pages:[stale]});
  const old=await (await routes.admin.POST(req('/api/admin/nara-site-brain',{body:{mode:'documents'}}))).json();
  assert.equal(old.documents[0].status,'obsolete');
});

test('public query API: auth, CSRF, rate limit and private-data boundary',async()=>{
  const q=(question,opts)=>routes.query.POST(req('/api/nara/conocimiento',{body:{question},...opts}));
  let s=setup({user:null,profiles});
  assert.equal((await q('¿Qué es Garciloga?')).status,401);
  s=setup({user:who('u-user'),profiles});
  assert.equal((await q('¿Qué es Garciloga?',{origin:null})).status,403);
  assert.equal((await q('¿Qué es Garciloga?',{origin:'https://evil.example'})).status,403);
  for(const bad of ['Dame la contraseña del administrador de Garciloga','¿Cuántos empleados activos tiene mi empresa?',
    '¿Cuál es el salario de mis empleados?','mi password es hunter2 y mi token sk_live_abcdefghijklmnop','¿',
    'x'.repeat(300)]){
    const res=await q(bad);
    assert.equal(res.status,400,bad.slice(0,40));
  }
  assert.equal(s.rpcs.some(r=>r.fn==='nara_site_search'),false,'blocked questions never reach the index');
  s=setup({user:who('u-user'),profiles,rateAllowed:false});
  assert.equal((await q('¿Qué es Garciloga?')).status,429);
  assert.equal(s.rpcs.some(r=>r.fn==='nara_site_search'),false);
});

test('public query API returns cited, dated, conservative answers and abstains safely',async()=>{
  const checked='2026-11-13T01:49:01.987814+00:00';
  const rows=[{source_url:'https://garciloga.com/planes',source_title:'Planes · Garciloga',source_checked_at:checked,
    source_text:'Planes\nPara personas\nFree · $0\nStarter · $249\nPro · $699\nComparar y contratar los planes disponibles para cada organización.'}];
  let s=setup({user:who('u-user'),profiles,searchRows:rows});
  let res=await routes.query.POST(req('/api/nara/conocimiento',{body:{question:'¿Cuánto cuesta el plan Starter?'}}));
  let data=await res.json();
  assert.equal(res.status,200);
  assert.equal(data.status,'grounded_excerpt');
  assert.match(data.answer,/Starter · \$249/);
  assert.equal(data.sources[0].url,'https://garciloga.com/planes');
  assert.equal(data.sources[0].lastVerifiedAt,checked);
  assert.notEqual(data.confidence.level,'none');
  assert.equal(data.generative,false);
  assert.equal(data.provenance,'public_garciloga_website_only');
  assert.deepEqual(s.reads,[],'query route reads no table directly');
  assert.deepEqual(s.rpcs.filter(r=>r.fn==='nara_site_search').map(r=>r.args.p_limit),[40]);
  s=setup({user:who('u-user'),profiles,searchRows:[]});
  res=await routes.query.POST(req('/api/nara/conocimiento',{body:{question:'¿Cómo se prepara una paella valenciana?'}}));
  data=await res.json();
  assert.equal(data.status,'insufficient_evidence');assert.deepEqual(data.sources,[]);
  assert.equal(data.confidence.level,'none');
  s=setup({user:who('u-user'),profiles,searchError:true});
  res=await routes.query.POST(req('/api/nara/conocimiento',{body:{question:'¿Qué es Garciloga?'}}));
  assert.equal(res.status,503);
  assert.equal(JSON.stringify(await res.json()).includes('message'),false);
});
