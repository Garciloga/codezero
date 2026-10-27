/** Browser → actual Route Handlers → actual service → disposable PostgreSQL.
 * Identity/rate limit are simulated; no Next server, live login or remote DB.
 */
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import ts from 'typescript';
import webpackPackage from 'next/dist/compiled/webpack/webpack.js';
import {chromium} from 'playwright';
import {expect} from '@playwright/test';
import {academicDatabase,owner,reviewer} from '../tests/helpers/detroid-academic-db.mjs';
import {loadTs} from '../tests/helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {detroidCopy} from '../lib/localization/detroid.ts';
import {detroidJourneyNavigationCopy} from '../lib/localization/detroid-journey-navigation.ts';
const {supabaseAttemptRepository,personalAttemptAccess,supabaseAttemptLister}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const {presentJourney}=loadTs('lib/detroid/presentation-server.ts');
const {supabaseAcademicEvidence,supabaseAcademicEvidenceReader,supabaseAcademicFeedbackReader}=loadTs('lib/detroid/supabase-academic-evidence.ts');
const root=resolve(import.meta.dirname,'..'),folder=await mkdtemp(join(tmpdir(),'detroid-player-qa-'));
const db=await academicDatabase(),actor={id:owner,active:true};
let browser,activePage,signed=true,locale='es',drop=false,dropExplore=false,dropEvidence=false;const requests=[],errors=[],responses=[];let checks=0;
const check=(condition,message)=>{if(!condition)throw Error(message);checks++;};
try{
 const client={async rpc(name,args){
  const queries={list_detroid_attempts:['select public.list_detroid_attempts($1,$2,$3) result',[args.p_actor,args.p_before_at,args.p_before_id]],read_detroid_case_feedback:['select public.read_detroid_case_feedback($1,$2,$3,$4) result',[args.p_actor,args.p_attempt,args.p_before_at,args.p_before_id]],detroid_attempt_store:['select public.detroid_attempt_store($1,$2,$3,$4,$5) result',[args.p_actor,args.p_action,args.p_id,args.p_expected,args.p_attempt]],submit_detroid_case_evidence:['select public.submit_detroid_case_evidence($1,$2,$3,$4,$5,$6) result',[args.p_actor,args.p_attempt,args.p_expected,args.p_request,args.p_draft,args.p_assistance]],read_detroid_case_evidence:['select public.read_detroid_case_evidence($1,$2) result',[args.p_actor,args.p_attempt]]};
  try{const [sql,values]=queries[name];return {data:(await db.query(sql,values)).rows[0].result,error:null};}catch(error){return {data:null,error:{code:error.code,message:error.message}};}
 }};
 const service=attemptService({listAttempts:supabaseAttemptLister(client),repository:supabaseAttemptRepository(client,owner),access:personalAttemptAccess,scenario:async()=>FIRST_CHAPTER,allowExploration:async()=>true,submitEvidence:supabaseAcademicEvidence(client),readEvidence:supabaseAcademicEvidenceReader(client),readFeedback:supabaseAcademicFeedbackReader(client)});
 const handlers=loadTs('app/api/detroid/route.ts',{
  '../../../lib/detroid/server':{detroidEnabled:()=>true,personalDetroidSession:async()=>signed?{actor,service}:null},
  '../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
 });
 for(const [name,path] of [['journey-navigation-copy','lib/localization/detroid-journey-navigation.ts'],['review-summary','app/components/detroid-review-summary.tsx'],['experience','app/components/detroid-experience.tsx'],['experience-copy','lib/localization/detroid-experience.ts'],['player','app/components/detroid-player.tsx'],['analysis','app/components/detroid-analysis.tsx'],['journey','app/components/detroid-journey.tsx'],['client','lib/detroid/client.ts'],['submission','app/components/detroid-submission.tsx'],['receipt','lib/detroid/academic-receipt.ts'],['practice','app/components/detroid-practice-actions.tsx'],['practice-contract','lib/detroid/practice-action-contract.ts'],['feedback','app/components/detroid-feedback.tsx'],['feedback-records','app/components/detroid-feedback-records.tsx'],['feedback-contract','lib/detroid/academic-feedback.ts'],['attempts','app/components/detroid-attempts.tsx'],['attempt-records','app/components/detroid-attempt-records.tsx'],['attempt-list','lib/detroid/attempt-list.ts']]){
  let source=await readFile(join(root,path),'utf8');
  source=source.replace("'../../lib/localization/detroid-journey-navigation'","'./journey-navigation-copy.cjs'").replace("'./detroid-review-summary'","'./review-summary.cjs'").replace("'./detroid-experience'","'./experience.cjs'").replace("'../../lib/localization/detroid-experience'","'./experience-copy.cjs'").replace(/^import '\.\/[^']+\.css';$/gm,'').replace("'./detroid-journey'","'./journey.cjs'").replace("'./detroid-analysis'","'./analysis.cjs'").replace("'../../lib/detroid/client'","'./client.cjs'").replace("'./detroid-submission'","'./submission.cjs'").replace("'./academic-receipt.ts'","'./receipt.cjs'").replace("'./detroid-practice-actions'","'./practice.cjs'").replace("'./practice-action-contract.ts'","'./practice-contract.cjs'").replace("'./detroid-feedback'","'./feedback.cjs'").replace("'./detroid-feedback-records'","'./feedback-records.cjs'").replace("'./academic-feedback.ts'","'./feedback-contract.cjs'").replace("'./detroid-attempts'","'./attempts.cjs'").replace("'./detroid-attempt-records'","'./attempt-records.cjs'").replace("'./attempt-list.ts'","'./attempt-list.cjs'");
  await writeFile(join(folder,name+'.cjs'),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText);
 }
 await writeFile(join(folder,'entry.cjs'),`const React=require('react');const {createRoot}=require('react-dom/client');const Player=require('./player.cjs').default;createRoot(document.getElementById('root')).render(React.createElement(Player,window.fixture));`);
 await new Promise((accept,reject)=>webpackPackage.webpack({mode:'production',target:'web',entry:join(folder,'entry.cjs'),output:{path:folder,filename:'bundle.js'},resolve:{modules:[join(root,'node_modules')]},optimization:{minimize:false}},(error,stats)=>error||stats?.hasErrors()?reject(error??Error(stats.toString({all:false,errors:true}))):accept()));
 const bundle=await readFile(join(folder,'bundle.js'),'utf8');
 check(!bundle.includes('Validate the diagnosis')&&!bundle.includes('sourceRubric'),'Browser excludes grading rubric');
 check(!bundle.includes('The customer wants a resolution date'),'Browser bundle excludes future narrative registry');
 check(!bundle.includes('Comprobar antes de comprometer')&&!bundle.includes('Verify before committing'),'Browser excludes practice selection rules and narrative registry');
 if(process.argv.includes('--bundle-only'))console.log(JSON.stringify({status:'PASS',mode:'bundle-only',checks,browser:'NOT RUN',artifacts:folder}));
 else {
 const css=(await Promise.all(['detroid-player','detroid-journey'].map(name=>readFile(join(root,'app/components/'+name+'.css'),'utf8')))).join('\n');
 browser=await chromium.launch({headless:true,executablePath:process.env.DETROID_CHROMIUM??'/usr/bin/chromium'});
 const context=await browser.newContext({viewport:{width:390,height:844}});
 await context.route('https://detroid.example.test/**',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.pathname==='/api/detroid'){
   const method=request.method(),body=request.postData();if(method==='POST')requests.push(JSON.parse(body));
   const response=await handlers[method](new Request(url,{method,headers:await request.allHeaders(),...(method==='POST'?{body}:{})}));
   responses.push({method,view:url.searchParams.get('view'),action:body?JSON.parse(body).action:null,status:response.status,body:await response.clone().json()});
   if(drop&&method==='POST'&&JSON.parse(body).action==='submit'){drop=false;await route.abort('failed');return;}
   if(dropEvidence&&method==='POST'&&JSON.parse(body).action==='submit_evidence'){dropEvidence=false;await route.abort('failed');return;}
   if(dropExplore&&method==='POST'&&JSON.parse(body).action==='explore'){dropExplore=false;await route.abort('failed');return;}
   await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});return;
  }
  const id=url.searchParams.get('attempt'),initial=id?presentJourney(await service.journey(actor,id),locale):null;
  const fixture={initial,locale,copy:detroidCopy(locale)};
  const data=JSON.stringify(fixture).replaceAll('<','\\u003c');
  await route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px system-ui;margin:0;color:#142535;background:#fff}${css}</style></head><body><main id="root"></main><script>window.fixture=${data}</script><script src="/bundle.js"></script></body></html>`});
 });
 // Serve the bundle explicitly before the catch-all fixture handler.
 await context.route('https://detroid.example.test/bundle.js',route=>route.fulfill({contentType:'application/javascript; charset=utf-8',body:bundle}));
 const page=await context.newPage();activePage=page;page.setDefaultTimeout(10000);page.on('pageerror',error=>{errors.push(error.message);console.error('Browser error: '+error.message);});
 // Hold a completed real response in memory. Deliberately ignore abort after
 // buffering to verify component guards even when a transport resolves late.
 async function holdNext(kind){
  await page.evaluate(kind=>{
   const original=window.fetch;window.__detroidGate=null;
   window.fetch=async(...args)=>{
    const url=new URL(String(args[0]),location.href),action=args[1]?.body?JSON.parse(args[1].body).action:null;
    const match=kind==='debrief'?url.searchParams.get('view')==='debrief':action==='explore';
    if(!match)return original(...args);
    window.fetch=original;
    const response=await original(...args),buffered=new Response(await response.text(),{status:response.status,headers:response.headers});
    await new Promise(resolve=>{window.__detroidGate={release:resolve};});
    return buffered;
   };
  },kind);
 }
 async function waitHeld(){await page.waitForFunction(()=>window.__detroidGate!==null);}
 async function releaseHeld(){
  await page.evaluate(async()=>{window.__detroidGate.release();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
 }
 const t=detroidCopy('es');
 await page.goto('https://detroid.example.test/detroid');await page.getByRole('button',{name:t.start,exact:true}).click();
 await expect(page.locator('p[role="status"]')).toHaveText(t.saved);checks++;
 check(new URL(page.url()).searchParams.has('attempt'),'Saved attempt gets a resumption URL');
 const id=new URL(page.url()).searchParams.get('attempt');
 async function choose(target,choice,reason){
  await target.getByRole('radio',{name:choice,exact:true}).check();await target.getByLabel(t.reason,{exact:true}).fill(reason);
  await target.getByRole('button',{name:t.save,exact:true}).click();
 }
 drop=true;
 await choose(page,'Prometer una fecha inmediata para tranquilizar al cliente','He considerado la capacidad antes de prometer.');
 await expect(page.getByRole('alert')).toHaveText(t.retryNotice);checks++;
 check((await service.history(actor,id)).events.length===1,'Dropped acknowledgment still commits only one decision');
 check((await page.locator('p[role="status"]').textContent())!==t.saved,'Unconfirmed response is not reported saved');
 await page.getByRole('button',{name:t.retry,exact:true}).click();await expect(page.locator('p[role="status"]')).toHaveText(t.saved);checks++;
 const submitted=requests.filter(value=>value.action==='submit');check(JSON.stringify(submitted[0])===JSON.stringify(submitted[1]),'Retry preserves exact request ID, revision and payload');
 check((await service.history(actor,id)).events.length===1,'Retry does not duplicate persisted event');
 const second=await context.newPage();await second.goto(page.url());
 await choose(second,'Revisar capacidad y acordar una fecha condicionada a la verificación','Compruebo capacidad y alcance antes de fijar fecha.');
 await expect(second.locator('p[role="status"]')).toHaveText(t.saved);checks++;
 const draft='Conservo esta explicación para revisar el conflicto.';
 await choose(page,'Presentar una expansión ahora y dejar la adopción para después',draft);
 await expect(page.getByRole('alert')).toHaveText(t.conflict);checks++;
 await expect(page.getByLabel(t.reason,{exact:true})).toHaveValue(draft);checks++;
 await expect(page.getByRole('button',{name:t.save,exact:true})).toBeDisabled();checks++;
 await page.getByRole('button',{name:t.reload,exact:true}).click();
 await expect(page.getByRole('radio',{name:'Reconocer desvíos, renegociar y definir una comprobación',exact:true})).toBeEnabled();checks++;
 await expect(page.getByLabel(t.reason,{exact:true})).toHaveValue(draft);checks++;
 await choose(page,'Reconocer desvíos, renegociar y definir una comprobación','Reconozco el desvío y comprobaré la recuperación.');
 await expect(page.getByRole('heading',{name:t.complete,exact:true})).toBeVisible();checks++;
 await expect(page.getByRole('heading',{name:t.complete,exact:true})).toBeFocused();checks++;
 check((await service.history(actor,id)).events.length===3,'Conflict never overwrites or appends a stale decision');
 await page.reload();await expect(page.getByRole('heading',{name:t.complete,exact:true})).toBeVisible();checks++;
 await page.locator('summary').filter({hasText:t.company}).click();await page.getByLabel(t.company,{exact:true}).fill('Compañía Horizonte');
 await page.getByRole('button',{name:t.rename,exact:true}).click();await expect(page.locator('.detroid-journey header strong')).toHaveText('Compañía Horizonte');checks++;
 check((await service.history(actor,id)).events.length===3,'Rename preserves decision history');
 await page.goto('https://detroid.example.test/detroid');
 await page.getByRole('button',{name:t.attempts.load,exact:true}).click();
 await expect(page.getByRole('link',{name:t.attempts.open+' · Compañía Horizonte',exact:true})).toBeVisible();checks++;
 await page.getByRole('link',{name:t.attempts.open+' · Compañía Horizonte',exact:true}).click();
 await expect(page.getByRole('heading',{name:t.complete,exact:true})).toBeVisible();checks++;
 check(new URL(page.url()).searchParams.get('attempt')===id,'Private index recovers the same saved attempt');
 await page.getByRole('button',{name:t.attempts.load,exact:true}).click();
 await expect(page.locator('.detroid-attempt-cards [aria-current="page"]')).toBeVisible();checks++;
 for(const width of [320,360,390,412,960,1440]){
  await page.setViewportSize({width,height:900});
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Attempt cards avoid page overflow at '+width);
  check(await page.locator('.detroid-attempt-cards a').first().evaluate(link=>link.getBoundingClientRect().height>=44),'Attempt resume target is touch accessible');
 }
 await page.screenshot({path:join(folder,'attempts-desktop.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:join(folder,'attempts-mobile.png'),fullPage:true});
 const c=t.submission;
 await page.getByRole('button',{name:c.prepare,exact:true}).click();
 await expect(page.getByLabel(c.draft,{exact:true})).toBeVisible();checks++;
 const academicDraft='La propuesta distingue hechos e hipótesis. Antes de renovar comprobaremos adopción y objetivos con el cliente, acordaremos responsables y capacidad y revisaremos los riesgos y los próximos pasos con evidencia verificable.';
 await page.getByLabel(c.draft,{exact:true}).fill(academicDraft);
 // Another tab delivers first. This tab must retain its unsent draft.
 const otherRequest='66666666-6666-4666-8666-666666666666';
 const current=await service.journey(actor,id);
 await service.submitEvidence(actor,id,current.revision,{requestId:otherRequest,draft:academicDraft+' Otra pestaña.',assistance:'guided'});
 await page.getByRole('button',{name:c.send,exact:true}).click();
 await expect(page.getByText(c.existing,{exact:true})).toBeVisible();checks++;
 await expect(page.getByLabel(c.copyDraft,{exact:true})).toHaveValue(academicDraft);checks++;
 await page.reload();await page.getByRole('button',{name:c.prepare,exact:true}).click();
 await expect(page.getByText(c.pending,{exact:true})).toBeVisible();checks++;
 await page.screenshot({path:join(folder,'review-pending.png'),fullPage:true});
 await db.query('select public.review_training_practice($1,$2,$3,$4,$5,$6,$7,$8,$9)',[reviewer,otherRequest,{diagnosis:3,planning:3,communication:3},'La propuesta distingue hechos y riesgos y acuerda responsables y comprobaciones suficientes para una revisión humana.',[],null,'independent',null,'approve']);
 await page.getByRole('button',{name:c.refresh,exact:true}).click();await expect(page.getByText(c.reviewed,{exact:true})).toBeVisible();checks++;
 await expect(page.getByText(c.notApproval,{exact:true})).toBeVisible();checks++;
 await page.getByRole('button',{name:t.feedback.load,exact:true}).click();
 await expect(page.getByText(t.feedback.current,{exact:true})).toBeVisible();checks++;
 await page.screenshot({path:join(folder,'review-feedback.png'),fullPage:true});
 await expect(page.getByText('La propuesta distingue hechos y riesgos y acuerda responsables y comprobaciones suficientes para una revisión humana.',{exact:true})).toBeVisible();checks++;
 // A fresh case exercises an acknowledgment lost after PostgreSQL commits.
 const lostId='academic-lost';await service.start(actor,{id:lostId,organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Caso de reintento'});
 for(const [i,[node,choice]]of [['request','promise'],['commitment','check'],['review','recover']].entries())await service.submit(actor,lostId,i,{requestId:'lost-'+i,node,choice,reason:'Reviso el alcance y sus riesgos antes de comprometerme.',confidence:70,assistance:'independent'});
 await second.goto('https://detroid.example.test/detroid?attempt='+lostId);
 await second.getByRole('button',{name:c.prepare,exact:true}).click();await second.getByLabel(c.draft,{exact:true}).fill(academicDraft);dropEvidence=true;
 await second.getByRole('button',{name:c.send,exact:true}).click();await expect(second.getByRole('alert')).toHaveText(c.failed);checks++;
 await expect(second.getByLabel(c.copyDraft,{exact:true})).toHaveValue(academicDraft);checks++;
 await second.getByRole('button',{name:c.retry,exact:true}).click();await expect(second.getByText(c.recorded,{exact:true})).toBeVisible();checks++;
 const sent=requests.filter(value=>value.action==='submit_evidence'&&value.id===lostId);
 check(sent.length===2&&JSON.stringify(sent[0])===JSON.stringify(sent[1]),'Academic retry preserves exact request and draft');
 check((await db.query('select count(*)::int n from codezero_private.detroid_academic_submissions where attempt_id=$1',[lostId])).rows[0].n===1,'Academic retry produces one source link');
 const analysis=page.locator('.detroid-analysis'),a=t.analysis;
 const beforeExploration=await supabaseAttemptRepository(client,owner).read(id);
 await analysis.getByRole('button',{name:a.load,exact:true}).click();
 await expect(analysis.getByRole('table',{name:t.journey.metrics,exact:true})).toBeVisible();checks++;
 await expect(analysis.getByRole('heading',{name:a.metrics,exact:true})).toBeFocused();checks++;
 check((await analysis.getByRole('list').first().textContent()).includes('1'),'Analysis links delayed effects to causal decision');
 await expect(analysis.getByRole('heading',{name:t.practice.title,exact:true})).toBeVisible();checks++;
 await page.clock.install();await holdNext('debrief');
 await analysis.getByRole('button',{name:a.load,exact:true}).click();await waitHeld();
 await page.clock.fastForward(21000);await releaseHeld();
 await expect(analysis.getByRole('alert')).toHaveText(a.retryNotice);checks++;
 check((await analysis.locator('p[role="status"]').textContent())!==a.loaded,'Expired buffered response is not confirmed');
 await analysis.getByRole('button',{name:t.retry,exact:true}).click();
 await expect(analysis.getByRole('heading',{name:a.metrics,exact:true})).toBeFocused();checks++;

 await analysis.getByRole('button',{name:t.practice.explore+' · 1',exact:true}).click();
 await expect(analysis.locator('.detroid-journey')).toBeVisible();checks++;
 check((await analysis.locator('select').first().inputValue())==='1','Practice opens its source fork');
 await analysis.getByRole('button',{name:a.close,exact:true}).click();
 // Cancel the first exploration while its authorized response is held.
 await holdNext('explore');await analysis.getByRole('button',{name:a.open,exact:true}).click();await waitHeld();
 await expect(analysis.getByRole('button',{name:a.close,exact:true})).toBeEnabled();checks++;
 await analysis.getByRole('button',{name:a.close,exact:true}).click();
 check(await analysis.locator('.detroid-journey').count()===0,'Cancel removes temporary branch immediately');
 await analysis.locator('select').first().selectOption('2');
 await analysis.getByRole('button',{name:a.open,exact:true}).click();
 await expect(analysis.locator('.detroid-journey .detroid-path li')).toHaveCount(2);checks++;
 check(await analysis.locator('.detroid-journey[data-kind="exploration"] [data-origin="shared"]').count()===1,'Fork two labels exactly one preserved decision');
 check(await analysis.locator('[data-origin="simulated"]').count()===1,'Only authorized fork point is marked as exploration');

 await expect(analysis.locator('h3[tabindex="-1"]').last()).toBeFocused();checks++;
 await page.getByRole('link',{name:t.resumeLink,exact:true}).focus();
 await releaseHeld();
 check(await analysis.locator('.detroid-journey .detroid-path li').count()===2,'Late cancelled fork cannot replace newer exploration');
 check(await page.getByRole('link',{name:t.resumeLink,exact:true}).evaluate(link=>link===document.activeElement),'Late response cannot steal focus');
 check(await analysis.getByRole('alert').count()===0,'Cancelled response does not create a retry error');
 await analysis.getByRole('button',{name:a.close,exact:true}).click();await analysis.locator('select').first().selectOption('1');
 await analysis.getByRole('button',{name:a.open,exact:true}).click();
 await expect(analysis.locator('.detroid-journey')).toBeVisible();checks++;
 check(await analysis.getByRole('radio',{name:'Prometer una fecha inmediata para tranquilizar al cliente',exact:true}).count()===0,'First alternative must differ from evaluated choice');
 check(await analysis.getByRole('table',{name:a.comparison,exact:true}).count()===0,'Incomplete branch has no final comparison');
 async function tryChoice(label){
  await analysis.getByRole('radio',{name:label,exact:true}).check();await analysis.getByLabel(t.reason,{exact:true}).fill('Exploro una alternativa sin modificar el intento.');
  await analysis.getByRole('button',{name:a.step,exact:true}).click();
 }
 dropExplore=true;
 await tryChoice('Consultar uso, historial y responsables antes de comprometer una fecha');
 await expect(analysis.getByRole('alert')).toHaveText(a.retryNotice);checks++;
 await analysis.getByRole('button',{name:t.retry,exact:true}).click();
 await expect(analysis.getByRole('radio',{name:'Proponer una sesión de formación y validar después su pertinencia',exact:true})).toBeEnabled();checks++;
 const explorations=requests.filter(value=>value.action==='explore'&&value.commands.length===1);
 check(JSON.stringify(explorations[0])===JSON.stringify(explorations[1]),'Lost exploration reply retries exact branch commands');
 await tryChoice('Proponer una sesión de formación y validar después su pertinencia');
 await expect(analysis.getByRole('radio',{name:'Revisar capacidad y acordar una fecha condicionada a la verificación',exact:true})).toBeEnabled();
 await tryChoice('Revisar capacidad y acordar una fecha condicionada a la verificación');
 await expect(analysis.getByRole('radio',{name:'Mantener el plan y documentar el riesgo pendiente',exact:true})).toBeEnabled();
 await tryChoice('Mantener el plan y documentar el riesgo pendiente');
 const comparison=analysis.getByRole('table',{name:a.comparison,exact:true});await expect(comparison).toBeVisible();checks++;
 await page.screenshot({path:join(folder,'exploration-complete-mobile.png'),fullPage:true});
 await page.setViewportSize({width:1440,height:900});await page.screenshot({path:join(folder,'exploration-complete-desktop.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});

 await expect(comparison.getByRole('row').filter({hasText:'Capacidad'})).toContainText('+15');checks++;
 check(JSON.stringify(await supabaseAttemptRepository(client,owner).read(id))===JSON.stringify(beforeExploration),'Completed comparison leaves every stored field unchanged');
 await analysis.getByRole('button',{name:a.close,exact:true}).click();
 check(await analysis.getByRole('table',{name:a.comparison,exact:true}).count()===0,'Closing discards temporary branch');
 await service.rename(actor,id,beforeExploration.revision,'Empresa renombrada en otra pestaña');
 await analysis.getByRole('button',{name:a.load,exact:true}).click();await expect(analysis.getByRole('alert')).toHaveText(a.conflict);checks++;
 check(await analysis.getByRole('table').count()===0,'Different original revision clears stale analysis');
 await analysis.getByRole('link',{name:t.reload,exact:true}).click();await expect(page.locator('.detroid-journey header strong').first()).toHaveText('Empresa renombrada en otra pestaña');checks++;
 signed=false;await page.locator('.detroid-analysis').getByRole('button',{name:a.load,exact:true}).click();
 await expect(page.getByRole('alert')).toHaveText(t.access);checks++;
 check(await page.locator('.detroid-journey').count()===0,'Access loss in analysis clears all private journey data');
 check(await page.locator('.detroid-experience').count()===0,'Access loss removes campaign widgets and connection listeners');signed=true;
 await second.close();
 for(const nextLocale of ['es','en','pt','fr']){
  locale=nextLocale;const copy=detroidCopy(locale);
  await page.goto('https://detroid.example.test/detroid');await page.getByRole('button',{name:copy.start,exact:true}).click();
  await expect(page.locator('p[role="status"]')).toHaveText(copy.saved);checks++;
  check(await page.locator('.detroid-player').getAttribute('lang')===locale,'Correct page language');
  for(const width of [320,360,390,412,1280])for(const theme of ['light','dark']){
   await page.setViewportSize({width,height:900});await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
   await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;document.body.style.background=theme==='dark'?'#102134':'#fff';document.body.style.color=theme==='dark'?'#edf7fa':'#142535';},theme);
   check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No page overflow: '+locale+'/'+width+'/'+theme);
   check(await page.getByRole('button',{name:copy.save,exact:true}).isEnabled(),'Decision form available: '+locale);
   check(await page.locator('.detroid-player > a').evaluate(element=>getComputedStyle(element).color)===(theme==='dark'?'rgb(97, 217, 228)':'rgb(8, 126, 139)'),'Theme-aware link contrast: '+locale+'/'+theme);
  }
  await page.goto('https://detroid.example.test/detroid?attempt='+id);
  const localizedAnalysis=page.locator('.detroid-analysis');
  await localizedAnalysis.getByRole('button',{name:copy.analysis.load,exact:true}).click();
  await expect(localizedAnalysis.getByRole('table',{name:copy.journey.metrics,exact:true})).toBeVisible();checks++;
  await localizedAnalysis.getByRole('button',{name:copy.analysis.open,exact:true}).click();
  await expect(localizedAnalysis.getByRole('radio').first()).toBeEnabled();checks++;
  check(await localizedAnalysis.locator('.detroid-journey .detroid-path li').count()===1,'Translated preview exposes only fork scene');
  const navigation=detroidJourneyNavigationCopy(locale);
  check(await localizedAnalysis.getByText(navigation.explorationNotice,{exact:true}).count()===1,'Localized branch notice explicitly separates independent evidence');
  check(await page.locator('.detroid-journey[data-kind="original"]').count()===1,'Saved journey remains separate from exploration');
  await localizedAnalysis.getByRole('button',{name:navigation.fork+' · 1',exact:true}).click();
  check(await localizedAnalysis.locator('.detroid-path button').first().evaluate(button=>button===document.activeElement),'Return to fork restores local keyboard focus');

  check(await localizedAnalysis.getByRole('table',{name:copy.analysis.comparison,exact:true}).count()===0,'Translated preview withholds comparison');
 }
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:join(folder,'player-mobile.png'),fullPage:true});
 const last=detroidCopy(locale);
 await holdNext('debrief');await page.locator('.detroid-analysis').getByRole('button',{name:last.analysis.load,exact:true}).click();await waitHeld();
 signed=false;await page.getByRole('button',{name:last.attempts.load,exact:true}).click();
 await expect(page.getByRole('alert')).toHaveText(last.access);checks++;
 check(await page.locator('.detroid-journey').count()===0,'Access loss removes private journey');
 check(await page.locator('.detroid-widgets').count()===0,'Access loss removes private widget content');
 await releaseHeld();
 check(await page.locator('.detroid-analysis').count()===0,'Late authorized analysis cannot reappear after revocation');
 await expect(page.getByRole('alert')).toHaveText(last.access);checks++;
 check(errors.length===0,'No browser runtime errors: '+errors.join(', '));
 console.log(JSON.stringify({status:'PASS',checks,locales:['es','en','pt','fr'],store:'disposable PGlite',identity:'simulated',artifacts:folder}));
 }
}catch(error){
 console.error('QA artifacts: '+folder);
 await writeFile(join(folder,'responses.json'),JSON.stringify(responses,null,2));
 if(activePage){await activePage.screenshot({path:join(folder,'failure.png'),fullPage:true}).catch(()=>{});await writeFile(join(folder,'failure.html'),await activePage.content());}
 throw error;
}finally{await browser?.close();await db.close();if(process.env.DETROID_QA_CLEAN==='1')await rm(folder,{recursive:true,force:true});}
