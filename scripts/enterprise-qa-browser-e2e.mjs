import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import {assertQaPreviewUrl} from './enterprise-qa-http-e2e.mjs';

const QA_API = 'https://lfbviwinvgcydgcpfezp.supabase.co';
const ENGINES = new Set(['chromium','firefox','webkit']);

/**
 * Browser-level smoke: navigation, responsive layout, error detection, and
 * fail-closed network policy. Never uses production data, Stripe, or mail.
 * Requires independently approved access to the protected QA preview.
 */
export async function runQaBrowserSmoke(env = process.env) {
  const origin=assertQaPreviewUrl(env.QA_BASE_URL);
  const engine=env.CODEZERO_BROWSER_ENGINE || 'chromium';
  if (!ENGINES.has(engine)) throw Error('QA_BROWSER_ENGINE_INVALID');
  const playwright=await import('../sandbox-runtime/node_modules/playwright/index.mjs');
  const browser=await playwright[engine].launch({headless:true,args:engine==='chromium'?['--no-sandbox']:[]});
  const failures=[];
  try {
    const context=await browser.newContext({
      viewport:{width:1280,height:800},
      ...(env.VERCEL_AUTOMATION_BYPASS_SECRET ? {extraHTTPHeaders:{
        'x-vercel-protection-bypass':env.VERCEL_AUTOMATION_BYPASS_SECRET,
      }}:{})
    });
    const page=await context.newPage();
    const blocked=[];
    await page.route('**/*',async route=>{
      const url=route.request().url();
      const allowed=url.startsWith(origin+'/')||url.startsWith(QA_API+'/')||url.startsWith('data:');
      if(!allowed){blocked.push(route.request().method()+' '+url.split('?')[0]);await route.abort();return;}
      await route.continue();
    });
    page.on('pageerror',err=>failures.push('JS '+err.message));
    const check=async(path)=>{
      const response=await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:25000});
      assert.equal(response?.status(),200,path+' HTTP');
      assert.equal(page.url().startsWith(origin),true,'QA preview SSO bypass missing or foreign navigation');
      await page.locator('h1').first().waitFor({state:'visible',timeout:15000});
    };
    await check('/');
    await check('/login');
    await check('/pricing');
    await page.setViewportSize({width:390,height:844});
    await check('/');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'horizontal overflow at 390px');
    assert.deepEqual(blocked,[],'requests to foreign origin');
    assert.deepEqual(failures,[],'page JS exceptions');
    console.log('PASS QA browser '+engine+': landing, login, pricing, mobile 390px, JS and network isolation');
    await context.close();
  }finally{await browser.close();}
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try{await runQaBrowserSmoke();}
  catch(e){console.error('FAIL QA_BROWSER: '+e.message);process.exitCode=1;}
}
