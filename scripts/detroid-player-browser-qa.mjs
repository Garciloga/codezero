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
import {PGlite} from '@electric-sql/pglite';
import {loadTs} from '../tests/helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {detroidCopy} from '../lib/localization/detroid.ts';
const {supabaseAttemptRepository,personalAttemptAccess}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const {presentJourney}=loadTs('lib/detroid/presentation-server.ts');
const root=resolve(import.meta.dirname,'..'),folder=await mkdtemp(join(tmpdir(),'detroid-player-qa-'));
const db=new PGlite(),owner='11111111-1111-4111-8111-111111111111',actor={id:owner,active:true};
let browser,activePage,signed=true,locale='es',drop=false,dropExplore=false;const requests=[],errors=[];let checks=0;
const check=(condition,message)=>{if(!condition)throw Error(message);checks++;};
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create table public.profiles(id uuid primary key,status text);grant select,update on public.profiles to service_role;insert into public.profiles values('${owner}','active');`);
 await db.exec(await readFile(join(root,'supabase/local_qa_drafts/detroid_attempt_store.DRAFT.sql'),'utf8'));
 await db.exec('set role service_role');
 const client={async rpc(_name,args){try{return {data:(await db.query('select public.detroid_attempt_store($1,$2,$3,$4,$5) as result',[args.p_actor,args.p_action,args.p_id,args.p_expected,args.p_attempt])).rows[0].result,error:null};}catch(error){return {data:null,error:{code:error.code}};}}};
 const service=attemptService({repository:supabaseAttemptRepository(client,owner),access:personalAttemptAccess,scenario:async()=>FIRST_CHAPTER,allowExploration:async()=>true});
 const handlers=loadTs('app/api/detroid/route.ts',{
  '../../../lib/detroid/server':{detroidEnabled:()=>true,personalDetroidSession:async()=>signed?{actor,service}:null},
  '../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
 });
 for(const [name,path] of [['player','app/components/detroid-player.tsx'],['analysis','app/components/detroid-analysis.tsx'],['journey','app/components/detroid-journey.tsx'],['client','lib/detroid/client.ts']]){
  let source=await readFile(join(root,path),'utf8');
  source=source.replace(/^import '\.\/[^']+\.css';$/gm,'').replace("'./detroid-journey'","'./journey.cjs'").replace("'./detroid-analysis'","'./analysis.cjs'").replace("'../../lib/detroid/client'","'./client.cjs'");
  await writeFile(join(folder,name+'.cjs'),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText);
 }
 await writeFile(join(folder,'entry.cjs'),`const React=require('react');const {createRoot}=require('react-dom/client');const Player=require('./player.cjs').default;createRoot(document.getElementById('root')).render(React.createElement(Player,window.fixture));`);
 await new Promise((accept,reject)=>webpackPackage.webpack({mode:'production',target:'web',entry:join(folder,'entry.cjs'),output:{path:folder,filename:'bundle.js'},resolve:{modules:[join(root,'node_modules')]},optimization:{minimize:false}},(error,stats)=>error||stats?.hasErrors()?reject(error??Error(stats.toString({all:false,errors:true}))):accept()));
 const bundle=await readFile(join(folder,'bundle.js'),'utf8');
 check(!bundle.includes('The customer wants a resolution date'),'Browser bundle excludes future narrative registry');
 const css=(await Promise.all(['detroid-player','detroid-journey'].map(name=>readFile(join(root,'app/components/'+name+'.css'),'utf8')))).join('\n');
 browser=await chromium.launch({headless:true,executablePath:process.env.DETROID_CHROMIUM??'/usr/bin/chromium'});
 const context=await browser.newContext({viewport:{width:390,height:844}});
 await context.route('https://detroid.example.test/**',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.pathname==='/api/detroid'){
   const method=request.method(),body=request.postData();if(method==='POST')requests.push(JSON.parse(body));
   const response=await handlers[method](new Request(url,{method,headers:await request.allHeaders(),...(method==='POST'?{body}:{})}));
   if(drop&&method==='POST'&&JSON.parse(body).action==='submit'){drop=false;await route.abort('failed');return;}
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
 const analysis=page.locator('.detroid-analysis'),a=t.analysis;
 const beforeExploration=await supabaseAttemptRepository(client,owner).read(id);
 await analysis.getByRole('button',{name:a.load,exact:true}).click();
 await expect(analysis.getByRole('table',{name:t.journey.metrics,exact:true})).toBeVisible();checks++;
 await expect(analysis.getByRole('heading',{name:a.metrics,exact:true})).toBeFocused();checks++;
 check((await analysis.getByRole('list').textContent()).includes('1'),'Analysis links delayed effects to causal decision');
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
 check(await page.locator('.detroid-journey').count()===0,'Access loss in analysis clears all private journey data');signed=true;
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
  check(await localizedAnalysis.getByRole('table',{name:copy.analysis.comparison,exact:true}).count()===0,'Translated preview withholds comparison');
 }
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:join(folder,'player-mobile.png'),fullPage:true});
 const last=detroidCopy(locale);signed=false;
 await page.locator('.detroid-analysis').getByRole('button',{name:last.analysis.load,exact:true}).click();
 await expect(page.getByRole('alert')).toHaveText(last.access);checks++;
 check(await page.locator('.detroid-journey').count()===0,'Access loss removes private journey');
 check(errors.length===0,'No browser runtime errors: '+errors.join(', '));
 console.log(JSON.stringify({status:'PASS',checks,locales:['es','en','pt','fr'],store:'disposable PGlite',identity:'simulated',artifacts:folder}));
}catch(error){
 console.error('QA artifacts: '+folder);
 if(activePage){await activePage.screenshot({path:join(folder,'failure.png'),fullPage:true}).catch(()=>{});await writeFile(join(folder,'failure.html'),await activePage.content());}
 throw error;
}finally{await browser?.close();await db.close();if(process.env.DETROID_QA_CLEAN==='1')await rm(folder,{recursive:true,force:true});}
