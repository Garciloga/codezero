import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import {assertQaPreviewUrl} from './enterprise-qa-http-e2e.mjs';

const QA_API = 'https://lfbviwinvgcydgcpfezp.supabase.co';
const ENGINES = new Set(['chromium','firefox','webkit']);
const PUBLIC_PATHS = ['/','/login','/pricing','/terms','/privacy','/companies','/programas','/contact'];
const PRIVATE_PATHS = ['/dashboard','/profile','/teams'];

/** Accept temporary Vercel links only for this exact isolated QA preview. */
export function assertQaShareUrl(value, origin) {
  if (!value) return null;
  let url;
  try {url = new URL(value);} catch {throw Error('QA_SHARE_URL_INVALID');}
  const entries=[...url.searchParams.entries()];
  if (url.origin!==origin || url.pathname!=='/' || url.hash || url.username ||
    url.password || entries.length!==1 || entries[0][0]!=='_vercel_share' ||
    !/^[A-Za-z0-9_-]{20,150}$/.test(entries[0][1])) {
    throw Error('QA_SHARE_URL_INVALID');
  }
  return url.toString();
}

/**
 * Real browser QA smoke, without simulated application pages or production calls.
 * Protected access requires a short-lived QA share URL or approved automation header.
 * The share URL is never printed or committed. No seeded app user is required.
 */
export async function runQaBrowserSmoke(env = process.env) {
  const origin=assertQaPreviewUrl(env.QA_BASE_URL);
  const engine=env.CODEZERO_BROWSER_ENGINE || 'chromium';
  if (!ENGINES.has(engine)) throw Error('QA_BROWSER_ENGINE_INVALID');
  const share=assertQaShareUrl(env.QA_SHARE_URL,origin);
  const bypass=env.VERCEL_AUTOMATION_BYPASS_SECRET || '';
  if (!share && !bypass) throw Error('QA_PROTECTED_ACCESS_REQUIRED');
  const playwright=await import('../sandbox-runtime/node_modules/playwright/index.mjs');
  const browser=await playwright[engine].launch({headless:true,
    args:engine==='chromium'?['--no-sandbox']:[]});
  const checks=[],jsErrors=[],blockedHosts=new Set();
  const mark=async(name,fn)=>{
    try {await fn();checks.push({name,ok:true});}
    catch(e){checks.push({name,ok:false,reason:String(e?.message||e).slice(0,200)});}
  };
  try {
    const context=await browser.newContext({
      viewport:{width:1280,height:800},
      ...(bypass?{extraHTTPHeaders:{'x-vercel-protection-bypass':bypass}}:{}),
    });
    const page=await context.newPage();
    page.on('pageerror',error=>jsErrors.push(error.message.slice(0,160)));
    await page.route('**/*',async route=>{
      const url=route.request().url();
      if(url.startsWith(origin+'/') || url.startsWith(QA_API+'/') ||
         url.startsWith('data:') || url.startsWith('blob:')) {
        await route.continue();
      } else {
        try{blockedHosts.add(new URL(url).host);}catch{blockedHosts.add('invalid');}
        await route.abort('blockedbyclient');
      }
    });
    await mark('protected QA preview browser authentication',async()=>{
      const response=await page.goto(share||origin+'/',{
        waitUntil:'domcontentloaded',timeout:30000});
      assert.equal(response?.status(),200);
      assert.equal(new URL(page.url()).origin,origin);
      assert.equal(new URL(page.url()).pathname,'/');
      await page.locator('h1').first().waitFor({state:'visible',timeout:10000});
    });
    for (const path of PUBLIC_PATHS) {
      await mark('public route '+path,async()=>{
        const response=await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:25000});
        assert.equal(response?.status(),200,path+' HTTP');
        assert.equal(new URL(page.url()).origin,origin);
        const heading=await page.locator('h1').first().textContent({timeout:10000});
        assert.ok(heading?.trim(),'visible h1 absent: '+path);
      });
    }
    await mark('registration CTA -> registration form',async()=>{
      await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:25000});
      const action=page.locator('a[href*="modo=registro"]').first();
      await action.waitFor({state:'visible',timeout:10000});
      await action.click();
      await page.waitForURL(/\/login\?modo=registro/,{timeout:15000});
    });
    await mark('390px mobile viewport no horizontal overflow',async()=>{
      await page.setViewportSize({width:390,height:844});
      const response=await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:25000});
      assert.equal(response?.status(),200);
      await page.locator('h1').first().waitFor({state:'visible',timeout:10000});
      const dims=await page.evaluate(()=>({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth}));
      assert.ok(dims.documentWidth<=dims.viewport+2,JSON.stringify(dims));
      await page.setViewportSize({width:1280,height:800});
    });
    for (const path of PRIVATE_PATHS) {
      await mark('guest redirect '+path,async()=>{
        const response=await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:25000});
        assert.equal(response?.status(),200,'login response');
        const final=new URL(page.url());
        assert.equal(final.origin,origin);
        assert.equal(final.pathname,'/login');
      });
    }
    await mark('QA database readiness',async()=>{
      const response=await context.request.get(origin+'/api/health',{timeout:15000});
      assert.equal(response.status(),200,'HTTP status');
      const data=await response.json();
      assert.equal(data.ok,true);
      assert.equal(data.database,true);
    });
    await mark('no uncaught browser JS exceptions',async()=>assert.deepEqual(jsErrors,[]));
    console.log('ENTERPRISE_QA_BROWSER_RESULTS '+JSON.stringify({
      engine,checks,passed:checks.filter(c=>c.ok).length,
      failed:checks.filter(c=>!c.ok).length,blockedExternalHosts:[...blockedHosts].sort(),
      jsErrors:jsErrors.length,
    }));
    await context.close();
    return checks;
  }finally{await browser.close();}
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const checks=await runQaBrowserSmoke();
    if (checks.some(c=>!c.ok)) process.exitCode=1;
  }catch(e){console.error('QA_BROWSER_BLOCKED: '+e.message);process.exitCode=1;}
}
