// Controlled laboratory measurements only. Real Next build, synthetic local Auth.
// Never accepts a remote origin or uses real credentials.
import {chromium,devices} from 'playwright';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {RELEASE_PERSONAS,RELEASE_FIXTURE_LOGIN} from './release-supabase-fixture.mjs';
const arg=name=>process.argv[process.argv.indexOf(name)+1];
const origin=arg('--origin'),output=arg('--out'),label=arg('--label');
if(origin!=='http://127.0.0.1:3295'||!output||!label)throw Error('LOCAL_FIXTURE_METRICS_CONFIGURATION_REQUIRED');
const samples=3,conditions={cpuSlowdown:4,latencyMs:150,downloadBitsPerSecond:1600000,uploadBitsPerSecond:750000,cache:'disabled per sample',samples,warmup:1,settleAfterLoadMs:1000};
const results=[];const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const mobile of [false,true])for(const colorScheme of ['light','dark']){
  for(let sample=0;sample<=samples;sample++){
   const context=await browser.newContext({...mobile?devices['Pixel 7']:{viewport:{width:1440,height:900}},colorScheme,locale:'es-MX'});
   await context.addInitScript(()=>{
    const state={lcp:null,cls:0,interactions:[],errors:[]};let sessionStart=0,lastShift=0,sessionScore=0;
    window.__p0Metrics=state;
    try{new PerformanceObserver(list=>{for(const entry of list.getEntries())state.lcp=entry.startTime;}).observe({type:'largest-contentful-paint',buffered:true});}catch(e){state.errors.push(e.name);}
    try{new PerformanceObserver(list=>{for(const entry of list.getEntries()){
     if(entry.hadRecentInput)continue;
     if(!sessionStart||entry.startTime-lastShift>1000||entry.startTime-sessionStart>5000){sessionStart=entry.startTime;sessionScore=entry.value;}else sessionScore+=entry.value;
     lastShift=entry.startTime;state.cls=Math.max(state.cls,sessionScore);
    }}).observe({type:'layout-shift',buffered:true});}catch(e){state.errors.push(e.name);}
    try{new PerformanceObserver(list=>{for(const entry of list.getEntries())if(entry.interactionId)state.interactions.push({id:entry.interactionId,duration:entry.duration});}).observe({type:'event',durationThreshold:16,buffered:true});}catch(e){state.errors.push(e.name);}
   });
   const page=await context.newPage(),cdp=await context.newCDPSession(page);
   await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
   await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:conditions.latencyMs,downloadThroughput:conditions.downloadBitsPerSecond/8,uploadThroughput:conditions.uploadBitsPerSecond/8});
   await cdp.send('Emulation.setCPUThrottlingRate',{rate:conditions.cpuSlowdown});
   async function measure(path){
    const response=await page.goto(origin+path,{waitUntil:'load'});assert.equal(response.status(),200);assert.equal(new URL(page.url()).pathname,path);
    await page.waitForTimeout(conditions.settleAfterLoadMs);
    if(path==='/login'){
     await page.locator('input[name="email"]').click();await page.keyboard.type('probe');
    }else{
     const toggle=page.locator(mobile?'details.vivo-mobile-navigation > summary':'.vivo-toolbar details.notification-bell > summary').first();
     await toggle.click();assert.equal(await toggle.evaluate(el=>el.parentElement.open),true,'first action must open disclosure');
     await toggle.click();assert.equal(await toggle.evaluate(el=>el.parentElement.open),false,'second distinct action closes disclosure');
    }
    await page.waitForTimeout(250);
    const metric=await page.evaluate(()=>{
     const s=window.__p0Metrics,n=performance.getEntriesByType('navigation')[0];
     const durations=s.interactions.map(x=>x.duration),observed=durations.length?Math.max(...durations):null;
     return {path:location.pathname,ttfbMs:n.responseStart-n.startTime,lcpMs:s.lcp,cls:s.cls,
      eventTimingMaxMs:observed,inpLabUpperBoundMs:observed??16,eventTimingResolutionMs:16,
      interactionCount:performance.interactionCount??null,
      jsEncodedBodyBytes:performance.getEntriesByType('resource').filter(e=>e.initiatorType==='script').reduce((sum,e)=>sum+e.encodedBodySize,0),observerErrors:s.errors};
    });
    assert.equal(metric.observerErrors.length,0);assert.ok(metric.lcpMs>0);assert.ok(metric.ttfbMs>0);
    if(sample)results.push({...metric,device:mobile?'Pixel 7 emulated':'desktop',colorScheme,sample});
    console.log(JSON.stringify({label,device:mobile?'mobile':'desktop',colorScheme,sample,path,...metric}));
   }
   try{
    await measure('/login');
    await page.locator('input[name="email"]').fill(RELEASE_PERSONAS.learner.email);await page.locator('input[name="password"]').fill(RELEASE_FIXTURE_LOGIN);
    const login=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login');
    await page.locator('form button[type="submit"]').click();assert.equal((await login).status(),200);await page.waitForURL(/\/inicio(?:\?|$)/);
    await measure('/inicio');await measure('/profile');
   }finally{await context.close();}
  }
 }
}finally{await browser.close();}
const percentile=(values,p)=>[...values].sort((a,b)=>a-b)[Math.max(0,Math.ceil(values.length*p)-1)];
const groups=[];
for(const device of ['desktop','Pixel 7 emulated'])for(const colorScheme of ['light','dark'])for(const path of ['/login','/inicio','/profile']){
 const rows=results.filter(x=>x.device===device&&x.colorScheme===colorScheme&&x.path===path);
 groups.push({device,colorScheme,path,samples:rows.length,ttfbMedianMs:percentile(rows.map(x=>x.ttfbMs),.5),lcpP75Ms:percentile(rows.map(x=>x.lcpMs),.75),inpLabP75UpperBoundMs:percentile(rows.map(x=>x.inpLabUpperBoundMs),.75),clsMax:Math.max(...rows.map(x=>x.cls)),jsEncodedBodyBytesMedian:percentile(rows.map(x=>x.jsEncodedBodyBytes),.5)});
}
await writeFile(output,JSON.stringify({label,conditions,limitations:['Laboratory measurements against synthetic Auth/PostgREST; not remote QA or field Web Vitals.','Three samples per group; p75 is the largest of three, not a statistically stable field percentile.','Event Timing durations below 16ms are represented as an upper bound of 16ms.','Only Login/Inicio/Profile; no certification of Harkat, Clock In, Time Off, Expediente, Prisma or Pocket.','Client network is throttled; fixture database/server transport remains local.'],results,groups},null,2)+'\n');
