import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {validateCrossBrowserQaEnvironment} from './enterprise-qa-cross-browser-e2e.mjs';

const FOREIGN_ORIGIN='https://attacker.invalid';
export const VISITOR_NEGATIVE_CASES=Object.freeze([
  {name:'guest profile export denied',path:'/api/profile/export',method:'GET',expected:401},
  {name:'foreign origin invitation denied',path:'/api/teams/accept',method:'POST',expected:403,
    contentType:'application/x-www-form-urlencoded',data:'invitation_id=00000000-0000-0000-0000-000000000001'},
  {name:'foreign origin Stripe checkout denied',path:'/api/stripe/checkout',method:'POST',expected:403,
    contentType:'application/json',data:'{"plan":"starter","paymentAuthorization":true}'},
  {name:'foreign origin support ticket denied',path:'/api/support/tickets',method:'POST',expected:403,
    contentType:'application/json',data:'{}'},
  {name:'QA Stripe webhook disabled',path:'/api/stripe/webhook',method:'POST',expected:503,
    contentType:'application/json',data:'{}'},
]);

/** This runner only exercises requests that must fail BEFORE any protected state change. */
export function assertVisitorSecurityCase(item) {
  if(!VISITOR_NEGATIVE_CASES.includes(item))throw Error('QA_SECURITY_CASE_NOT_APPROVED');
  if(item.method==='POST' && item.path!=='/api/stripe/webhook' &&
    item.path!=='/api/teams/accept' && item.path!=='/api/stripe/checkout' &&
    item.path!=='/api/support/tickets')throw Error('QA_SECURITY_MUTATION_NOT_APPROVED');
  return item;
}
export async function runVisitorSecurityQa(env=process.env){
  const {origin,share,bypass}=validateCrossBrowserQaEnvironment({...env,CODEZERO_BROWSER_ENGINE:'chromium'});
  const {chromium}=await import('../sandbox-runtime/node_modules/playwright/index.mjs');
  const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const results=[];
  try{
    const context=await browser.newContext({
      ...(bypass?{extraHTTPHeaders:{'x-vercel-protection-bypass':bypass}}:{}),
    });
    const page=await context.newPage();
    const response=await page.goto(share||origin+'/',{waitUntil:'domcontentloaded',timeout:24000});
    assert.equal(response?.status(),200,'protected QA preview access');
    assert.equal(new URL(page.url()).origin,origin);
    for(const item of VISITOR_NEGATIVE_CASES){
      assertVisitorSecurityCase(item);
      try {
        const requestOpts={timeout:15000,failOnStatusCode:false,
          ...(item.method==='POST'?{
            headers:{...(item.path==='/api/stripe/webhook'?{}:{origin:FOREIGN_ORIGIN}),
              'content-type':item.contentType},data:item.data,
          }:{})};
        const res=item.method==='GET'?
          await context.request.get(origin+item.path,requestOpts):
          await context.request.post(origin+item.path,requestOpts);
        const contentType=res.headers()['content-type']||'';
        const pass=res.status()===item.expected && !contentType.includes('text/html');
        results.push({name:item.name,pass,http:res.status(),expected:item.expected});
      }catch(e){
        results.push({name:item.name,pass:false,reason:'request failed (no sensitive detail logged)'});
      }
    }
    let health={status:'unverified',ready:false};
    try{
      const res=await context.request.get(origin+'/api/health',{timeout:12000});
      const data=await res.json();
      health={status:res.status(),ready:res.status()===200 && data.ok===true && data.database===true};
    }catch {health={status:'unavailable',ready:false};}
    const summary={scope:'public visitor negative HTTP only',engine:'chromium',
      deploymentHealth:health,passed:results.filter(x=>x.pass).length,
      failed:results.filter(x=>!x.pass).length,cases:results,
      integralE2eCertified:false};
    console.log('ENTERPRISE_VISITOR_NEGATIVE_QA '+JSON.stringify(summary));
    await context.close();
    return summary;
  }finally{await browser.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{const r=await runVisitorSecurityQa();if(r.failed)process.exitCode=1;}
  catch(e){console.error('VISITOR_SECURITY_QA_FAILED '+String(e.message).split('\n')[0].slice(0,150));process.exitCode=1;}
}
