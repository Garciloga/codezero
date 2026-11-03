// Real React component with fixture HTTP API. This does not replace authenticated Supabase E2E.
import assert from 'node:assert/strict';import {createServer} from 'node:http';import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';import {resolve} from 'node:path';
import {createRequire} from 'node:module';import {chromium} from '@playwright/test';
import {operationsCopy} from '../../lib/talent/operations/copy.ts';
const require=createRequire(import.meta.url),webpack=require('next/dist/compiled/webpack/webpack').webpack;
const folder=resolve('docs/talent/operations-02/executed/browser');mkdirSync(folder,{recursive:true});
await new Promise((yes,no)=>webpack({mode:'development',devtool:false,entry:resolve('scripts/talent-02/browser-entry.tsx'),output:{path:folder,filename:'bundle.js'},resolve:{extensions:['.tsx','.ts','.js'],extensionAlias:{'.ts':['.ts']}},module:{rules:[{test:/\.tsx?$/,exclude:/node_modules/,use:resolve('scripts/talent-02/tsx-loader.cjs')},{test:/\.css$/,use:resolve('scripts/talent-02/css-loader.cjs')}] }},(error,stats)=>{if(error||stats.hasErrors())no(error??Error(stats.toString({all:false,errors:true})));else yes();}));
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const spec={requirements:['Experience'],competencies:['Communication'],responsibilities:['Support'],observableCriteria:['Confirms understanding']};
const initial=()=>({clients:[{id:id(2),name:'QA Client',crm_account_id:id(3),status:'active'}],accounts:[{id:id(3),name:'QA Client',stage:'lead',next_step:null,next_step_at:null,crm_contacts:[],can_operate:true,can_authorize:true}],vacancies:[{id:id(4),client_id:id(2),title:'QA Vacancy',status:'draft',version:1,openings:1,salary_min_cents:null,salary_max_cents:null,currency:'MXN'}],briefs:[{vacancy_id:id(4),revision:1,phase:'draft',spec,program_key:'customer_support',responsible_id:id(5)}],candidates:[{candidate_id:id(6),full_name:'QA Candidate'}],applications:[],audit:[],activities:[],truncated:false});
let data=initial(),failure=null;const commands=[];
const server=createServer(async(req,res)=>{
 if(req.url.startsWith('/api/')){
  res.setHeader('content-type','application/json');
  if(req.method==='GET'){res.end(JSON.stringify(data));return;}
  let body='';for await(const chunk of req)body+=chunk;const command=JSON.parse(body);commands.push(command);
  if(failure){res.statusCode=failure;res.end(JSON.stringify({code:failure===409?'TALENT_VERSION_CONFLICT':'UNAVAILABLE'}));failure=null;return;}
  if(command.action==='vacancy'){
   if(command.operation==='save'){data.vacancies[0]={...data.vacancies[0],...command.payload,version:data.vacancies[0].version+1};data.briefs[0].spec=command.payload.spec;}
   else{const phases={submit:'review',review:'review',authorize:'authorized',publish:'published',close:'closed',revoke:'draft'};data.briefs[0].phase=phases[command.operation];data.vacancies[0].version++;if(command.operation==='publish')data.vacancies[0].status='open';if(command.operation==='close')data.vacancies[0].status='cancelled';}
  }
  if(command.action==='apply')data.applications=[{id:id(7),vacancy_id:id(4),candidate_id:id(6),stage:'sourced',version:1}];
  if(command.action==='move')data.applications[0]={...data.applications[0],stage:command.toStage,version:2};
  res.end(JSON.stringify({id:id(4)}));return;
 }
 if(req.url==='/bundle.js'){res.setHeader('content-type','text/javascript; charset=utf-8');res.end(readFileSync(folder+'/bundle.js'));return;}
 res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Talent QA</title></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--no-sandbox']});
const errors=[],results=[];
try{
 for(const lang of ['es','en','pt','fr']){
  data=initial();const t=operationsCopy(lang),page=await browser.newPage({viewport:{width:390,height:844}});page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/?lang='+lang);await page.getByLabel(t.selectClient).selectOption(id(2));await page.getByRole('button',{name:'QA Vacancy',exact:true}).click();
  await page.getByLabel(t.name,{exact:true}).fill('Retained draft '+lang);
  failure=503;await page.getByRole('button',{name:t.save,exact:true}).click();await page.getByRole('alert').waitFor();
  assert.equal(await page.getByLabel(t.name,{exact:true}).inputValue(),'Retained draft '+lang);
  const before=commands.at(-1);await page.getByRole('button',{name:t.retry,exact:true}).click();await page.getByText(t.saved,{exact:true}).waitFor();assert.equal(commands.at(-1).requestId,before.requestId);
  failure=409;await page.getByRole('button',{name:t.save,exact:true}).click();await page.getByText(t.conflict,{exact:true}).waitFor();
  assert.equal(await page.getByLabel(t.name,{exact:true}).inputValue(),'Retained draft '+lang);
  await page.getByRole('button',{name:t.refresh,exact:true}).click();await page.getByRole('button',{name:t.submit,exact:true}).click();await page.getByRole('button',{name:t.review,exact:true}).click();
  await page.getByLabel(t.evidence).fill('Business approval QA-02');await page.getByRole('button',{name:t.authorize,exact:true}).click();await page.getByRole('button',{name:t.publish,exact:true}).click();
  await page.getByLabel(t.vacancy,{exact:true}).selectOption(id(4));await page.getByLabel(t.candidate,{exact:true}).selectOption(id(6));await page.getByRole('button',{name:t.apply,exact:true}).click();
  await page.getByLabel(t.stage,{exact:true}).selectOption('screening');await page.getByRole('button',{name:t.move,exact:true}).click();await page.getByText(t.stages.screening,{exact:false}).first().waitFor();
  for(const width of [360,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
  const missingLabels=await page.locator('input,textarea,select').evaluateAll(nodes=>nodes.filter(n=>!n.closest('label')&&!n.getAttribute('aria-label')&&!n.labels?.length).length);assert.equal(missingLabels,0);
  await page.getByRole('link',{name:t.back,exact:true}).focus();await page.keyboard.press('Tab');assert.equal(await page.getByRole('link',{name:t.workspace,exact:true}).evaluate(el=>el===document.activeElement),true);assert.equal(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle),'solid');
  await page.screenshot({path:folder+'/'+lang+'-desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});await page.screenshot({path:folder+'/'+lang+'.png',fullPage:true});results.push({locale:lang,status:'PASS',scope:'real component with fixture API; flow, retry, conflict, 4 widths, labels and keyboard smoke'});await page.close();
 }
 assert.deepEqual(errors,[]);writeFileSync(folder+'/summary.json',JSON.stringify({results,consoleErrors:errors,authenticatedSupabase:'NOT_EXECUTED'},null,2)+'\n');console.log(JSON.stringify({results,consoleErrors:errors}));
}finally{await browser.close();await new Promise(r=>server.close(r));}
