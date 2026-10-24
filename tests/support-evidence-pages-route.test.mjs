import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import * as pages from '../lib/support-evidence-pagination.mjs';
import * as journal from '../lib/support-evidence-journal.mjs';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const userId='00000000-0000-4000-8000-000000000001';
const item=i=>{
  const evidence_id='00000000-0000-4000-8000-'+i.toString(16).padStart(12,'0');
  return {scan_id:i,owner_id:userId,evidence_id,
    storage_path:userId+'/'+evidence_id+'.webp',sha256:'a'.repeat(64),created_at:'2026-10-01T10:00:00.000Z'};
};
const all=Array.from({length:225},(_,i)=>item(i+1));
const flags={CODEZERO_ENVIRONMENT:'sandbox',GARCILOGA_SUPPORT_OPERATOR_DESK:'1',
  GARCILOGA_SUPPORT_EVIDENCE_JOURNAL:'1',GARCILOGA_SUPPORT_EVIDENCE_PAGES:'1'};
async function withFlags(changes,fn){
  const old=Object.fromEntries(Object.keys(flags).map(k=>[k,process.env[k]]));
  Object.assign(process.env,flags,changes);
  try{return await fn()}finally{for(const [k,v] of Object.entries(old))
    if(v===undefined)delete process.env[k];else process.env[k]=v;}
}
function create({items=all,allowed=true,authed=true,throttled=false,referenceTruncated=false,
   linkedPaths=[],corrupt=false,truncateAt=null}={}){
  const calls={journalQueries:0,referenceQueries:0,role:0,storage:0};
  const query=(table)=>{
    const state={limit:null,gt:null,lte:null,asc:true,select:''};
    const q={
      select(columns){state.select=columns;return this},
      order(_col,opts){state.asc=opts.ascending;return this},
      gt(_field,v){state.gt=v;return this},
      lte(_field,v){state.lte=v;return this},
      in(_field,paths){state.paths=paths;return this},
      limit(n){state.limit=n;return this},
      maybeSingle(){return Promise.resolve(this._out(true))},
      _out(single=false){
        if(table==='support_tickets'){
          calls.referenceQueries++;
          const data=linkedPaths.filter(p=>state.paths.includes(p)).map(evidence_path=>({evidence_path}));
          return {data,count:data.length+(referenceTruncated?1:0),error:null};
        }
        calls.journalQueries++;
        const matching=items.filter(x=> (state.gt===null||x.scan_id>state.gt) &&
          (state.lte===null||x.scan_id<=state.lte))
          .sort((a,b)=>(state.asc?1:-1)*(a.scan_id-b.scan_id));
        let data=matching.slice(0,truncateAt??state.limit);
        if(corrupt && state.select.includes('owner_id')) data=[{...data[0],scan_id:0}];
        return single ? {data:data[0]??null,error:null}: {data,error:null,count:matching.length};
      },
      then(resolve,reject){return Promise.resolve(this._out()).then(resolve,reject)}
    };return q;
  };
  const admin={from:query,storage:{from:()=>{calls.storage++;throw Error('Forbidden Storage')}}};
  const mocks={
    '../../../../../../lib/supabase-server':{createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user:authed?{id:userId}:null},error:null})}})},
    '../../../../../../lib/admin':{createAdminSupabase:()=>admin,requireAdmin:async()=>{calls.role++;if(!allowed)throw Error('FORBIDDEN')}},
    '../../../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:!throttled,retry_after_seconds:60})},
    '../../../../../../lib/support-evidence-journal.mjs':journal,
    '../../../../../../lib/support-evidence-pagination.mjs':pages,
  };
  const source=readFileSync(new URL('../app/api/admin/support/evidence-review/pages/route.ts',import.meta.url),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{}};
  new Function('require','module','exports',code)(name=>{
    if(!Object.hasOwn(mocks,name))throw Error('UNEXPECTED_IMPORT '+name);return mocks[name];
  },module,module.exports);
  const invoke=(req)=>withFlags({},()=>module.exports.GET(req));
  const GET=(token)=>invoke(new Request('https://qa.invalid/api/admin/support/evidence-review/pages'+(token===undefined?'':'?cursor='+encodeURIComponent(token))));
  return {GET,invoke,calls};
}
test('first page uses snapshot and returns only bounded aggregate counts',async()=>{
  const app=create();const resp=await app.GET();assert.equal(resp.status,200);
  const j=await resp.json();assert.deepEqual([j.scanned,j.reviewUnlinked,j.hasMore,j.nextCursor],[100,100,true,'225.100']);
  assert.equal(j.deletionEnabled,false);assert.equal(j.linked,0);
  assert.equal(resp.headers.get('cache-control'),'private, no-store');
  assert.doesNotMatch(JSON.stringify(j),new RegExp(userId));assert.equal(app.calls.storage,0);
});
test('three pages traverse 225 records without duplicates, always using fixed snapshot',async()=>{
  const app=create();let cursor,scanned=0;
  for(const expected of [100,100,25]){
    const r=await app.GET(cursor);assert.equal(r.status,200);const j=await r.json();
    assert.equal(j.scanned,expected);scanned+=j.scanned;cursor=j.nextCursor;
  }
  assert.equal(scanned,225);assert.equal(cursor,null);
});
test('records created after initial snapshot cannot leak into an existing scan',async()=>{
  const first=await create().GET();const token=(await first.json()).nextCursor;
  const newData=[...all,...Array.from({length:20},(_,i)=>item(i+226))];
  const j=await (await create({items:newData}).GET(token)).json();
  assert.equal(j.nextCursor,'225.200');assert.equal(j.scanned,100);
});
test('unauthorized, unauthenticated and throttled request never query the journal',async()=>{
  for(const opts of [{allowed:false},{authed:false},{throttled:true}]){
    const a=create(opts);const r=await a.GET();
    assert.ok([401,404,429].includes(r.status));assert.equal(a.calls.journalQueries,0);
  }
});
test('malformed cursor and duplicate cursor parameter are rejected',async()=>{
  const a=create();assert.equal((await a.GET('garbage')).status,400);
  const r=await a.invoke(new Request('https://qa.invalid/api/admin/support/evidence-review/pages?cursor=25.10&cursor=25.20'));
  assert.equal(r.status,400);assert.equal(a.calls.journalQueries,0);
});
test('incomplete linked-ticket read fails closed without orphan classification',async()=>{
  const a=create({referenceTruncated:true});assert.equal((await a.GET()).status,503);
  assert.equal(a.calls.storage,0);
});
test('invalid or unordered returned scan IDs fail closed',async()=>{
  const a=create({corrupt:true});assert.equal((await a.GET()).status,503);
});
test('linked evidence is counted separately and never emitted to response',async()=>{
  const a=create({linkedPaths:[item(1).storage_path,item(2).storage_path]});
  const j=await(await a.GET()).json();assert.equal(j.linked,2);assert.equal(j.reviewUnlinked,98);
});
test('zero-journal case returns exact empty summary without querying refs',async()=>{
  const a=create({items:[]});const j=await(await a.GET()).json();
  assert.equal(j.scanned,0);assert.equal(j.nextCursor,null);assert.equal(a.calls.referenceQueries,0);
});

test('journal read truncated by PostgREST row cap fails closed',async()=>{
  const app=create({truncateAt:75});const r=await app.GET();
  assert.equal(r.status,503);assert.equal(app.calls.referenceQueries,0);
});
