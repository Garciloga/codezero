import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {isAbsolute,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '../sandbox-runtime/node_modules/playwright/index.mjs';

// READ-ONLY independent WCAG + responsive browser suite. Run on private Windows QA sessions.
// No writes, no external hosts, no identities/tokens in output or repository.
const origin='https://codezero-po1vvatip-codezerov1.vercel.app';
const hostname=new URL(origin).hostname;
const token=process.env.VERCEL_OIDC_TOKEN;
assert.ok(token?.trim(),'BLOCKED: Vercel short-lived Preview OIDC token unavailable');
assert.equal(process.env.GARCILOGA_INTERNAL_QA_URL,origin+'/','BLOCKED: incorrect Preview QA URL');
assert.equal(process.env.GARCILOGA_INTERNAL_QA_HOST,hostname,'BLOCKED: incorrect Preview QA hostname');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const roles={
  owner:['/dashboard','/internal','/internal/team','/internal/finance','/internal/career-lab','/internal/enterprise-lab'],
  finance:['/dashboard','/internal','/internal/finance'],
  staff:['/dashboard','/internal'],
  outsider:['/dashboard','/programas'],
};
const widths=[320,360,390,412];
const axeSource=await readFile(new URL('../sandbox-runtime/node_modules/axe-core/axe.min.js',import.meta.url),'utf8');
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const results={pass:0,fail:0,blocked:0,skipped:0};
// The enterprise lab is an optional, mock-data demonstration guarded on the server
// by CODEZERO_ENTERPRISE_PREVIEW=1; this Preview deliberately keeps it disabled.
// A server HTTP 404 is the only response counted as an intentional omission.
const optionalDisabledRoutes=new Set(['/internal/enterprise-lab']);
function result(state,key,detail=''){
  results[state]++;
  console.log('QA_A11Y '+state.toUpperCase()+' '+key+(detail?' '+detail:''));
}
try{
  for(const [role,paths] of Object.entries(roles)){
    const session=process.env['GARCILOGA_INTERNAL_'+role.toUpperCase()+'_STATE'];
    assert.ok(session && isAbsolute(session),'BLOCKED: missing absolute '+role+' QA session path');
    const rel=relative(root,resolve(session));
    assert.ok(rel.startsWith('..')||isAbsolute(rel),'BLOCKED: QA session must be outside repository');
    assert.ok(resolve(session).includes(hostname),'BLOCKED: old Preview session is not acceptable');
    await access(session);
    const context=await browser.newContext({storageState:session,viewport:{width:390,height:844},reducedMotion:'reduce'});
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin||!['GET','HEAD'].includes(req.method()))return route.abort();
      return route.continue({headers:{...req.headers(),'x-vercel-trusted-oidc-idp-token':token}});
    });
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',err=>errors.push(err.name));
    for(const pathname of paths){
      let response;
      try{
        response=await page.goto(origin+pathname,{waitUntil:'domcontentloaded',timeout:28000});
        await page.waitForTimeout(650);
        await page.locator('body').waitFor({state:'visible',timeout:10000});
      }catch{
        result('blocked',role+' '+pathname+' NAVIGATION_UNAVAILABLE');
        continue;
      }
      const final=new URL(page.url());
      const httpStatus=response?.status()??0;
      if(role==='owner'&&optionalDisabledRoutes.has(pathname)&&
         final.origin===origin&&httpStatus===404){
        result('skipped',role+' '+pathname+' OPTIONAL_FEATURE_DISABLED_HTTP_404_NOT_SCANNED');
        continue;
      }
      if(final.origin!==origin||final.pathname!==pathname||[401,403,404].includes(httpStatus)){
        result('blocked',role+' '+pathname+' NOT_THE_REQUESTED_PAGE');
        continue;
      }
      try{
        await page.evaluate(axeSource);
        const a=await page.evaluate(async()=>window.axe.run(document,{
          runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}
        }));
        const found=a.violations.map(v=>v.id).sort();
        if(found.length)result('fail',role+' '+pathname+' AXE_VIOLATIONS='+found.join(','));
        else result('pass',role+' '+pathname+' AXE_WCAG_A_AA_0');
      }catch{
        result('blocked',role+' '+pathname+' AXE_NOT_EXECUTED');
      }
      if(errors.length)result('fail',role+' '+pathname+' JS_EXCEPTIONS='+errors.length);
      else result('pass',role+' '+pathname+' NO_JS_EXCEPTIONS');
      errors.length=0;
      const responsive=[role,pathname].join(':');
      if((role==='owner'&&['/internal/team','/dashboard'].includes(pathname))||
         (role==='finance'&&pathname==='/internal/finance')||
         (role==='outsider'&&pathname==='/programas')){
        for(const width of widths){
          await page.setViewportSize({width,height:844});
          await page.waitForTimeout(150);
          const dims=await page.evaluate(()=>({view:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
          if(dims.scroll<=dims.view+1)result('pass',responsive+' MOBILE_'+width+'_NO_OVERFLOW');
          else result('fail',responsive+' MOBILE_'+width+'_OVERFLOW');
        }
        await page.setViewportSize({width:390,height:844});
      }
    }
    await context.close();
  }
}finally{await browser.close();}
console.log('QA_A11Y_SUMMARY '+JSON.stringify(results));
if(results.fail||results.blocked)process.exitCode=1;
