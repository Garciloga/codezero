#!/usr/bin/env node
/**
 * Nara QA Master — anonymous access boundary browser smoke.
 * Read-only, exact QA Preview only, no fixture creation, no production calls.
 * Never write cookies, share credentials, raw URLs or page content to evidence.
 */
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {QA_PROJECT_REF} from '../lib/qa-master/catalog.mjs';
import {validatedQAPreview} from '../lib/qa-master/target.mjs';

const env=process.env;
const branch='feat/nara-qa-master-modular-certification-20261031';
if(env.GARCILOGA_QA_ANON_BROWSER!=='1'){
 console.log('NARA_QA_ANON_BROWSER SKIPPED · explicit QA opt-in required');
 process.exit(0);
}
const sha=env.GARCILOGA_QA_BROWSER_TARGET_SHA;
const target=validatedQAPreview({
 GARCILOGA_QA_BASE_URL:env.GARCILOGA_QA_BROWSER_TARGET_URL,
 GARCILOGA_QA_APPROVED_HOST:env.GARCILOGA_QA_BROWSER_TARGET_HOST,
 GARCILOGA_QA_PROJECT_REF:env.CODEZERO_SANDBOX_PROJECT_REF,
 GARCILOGA_QA_DEPLOYMENT_ID:env.GARCILOGA_QA_BROWSER_TARGET_DEPLOYMENT_ID,
 GARCILOGA_QA_DEPLOYMENT_SHA:sha,
 GARCILOGA_QA_ENV_CONFIRMED:'1'
},{sha,clean:true});
let share;
try{share=new URL(env.GARCILOGA_QA_BROWSER_SHARE_URL??'');}catch{share=null;}
const allowed=env.CODEZERO_ENVIRONMENT==='sandbox'&&env.VERCEL_ENV==='preview'&&
 env.VERCEL_GIT_COMMIT_REF===branch&&
 env.CODEZERO_SANDBOX_PROJECT_REF===QA_PROJECT_REF&&target&&
 /^[a-f0-9]{40}$/i.test(sha??'')&&share&&share.origin===target.origin&&
 share.searchParams.has('_vercel_share')&&share.searchParams.get('_vercel_share')?.length>12;
if(!allowed){
 console.error('NARA_QA_ANON_BROWSER BLOCKED · EXACT_QA_PREVIEW_AND_SHARE_REQUIRED');
 process.exit(2);
}

const journeys=[
 {id:'profile',path:'/profile'},
 {id:'admin',path:'/admin'},
 {id:'support-tickets',path:'/help/tickets'},
 {id:'notifications',path:'/notifications'},
 {id:'dashboard',path:'/dashboard'},
 {id:'inicio',path:'/inicio'}
];
const report={schemaVersion:1,kind:'anonymous-access-browser',
 targetSha:sha,targetDeploymentId:env.GARCILOGA_QA_BROWSER_TARGET_DEPLOYMENT_ID,
 projectRef:QA_PROJECT_REF,startedAt:new Date().toISOString(),
 certified:false,fixtureCreated:false,checks:[]};
let browser=null;
try{
 const {chromium}=await import('@playwright/test');
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({serviceWorkers:'block',ignoreHTTPSErrors:false});
 // Never make cross-origin requests or state-changing HTTP requests.
 await context.route('**/*',route=>{
  const request=route.request();
  try{
   const url=new URL(request.url());
   if(url.origin===target.origin&&['GET','HEAD'].includes(request.method()))
    return route.continue();
  }catch{}
  return route.abort();
 });
 const bootstrap=await context.newPage();
 try{
  await bootstrap.goto(share.toString(),{waitUntil:'domcontentloaded',timeout:30000});
  const res=await context.request.get(target.origin+'/api/qa-master/attestation',
   {maxRedirects:0,timeout:12000});
  const obj=res.status()===200?await res.json().catch(()=>null):null;
  if(obj?.schemaVersion!==1||obj?.environment!=='qa'||
     obj?.projectRef!==QA_PROJECT_REF||obj?.sha!==sha)
    throw Error('QA_ATTESTATION_FAILED');
  report.checks.push({id:'server-attestation',status:'PASS',reason:'EXACT_QA_SHA'});
 }catch{
  report.checks.push({id:'server-attestation',status:'BLOCKED',reason:'QA_ATTESTATION_FAILED'});
 }
 await bootstrap.close();
 if(report.checks[0].status==='PASS'){
  for(const journey of journeys){
   const page=await context.newPage();
   try{
    const res=await page.goto(target.origin+journey.path,
     {waitUntil:'domcontentloaded',timeout:30000});
    const code=res?.status()??0;
    // Next.js streaming redirects may first render /inicio with HTTP 200,
    // then navigate to /login only after client hydration.
    // Require the actual login form; never pass a transient 200 by itself.
    if(code===200&&new URL(page.url()).pathname!=='/login')
     await page.waitForURL(url=>url.pathname==='/login',{timeout:12000}).catch(()=>{});
    const finalPath=new URL(page.url()).pathname;
    const realLogin=finalPath==='/login'&&
     (await page.locator('input[name="password"]').count())>0;
    const denied=realLogin||[401,403,404].includes(code);
    report.checks.push({id:journey.id,status:denied?'PASS':'FAIL',
     reason:denied?'ANONYMOUS_ACCESS_DENIED':'ANONYMOUS_ACCESS_UNEXPECTED',
     httpStatus:code});
   }catch{
    report.checks.push({id:journey.id,status:'BLOCKED',reason:'QA_NAVIGATION_UNAVAILABLE'});
   }finally{await page.close().catch(()=>{});}
  }
 }
 await context.close();
}catch{
 report.checks.push({id:'browser-runtime',status:'BLOCKED',reason:'QA_BROWSER_UNAVAILABLE'});
}finally{await browser?.close().catch(()=>{});}
report.finishedAt=new Date().toISOString();
report.overall=report.checks.some(x=>x.status==='FAIL')?'FAIL':
 report.checks.length!==journeys.length+1||
 report.checks.some(x=>x.status==='BLOCKED')?'BLOCKED':'PASS';
// Browser checks alone cannot certify a module or platform.
report.certified=false;
const out=resolve(fileURLToPath(new URL('../',import.meta.url)),'reports/qa-master');
mkdirSync(out,{recursive:true});
writeFileSync(resolve(out,'anonymous-access-evidence.json'),
 JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log('NARA_QA_ANON_BROWSER '+report.overall+' · checks='+
 report.checks.map(x=>x.id+':'+x.status).join(','));
process.exitCode=report.overall==='PASS'?0:2;
