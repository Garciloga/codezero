/** Case 2 (renewal-scope): browser → actual Route Handlers → actual service → disposable PostgreSQL.
 * Identity, rate limit and the review RPC transport are simulated; the candidate is built by the real
 * evidenceCandidate from the stored attempt. The SQL side is covered by detroid-evidence-db-check.
 */
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import ts from 'typescript';
import webpackPackage from 'next/dist/compiled/webpack/webpack.js';
import {chromium} from 'playwright';
import {expect} from '@playwright/test';
import {PGlite} from '@electric-sql/pglite';
import {loadTs} from '../tests/helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {playableCase,RENEWAL_CASE} from '../lib/detroid/campaign.ts';
import {evidenceCandidate,draftForReview} from '../lib/detroid/evidence.ts';
import {detroidCopy} from '../lib/localization/detroid.ts';
const {supabaseAttemptRepository,personalAttemptAccess}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const {presentJourney}=loadTs('lib/detroid/presentation-server.ts');
const root=resolve(import.meta.dirname,'..'),folder=await mkdtemp(join(tmpdir(),'detroid-renewal-qa-'));
const db=new PGlite(),owner='11111111-1111-4111-8111-111111111111',actor={id:owner,active:true};
let browser,activePage,signed=true,locale='es',drop=false;const requests=[],errors=[];let checks=0;
const check=(condition,message)=>{if(!condition)throw Error(message);checks++;};
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create table public.profiles(id uuid primary key,status text);grant select,update on public.profiles to service_role;insert into public.profiles values('${owner}','active');`);
 await db.exec(await readFile(join(root,'supabase/local_qa_drafts/detroid_attempt_store.DRAFT.sql'),'utf8'));
 await db.exec('set role service_role');
 const client={async rpc(_name,args){try{return {data:(await db.query('select public.detroid_attempt_store($1,$2,$3,$4,$5) as result',[args.p_actor,args.p_action,args.p_id,args.p_expected,args.p_attempt])).rows[0].result,error:null};}catch(error){return {data:null,error:{code:error.code}};}}};
 const service=attemptService({repository:supabaseAttemptRepository(client,owner),access:personalAttemptAccess,scenario:async(id,version)=>playableCase(id,version),allowExploration:async()=>false});
 const reviews=[];
 const repository=supabaseAttemptRepository(client,owner);
 async function requestReview(id,revision,closing){await service.resume(actor,id);const attempt=await repository.read(id);if(attempt.revision!==revision)throw Error('REVISION_CONFLICT');const candidate=evidenceCandidate(playableCase(attempt.scenarioId,attempt.scenarioVersion),attempt,new Date().toISOString());if(!reviews.some(r=>r.candidate.key===candidate.key))reviews.push({candidate,draft:draftForReview(RENEWAL_CASE,candidate,closing)});return {state:'pending_human_review'};}
 // Mirrors server.ts: state comes from the queued candidate for this exact attempt revision.
 const journeyWithReview=async id=>{const path=await service.journey(actor,id);const queued=reviews.find(r=>r.candidate.key==='detroid:'+id+':r'+path.revision);return {...path,review:path.finished?(queued?(queued.reviewed?'reviewed':'pending_human_review'):'not_requested'):'not_requested'};};
 const handlers=loadTs('app/api/detroid/route.ts',{
  '../../../lib/detroid/server':{detroidEnabled:()=>true,personalDetroidSession:async()=>signed?{actor,service,requestReview,journeyWithReview}:null},
  '../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
 });
 for(const [name,path] of [['player','app/components/detroid-player.tsx'],['journey','app/components/detroid-journey.tsx'],['client','lib/detroid/client.ts']]){
  let source=await readFile(join(root,path),'utf8');
  source=source.replace(/^import '\.\/[^']+\.css';$/gm,'').replace("'./detroid-journey'","'./journey.cjs'").replace("'../../lib/detroid/client'","'./client.cjs'");
  await writeFile(join(folder,name+'.cjs'),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText);
 }
 await writeFile(join(folder,'entry.cjs'),`const React=require('react');const {createRoot}=require('react-dom/client');const Player=require('./player.cjs').default;createRoot(document.getElementById('root')).render(React.createElement(Player,window.fixture));`);
 await new Promise((accept,reject)=>webpackPackage.webpack({mode:'production',target:'web',entry:join(folder,'entry.cjs'),output:{path:folder,filename:'bundle.js'},resolve:{modules:[join(root,'node_modules')]},optimization:{minimize:false}},(error,stats)=>error||stats?.hasErrors()?reject(error??Error(stats.toString({all:false,errors:true}))):accept()));
 const bundle=await readFile(join(folder,'bundle.js'),'utf8');
 for(const s of RENEWAL_CASE.nodes.flatMap(n=>[n.title,...n.choices.map(c=>c.label)]))check(!bundle.includes(s),'Bundle excludes case 2 narrative: '+s.slice(0,30));
 check(!bundle.includes('The renewal is due in three weeks'),'Bundle excludes server translations');
 const css=(await Promise.all(['detroid-player','detroid-journey'].map(name=>readFile(join(root,'app/components/'+name+'.css'),'utf8')))).join('\n');
 browser=await chromium.launch({headless:true,executablePath:process.env.DETROID_CHROMIUM??'/usr/bin/chromium'});
 const context=await browser.newContext({viewport:{width:390,height:844}});
 await context.route('https://detroid.example.test/**',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.pathname==='/api/detroid'){
   const method=request.method(),body=request.postData();if(method==='POST')requests.push(JSON.parse(body));
   const response=await handlers[method](new Request(url,{method,headers:await request.allHeaders(),...(method==='POST'?{body}:{})}));
   if(drop&&method==='POST'&&JSON.parse(body).action==='submit'){drop=false;await route.abort('failed');return;}
   await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});return;
  }
  const id=url.searchParams.get('attempt'),initial=id?presentJourney(await journeyWithReview(id),locale):null;
  const fixture={initial,locale,copy:detroidCopy(locale)};
  const data=JSON.stringify(fixture).replaceAll('<','\\u003c');
  await route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px system-ui;margin:0;color:#142535;background:#fff}${css}</style></head><body><main id="root"></main><script>window.fixture=${data}</script><script src="/bundle.js"></script></body></html>`});
 });
 // Serve the bundle explicitly before the catch-all fixture handler.
 await context.route('https://detroid.example.test/bundle.js',route=>route.fulfill({contentType:'application/javascript; charset=utf-8',body:bundle}));

 const page=await context.newPage();activePage=page;page.setDefaultTimeout(10000);page.on('pageerror',error=>{errors.push(error.message);console.error('Browser error: '+error.message);});
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 const path=[['brief','evidence'],['meeting','plan'],['terms','conditional']];
 const reason='Reviso adopción, capacidad y objetivos antes de acordar.';
 for(const nextLocale of ['es','en','pt','fr']){
  locale=nextLocale;const t=detroidCopy(locale);
  await page.setViewportSize({width:390,height:844});
  await page.goto('https://detroid.example.test/detroid');
  const select=page.getByLabel(t.caseChoice,{exact:true});
  check(await select.locator('option').count()===2,'Two cases offered: '+locale);
  await select.selectOption('renewal-scope');
  await page.getByRole('button',{name:t.start,exact:true}).click();
  await expect(page.locator('p[role="status"]')).toHaveText(t.saved);checks++;
  await expect(page.getByRole('heading',{level:1})).toHaveText(t.cases['renewal-scope']);checks++;
  const id=new URL(page.url()).searchParams.get('attempt');
  const stored=await repository.read(id);check(stored.scenarioId==='renewal-scope'&&stored.scenarioVersion===1,'Server chose case and version: '+locale);
  check(requests.at(-1).action==='start'&&requests.at(-1).scenario==='renewal-scope'&&!('scenarioVersion' in requests.at(-1)),'Client sends only the case id');
  for(const [node,choice] of path){
   const expected=presentJourney({scenario:'renewal-scope',version:1,nodes:[],edges:[],choices:[{id:choice,label:RENEWAL_CASE.nodes.find(n=>n.id===node).choices.find(c=>c.id===choice).label}],current:node,finished:false},locale).choices[0].label;
   // Only the options of the current scene are shown, already localized by the server.
   const visible=await page.getByRole('radio').count();check(visible===RENEWAL_CASE.nodes.find(n=>n.id===node).choices.length,'Only current options: '+locale+'/'+node);
   if(locale!=='es')check(await page.getByText(RENEWAL_CASE.nodes.find(n=>n.id===node).title,{exact:true}).count()===0,'Scene localized: '+locale+'/'+node);
   await page.getByRole('radio',{name:expected,exact:true}).check();await page.getByLabel(t.reason,{exact:true}).fill(reason);
   await page.getByRole('button',{name:t.save,exact:true}).click();await expect(page.locator('p[role="status"]')).toHaveText(t.saved);checks++;
  }
  await expect(page.getByRole('heading',{name:t.complete,exact:true})).toBeFocused();checks++;
  check((await service.history(actor,id)).events.length===3,'Three persisted decisions: '+locale);
  for(const width of [320,360,412,1280])for(const theme of ['light','dark']){
   await page.setViewportSize({width,height:900});await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
   await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
   check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No page overflow: '+locale+'/'+width+'/'+theme);
  }
  const before=reviews.length;
  await page.getByLabel(t.closing,{exact:true}).fill('corto');await page.getByRole('button',{name:t.requestReview,exact:true}).click();
  check(reviews.length===before,'Short closing deliverable is blocked before sending: '+locale);
  const closingText='Acordé renovar el alcance actual y condicionar la ampliación a la adopción verificada; acepto el riesgo de capacidad y lo compruebo en 30 días con el responsable.';
  await page.getByLabel(t.closing,{exact:true}).fill(closingText);
  await page.getByRole('button',{name:t.requestReview,exact:true}).click();
  await expect(page.getByText(t.reviewRequested,{exact:true})).toBeVisible();checks++;
  check(await page.getByRole('button',{name:t.requestReview,exact:true}).count()===0,'Review button replaced by status: '+locale);
  check(reviews.length===before+1,'One review candidate per attempt: '+locale);
  const last=requests.at(-1);check(last.action==='request_review'&&Object.keys(last).sort().join()==='action,closing,id,revision','Review request carries only id, revision and the closing text');
  check(reviews.at(-1).draft.includes('Entregable de cierre:\n'+closingText),'Reviewer receives the closing deliverable');
  const c=reviews.at(-1).candidate;check(c.caseId==='detroid:renewal-scope'&&c.reviewState==='pending_human_review'&&!('competency_scores' in c),'Candidate is provisional and has no level');
  check(c.decisions.map(d=>d.choice).join()===path.map(p=>p[1]).join(),'Candidate mirrors stored decisions');
  // Replaying the same click (e.g. lost response) never queues a second candidate.
  await handlers.POST(new Request('https://detroid.example.test/api/detroid',{method:'POST',headers:{'content-type':'application/json',origin:'https://detroid.example.test','sec-fetch-site':'same-origin'},body:JSON.stringify(last)}));
  check(reviews.length===before+1,'Repeated review request is idempotent: '+locale);
  await page.reload();await expect(page.getByRole('heading',{name:t.complete,exact:true})).toBeVisible();checks++;
  // Fixed: after a reload the server state is shown, not the request button.
  await expect(page.getByText(t.reviewRequested,{exact:true})).toBeVisible();checks++;
  check(await page.getByRole('button',{name:t.requestReview,exact:true}).count()===0,'Reload keeps review state from the server: '+locale);
  reviews.at(-1).reviewed=true;await page.reload();
  await expect(page.getByText(t.reviewed,{exact:true})).toBeVisible();checks++;
  if(locale==='es')await page.screenshot({path:join(folder,'renewal-complete-es.png'),fullPage:true});
 }
 const stale=detroidCopy('es');locale='es';
 await page.goto('https://detroid.example.test/detroid');await page.getByLabel(stale.caseChoice,{exact:true}).selectOption('renewal-scope');
 await page.getByRole('button',{name:stale.start,exact:true}).click();await expect(page.locator('p[role="status"]')).toHaveText(stale.saved);checks++;
 const open=new URL(page.url()).searchParams.get('attempt');
 const early=await handlers.POST(new Request('https://detroid.example.test/api/detroid',{method:'POST',headers:{'content-type':'application/json',origin:'https://detroid.example.test','sec-fetch-site':'same-origin'},body:JSON.stringify({action:'request_review',id:open,revision:0,closing:'Explicación suficientemente larga para pasar la validación del formulario y comprobar que el servidor rechaza un intento sin terminar.'})}));
 check(early.status===409,'Unfinished attempt cannot be sent for review (got '+early.status+')');
 const forged=await handlers.POST(new Request('https://detroid.example.test/api/detroid',{method:'POST',headers:{'content-type':'application/json',origin:'https://detroid.example.test','sec-fetch-site':'same-origin'},body:JSON.stringify({action:'start',id:'forged-1',company:'X',scenario:'unknown-case'})}));
 check(forged.status===400,'Unknown case rejected');
 check(errors.length===0,'No browser runtime errors: '+errors.join(', '));
 console.log(JSON.stringify({status:'PASS',checks,case:'renewal-scope',locales:['es','en','pt','fr'],store:'disposable PGlite',identity:'simulated',reviewRpc:'simulated transport, real candidate',artifacts:folder}));
}catch(error){
 console.error('QA artifacts: '+folder);
 if(activePage){await activePage.screenshot({path:join(folder,'failure.png'),fullPage:true}).catch(()=>{});await writeFile(join(folder,'failure.html'),await activePage.content());}
 throw error;
}finally{await browser?.close();await db.close();if(process.env.DETROID_QA_CLEAN==='1')await rm(folder,{recursive:true,force:true});}
