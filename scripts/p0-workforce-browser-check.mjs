// Real React components, synthetic HTTP responses. Does not certify authenticated E2E.
import {build} from 'esbuild';
import {chromium,devices} from 'playwright';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const dir=await mkdtemp(join(tmpdir(),'garciloga-p0-'));
await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import {LeaveWorkspace} from './app/asistencia/ausencias/workspace';import {Checada} from './app/asistencia/checada';const mode=new URL(location.href).searchParams.get('mode');createRoot(document.getElementById('root')).render(mode==='clock'?<Checada organizationId="qa-org" userId="qa-user" compact/>:<LeaveWorkspace organizationId="qa-org" isManager={false} canEdit={mode!=='readonly'}/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,outfile:join(dir,'app.js'),jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},loader:{'.woff2':'empty'},logLevel:'silent',plugins:process.env.P0_BASELINE?[{name:'baseline',setup(b){b.onLoad({filter:/app\/asistencia\/(checada|ausencias\/workspace)\.tsx$/},args=>({contents:execFileSync('git',['show',(process.env.P0_BASELINE_REF??'cefc1a2')+':'+args.path.slice(process.cwd().length+1)],{encoding:'utf8'}),loader:'tsx',resolveDir:args.path.slice(0,args.path.lastIndexOf('/'))}));}}]:[]});
const server=createServer(async(req,res)=>{
 const file=req.url==='/app.js'?'app.js':req.url==='/app.css'?'app.css':null;
 res.setHeader('Content-Type',file?.endsWith('.js')?'application/javascript':file?'text/css':'text/html');
 res.end(file?await readFile(join(dir,file)):'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true});
 for(const mobile of [false,true])for(const theme of ['light','dark']){
  const context=await browser.newContext({...mobile?devices['Pixel 7']:{viewport:{width:1440,height:900}},colorScheme:theme});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('PAGEERROR',e.message);});
  let punches=0,submissions=[],failFirst=true,holdFlush=false,releaseFlush;
  let flushStarted;let started=new Promise(resolve=>{flushStarted=resolve;});
  await page.addInitScript(()=>{Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition:(_,fail)=>setTimeout(()=>fail({code:1}),100)}});});
  await page.route('**/api/v1/**',async route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;
   let data={};let status=200;
   if(path.endsWith('shift-status'))data={state:'OUT_OF_SHIFT',timerSeconds:0,workedMinutesSoFar:0,alerts:[],shift:null,rules:{breaks:[]}};
   else if(path.endsWith('/punches')){punches++;if(holdFlush){flushStarted();await new Promise(resolve=>{releaseFlush=resolve;});}else await new Promise(r=>setTimeout(r,120));data={results:[{status:'ACCEPTED'}]};}
   else if(path.endsWith('/policies'))data={policies:[{id:'policy',name:'Vacaciones',category:'VACATION',jurisdiction_code:'MX',is_paid:true}]};
   else if(path.endsWith('/balance'))data={policies:{policy:{availableUnits:20,buckets:[]}}};
   else if(path.endsWith('/preview'))data={calendarDays:1,netDeductibleUnits:1,projectedAvailableUnits:19,projectedSufficient:true,projectionOnly:false,canSubmitNow:true,excludedDates:[]};
   else if(path.endsWith('/requests')&&req.method()==='POST'){
    submissions.push(req.postDataJSON());await new Promise(r=>setTimeout(r,120));
    if(failFirst){failFirst=false;status=503;data={error:'TEMPORARILY_UNAVAILABLE'};}else data={requestId:'request-qa-1'};
   }else if(path.endsWith('/requests'))data={requests:[]};
   else if(path.endsWith('/future'))data={reservations:[]};
   await route.fulfill({status,json:data});
  });
  const base=`http://127.0.0.1:${server.address().port}`;
  await page.goto(base+'/?mode=clock');await page.evaluate(theme=>{document.documentElement.dataset.appearance=theme;},theme);
  const clock=page.getByRole('button',{name:'Registrar entrada',exact:true});await clock.waitFor();
  await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Registrar entrada'&&!b.disabled));
  // Synchronous clicks exercise the gap before React can commit disabled state.
  await clock.evaluate(b=>{b.click();b.click();b.click();});
  await page.getByText('Marca registrada.',{exact:true}).waitFor();assert.equal(punches,1);
  await page.goto(base+'/?mode=leave');
  await page.getByLabel('Desde',{exact:true}).fill('2026-12-01');await page.getByLabel('Hasta',{exact:true}).fill('2026-12-01');
  await page.getByRole('button',{name:'Simular días y saldo'}).click();
  const submit=page.getByRole('button',{name:'Enviar solicitud',exact:true});await submit.waitFor();
  await submit.evaluate(b=>{b.click();b.click();b.click();});
  await page.getByText('TEMPORARILY_UNAVAILABLE',{exact:true}).waitFor();assert.equal(submissions.length,1);
  await submit.click();await page.getByText(/Solicitud enviada con folio/).waitFor();assert.equal(submissions.length,2);
  assert.equal(submissions[0].idempotencyKey,submissions[1].idempotencyKey,'uncertain retry must reuse receipt key');
  await page.goto(base+'/?mode=readonly');await page.getByText('Tu administrador habilitó este módulo solo para consulta.',{exact:false}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Simular días y saldo'}).count(),0);
  // A newly queued mark must survive acknowledgment of an older in-flight batch.
  await page.evaluate(()=>localStorage.setItem('tt-queue:qa-org',JSON.stringify([{clientPunchId:'old',type:'CLOCK_IN'}])));
  holdFlush=true;
  await page.goto(base+'/?mode=clock');await started;
  await page.evaluate(()=>{const key='tt-queue:qa-org';localStorage.setItem(key,JSON.stringify([...JSON.parse(localStorage.getItem(key)),{clientPunchId:'new',type:'BREAK_START'}]));});
  holdFlush=false;releaseFlush();
  await page.getByText('Marcas sin conexión sincronizadas.',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('tt-queue:qa-org')).map(p=>p.clientPunchId)),['new']);
  assert.deepEqual(errors,[]);console.log(`PASS ${mobile?'Android Chromium emulado':'Desktop Chromium'} / ${theme}: one request per burst, retry key stable, visible success, readonly, concurrent offline queue preserved`);
  await context.close();
 }
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});}
