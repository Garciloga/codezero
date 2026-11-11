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
await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import {LeaveWorkspace} from './app/asistencia/ausencias/workspace';import {Checada} from './app/asistencia/checada';const params=new URL(location.href).searchParams;const mode=params.get('mode');const user=params.get('user')??'00000000-0000-4000-8000-000000000001';const org=params.get('org')??'qa-org';createRoot(document.getElementById('root')).render(mode==='clock'?<Checada key={org+user} organizationId={org} userId={user} compact/>:<LeaveWorkspace organizationId="qa-org" isManager={false} canEdit={mode!=='readonly'}/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,outfile:join(dir,'app.js'),jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},loader:{'.woff2':'empty'},logLevel:'silent',plugins:process.env.P0_BASELINE?[{name:'baseline',setup(b){b.onLoad({filter:/app\/asistencia\/(checada|ausencias\/workspace)\.tsx$/},args=>({contents:execFileSync('git',['show',(process.env.P0_BASELINE_REF??'cefc1a2')+':'+args.path.slice(process.cwd().length+1)],{encoding:'utf8'}),loader:'tsx',resolveDir:args.path.slice(0,args.path.lastIndexOf('/'))}));}}]:[]});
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
  let punches=0,writes=0,submissions=[],punchBodies=[],failFirst=true,holdFlush=false,releaseFlush,rejectNew=true,incomplete=false;
  const userA='00000000-0000-4000-8000-000000000001',userB='00000000-0000-4000-8000-000000000002';
  let sessionUser=userA;const queueA='tt-queue:v2:qa-org:'+userA;
  let flushStarted;let started=new Promise(resolve=>{flushStarted=resolve;});
  await page.addInitScript(()=>{Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition:(_,fail)=>setTimeout(()=>fail({code:1}),100)}});});
  await page.route('**/api/v1/**',async route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;
   let data={};let status=200;
   if(path.endsWith('shift-status')&&req.headers()['x-garciloga-actor']&&req.headers()['x-garciloga-actor']!==sessionUser){await route.fulfill({status:409,json:{error:'ATTENDANCE_ACTOR_MISMATCH'}});return;}
   if(path.endsWith('shift-status'))data={state:'OUT_OF_SHIFT',timerSeconds:0,workedMinutesSoFar:0,alerts:[],shift:null,rules:{breaks:[]}};
   else if(path.endsWith('/punches')){
    punches++;const body=req.postDataJSON();punchBodies.push(body);
    if(body.expectedUserId&&body.expectedUserId!==sessionUser){status=409;data={error:'ATTENDANCE_ACTOR_MISMATCH'};}
    else if(rejectNew&&body.punches.some(p=>p.clientPunchId==='new')){status=503;data={error:'TEMPORARY'};}
    else{
     if(holdFlush){flushStarted();await new Promise(resolve=>{releaseFlush=resolve;});}else await new Promise(r=>setTimeout(r,120));
     if(incomplete)data={results:[]};
     else{writes+=body.punches.length;data={results:body.punches.map(p=>({clientPunchId:p.clientPunchId,status:'ACCEPTED'}))};}
    }
   }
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
  await page.evaluate(key=>localStorage.setItem(key,JSON.stringify([{clientPunchId:'old',type:'CLOCK_IN'}])),queueA);
  holdFlush=true;
  await page.goto(base+'/?mode=clock');await started;
  await page.getByText('Sincronizando marcas pendientes…',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Registrar entrada',exact:true}).isDisabled(),true);
  await page.evaluate(key=>localStorage.setItem(key,JSON.stringify([...JSON.parse(localStorage.getItem(key)),{clientPunchId:'new',type:'BREAK_START'}])),queueA);
  holdFlush=false;releaseFlush();
  await page.getByText(/Tus marcas siguen guardadas en este dispositivo/).waitFor();
  assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).map(p=>p.clientPunchId),queueA),['new']);
  rejectNew=false;await page.getByRole('button',{name:'Reintentar sincronización'}).click();
  await page.getByText('Marcas sin conexión sincronizadas.',{exact:true}).waitFor();
  // B must not read/replay A's queue or the unowned legacy queue.
  const legacy=JSON.stringify([{clientPunchId:'legacy-unowned',type:'CLOCK_IN'}]);
  await page.evaluate(({key,legacy,userA})=>{
   localStorage.setItem(key,JSON.stringify(Array.from({length:51},(_,i)=>({clientPunchId:'owner-'+i,type:'CLOCK_IN'}))));
   localStorage.setItem('tt-queue:qa-org',legacy);
   localStorage.setItem('tt-queue:v2:other-company:'+userA,JSON.stringify([{clientPunchId:'other-company',type:'CLOCK_IN'}]));
  },{key:queueA,legacy,userA});
  const beforeSwitch=punches;sessionUser=userB;
  await page.goto(base+'/?mode=clock&user='+userB);
  await page.getByText(/Hay marcas antiguas sin autor verificable/).waitFor();
  assert.equal(punches,beforeSwitch);
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).length,queueA),51);
  const beforeDrain=punchBodies.length;sessionUser=userA;await page.goto(base+'/?mode=clock');
  await page.getByText('Marcas sin conexión sincronizadas.',{exact:true}).waitFor();
  assert.deepEqual(punchBodies.slice(beforeDrain).map(b=>b.punches.length),[50,1]);
  assert.ok(punchBodies.slice(beforeDrain).every(b=>b.expectedUserId===userA&&b.organizationId==='qa-org'));
  assert.equal(await page.evaluate(()=>localStorage.getItem('tt-queue:qa-org')),legacy);
  assert.equal(await page.evaluate(user=>JSON.parse(localStorage.getItem('tt-queue:v2:other-company:'+user)).length,userA),1);
  // A stale rendered page cannot write under B's authenticated session.
  sessionUser=userB;const beforeWrongActor=writes;
  await page.getByRole('button',{name:'Registrar entrada',exact:true}).click();
  await page.getByText(/La sesión cambió/).waitFor();assert.equal(writes,beforeWrongActor);
  assert.equal(await page.getByRole('button',{name:'Registrar entrada',exact:true}).isDisabled(),true);
  sessionUser=userA;
  await page.evaluate(key=>localStorage.setItem(key,JSON.stringify([{clientPunchId:'unconfirmed',type:'CLOCK_IN'}])),queueA);
  incomplete=true;await page.goto(base+'/?mode=clock');
  await page.getByText(/Falta confirmar parte del envío/).waitFor();
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).length,queueA),1);
  incomplete=false;await page.getByRole('button',{name:'Reintentar sincronización'}).click();
  await page.getByText('Marcas sin conexión sincronizadas.',{exact:true}).waitFor();
  // Storage failure cannot claim persistence; retry keeps the original ID.
  await page.evaluate(()=>{
   window.originalSet=Storage.prototype.setItem;
   Storage.prototype.setItem=function(){throw Error('QuotaExceededError');};
   Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});
   const random=crypto.randomUUID.bind(crypto);crypto.randomUUID=()=>{window.pendingId=random();return window.pendingId;};
  });
  await page.getByRole('button',{name:'Registrar entrada',exact:true}).click();
  await page.getByText(/No pudimos guardar la marca en este dispositivo/).waitFor();
  const pendingId=await page.evaluate(()=>window.pendingId);
  await page.evaluate(()=>{Storage.prototype.setItem=window.originalSet;Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});});
  await page.getByRole('button',{name:'Reintentar marca pendiente'}).click();
  await page.getByText('Marca registrada.',{exact:true}).waitFor();
  assert.equal(punchBodies.at(-1).punches[0].clientPunchId,pendingId);
  assert.ok(!punchBodies.some(b=>b.punches.some(p=>p.clientPunchId==='legacy-unowned'||p.clientPunchId==='other-company')));
  assert.ok(punchBodies.every(b=>b.offlineQueueVersion===2));
  assert.deepEqual(errors,[]);console.log(`PASS ${mobile?'Android Chromium emulado':'Desktop Chromium'} / ${theme}: one-click, user/company isolation, stale-session rejection, 50+1 batches, legacy preserved, partial ack retained, storage retry stable`);
  await context.close();
 }
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});}
