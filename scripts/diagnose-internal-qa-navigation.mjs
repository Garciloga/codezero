import assert from 'node:assert/strict';
import {access} from 'node:fs/promises';
import {isAbsolute,resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '../sandbox-runtime/node_modules/playwright/index.mjs';

// Prints only HTTP status codes and route/DOM boolean flags; never prints
// authorization headers, cookies, localStorage, identity or response body.
const hostname='codezero-po1vvatip-codezerov1.vercel.app';
const origin='https://'+hostname;
assert.equal(process.env.GARCILOGA_INTERNAL_QA_URL,origin+'/','BLOCKED: wrong QA target URL');
assert.equal(process.env.GARCILOGA_INTERNAL_QA_HOST,hostname,'BLOCKED: wrong QA target host');
const token=process.env.VERCEL_OIDC_TOKEN;
assert.ok(token?.trim(),'BLOCKED: short-lived OIDC authorization is missing');
const repoRoot=resolve(fileURLToPath(new URL('../',import.meta.url)));
const roles=['owner','finance','staff','outsider'];
const statePaths={};
for(const role of roles){
  const path=process.env['GARCILOGA_INTERNAL_'+role.toUpperCase()+'_STATE'];
  assert.ok(path && isAbsolute(path),'BLOCKED: missing absolute QA storageState for '+role);
  const sub=relative(repoRoot,resolve(path));
  assert.ok(sub.startsWith('..')||isAbsolute(sub),'BLOCKED: QA states must remain outside repository');
  assert.ok(resolve(path).includes(hostname),'BLOCKED: refusing storageState from previous preview host');
  await access(path);
  statePaths[role]=path;
}
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
let failures=0;
try{
  for(const role of roles){
    const context=await browser.newContext({storageState:statePaths[role],viewport:{width:390,height:844},reducedMotion:'reduce'});
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin||!['GET','HEAD'].includes(req.method()))return route.abort();
      return route.continue({headers:{...req.headers(),'x-vercel-trusted-oidc-idp-token':token}});
    });
    const page=await context.newPage();
    const redirects=[];
    page.on('response',r=>{
      if(r.url().startsWith(origin+'/') && [301,302,303,307,308].includes(r.status()))redirects.push(r.status());
    });
    for(const path of ['/dashboard','/internal','/internal/team','/internal/finance']){
      redirects.length=0;
      let status='NO_RESPONSE',errorCode='';
      try{
        const response=await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:25000});
        status=String(response?.status()??'NO_RESPONSE');
        await page.waitForTimeout(1300); // Let Next app-router hydration/redirect settle.
      }catch(err){
        errorCode=err?.name==='TimeoutError'?'TIMEOUT':'NAVIGATION_ERROR';
      }
      const resolved=new URL(page.url());
      const actualPath=resolved.origin===origin?resolved.pathname:'CROSS_ORIGIN_BLOCKED';
      const markers=await page.evaluate(()=>({
        ownerAdminLink:!!document.querySelector('a[href="/admin"]'),
        financeLink:!!document.querySelector('a[href="/internal/finance"]'),
        teamLink:!!document.querySelector('a[href="/internal/team"]'),
        staffForms:document.querySelectorAll('form[action="/api/internal/staff"]').length,
        passwordPrompt:!!document.querySelector('input[type="password"]'),
        alertShown:!!document.querySelector('[role="alert"]'),
        notFound:!!document.querySelector('next-error-h1') || /^404/.test(document.title),
      })).catch(()=>({domUnreadable:true}));
      const row={role:role.toUpperCase(),requested:path,status,finalPath:actualPath,...markers};
      if(redirects.length)row.redirectHttpCodes=[...new Set(redirects)];
      if(errorCode){row.problem=errorCode;failures++}
      console.log('QA_ROUTE '+JSON.stringify(row));
    }
    await context.close();
  }
}finally{await browser.close();}
console.log('QA_DIAGNOSTIC_COMPLETED '+(failures?'WITH_NAVIGATION_ERRORS':'REQUESTS_OBSERVED'));
if(failures)process.exitCode=1;
