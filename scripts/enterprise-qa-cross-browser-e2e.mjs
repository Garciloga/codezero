import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {assertQaPreviewUrl} from './enterprise-qa-http-e2e.mjs';
import {assertQaShareUrl} from './enterprise-qa-browser-e2e.mjs';

const QA_SUPABASE='https://lfbviwinvgcydgcpfezp.supabase.co';
export const CROSS_BROWSER_ENGINES=Object.freeze(['chromium','firefox','webkit']);
export const CROSS_BROWSER_PUBLIC_ROUTES=Object.freeze(['/','/login','/pricing','/companies','/programas','/contact']);
export const CROSS_BROWSER_GUEST_ROUTES=Object.freeze(['/dashboard','/profile','/teams']);

export function validateCrossBrowserQaEnvironment(env){
  const origin=assertQaPreviewUrl(env.QA_BASE_URL);
  const share=assertQaShareUrl(env.QA_SHARE_URL,origin);
  const engine=env.CODEZERO_BROWSER_ENGINE||'chromium';
  if(!CROSS_BROWSER_ENGINES.includes(engine))throw Error('QA_BROWSER_ENGINE_INVALID');
  const bypass=env.VERCEL_AUTOMATION_BYPASS_SECRET||'';
  if(!share&&!bypass)throw Error('QA_PROTECTED_ACCESS_REQUIRED');
  if(env.VERCEL_ENV==='production')throw Error('QA_BROWSER_PRODUCTION_DENIED');
  return {origin,share,engine,bypass};
}
const redact=error=>String(error?.message||error)
 .replace(/_vercel_share=[^&\s]+/g,'_vercel_share=[redacted]')
 .replace(/x-vercel-protection-bypass[^\s]*/gi,'protection-header-redacted')
 .slice(0,190);

/** Pure visitor-browser tests: no test users, emails, payments or writes to Supabase. */
export async function runCrossBrowserQa(env=process.env){
  const {origin,share,engine,bypass}=validateCrossBrowserQaEnvironment(env);
  const playwright=await import('../sandbox-runtime/node_modules/playwright/index.mjs');
  const browser=await playwright[engine].launch({headless:true,args:engine==='chromium'?['--no-sandbox']:[]});
  const checks=[],pageErrors=[],externalHosts=new Set();
  const check=async(name,action)=>{
    try{await action();checks.push({name,ok:true});}
    catch(e){checks.push({name,ok:false,reason:redact(e)});}
  };
  try {
    const context=await browser.newContext({viewport:{width:390,height:844},
      ...(bypass?{extraHTTPHeaders:{'x-vercel-protection-bypass':bypass}}:{})});
    const page=await context.newPage();
    page.on('pageerror',e=>pageErrors.push(redact(e)));
    await page.route('**/*',async route=>{
      const url=route.request().url();
      if(url.startsWith(origin+'/')||url.startsWith(QA_SUPABASE+'/')||
        url.startsWith('data:')||url.startsWith('blob:'))await route.continue();
      else {
        try{externalHosts.add(new URL(url).hostname);}catch{externalHosts.add('invalid');}
        await route.abort('blockedbyclient');
      }
    });
    await check('protected QA preview access',async()=>{
      const response=await page.goto(share||origin+'/',{waitUntil:'domcontentloaded',timeout:25000});
      assert.equal(response?.status(),200);
      assert.equal(new URL(page.url()).origin,origin);
      assert.equal(new URL(page.url()).pathname,'/');
    });
    for(const path of CROSS_BROWSER_PUBLIC_ROUTES){
      await check('public '+path,async()=>{
        const response=await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:20000});
        assert.equal(response?.status(),200,path);
        assert.equal(new URL(page.url()).origin,origin);
        const title=await page.locator('h1').first().textContent({timeout:6000});
        assert.ok(title?.trim(),'missing h1');
        const sizes=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));
        assert.ok(sizes.document<=sizes.viewport+2,'horizontal overflow on '+path);
      });
    }
    await check('registration CTA',async()=>{
      await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:20000});
      await page.locator('a[href*="modo=registro"]').first().click({timeout:9000});
      await page.waitForURL(/\/login\?modo=registro/,{timeout:10000});
    });
    await check('enterprise demo keyboard accessibility',async()=>{
      await page.goto(origin+'/companies',{waitUntil:'domcontentloaded',timeout:20000});
      for(const label of ['Organigrama','Antes y después','Competencias']){
        const button=page.getByRole('button',{name:label,exact:true});
        await button.focus();await page.keyboard.press('Enter');
        assert.equal(await button.getAttribute('aria-pressed'),'true',label);
      }
    });
    for(const path of CROSS_BROWSER_GUEST_ROUTES){
      await check('guest protected '+path,async()=>{
        await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:20000});
        const final=new URL(page.url());
        assert.equal(final.origin,origin);
        assert.equal(final.pathname,'/login');
      });
    }
    await check('no uncaught browser JS exceptions',async()=>assert.deepEqual(pageErrors,[]));
    await check('no unauthorized third-party browser requests',async()=>{
      assert.deepEqual([...externalHosts],[]);
    });
    await context.close();
    const report={engine,source:'real protected QA preview',
      backendGate:'not_evaluated_by_public_cross_browser_checks',
      passed:checks.filter(c=>c.ok).length,failed:checks.filter(c=>!c.ok).length,checks};
    console.log('ENTERPRISE_CROSS_BROWSER_QA '+JSON.stringify(report));
    return report;
  }finally{await browser.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{const result=await runCrossBrowserQa();if(result.failed)process.exitCode=1;}
  catch(e){console.error('ENTERPRISE_CROSS_BROWSER_BLOCKED '+redact(e));process.exitCode=1;}
}
