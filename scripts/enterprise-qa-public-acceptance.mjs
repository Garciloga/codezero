import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { assertQaPreviewUrl } from './enterprise-qa-http-e2e.mjs';
import { assertQaShareUrl } from './enterprise-qa-browser-e2e.mjs';

const PUBLIC = ['/','/login','/pricing','/terms','/privacy','/companies','/programas','/contact'];
const MOBILE = ['/','/login','/pricing','/companies'];
const WIDTHS = [320,360,390,412];

/** Execute only against the exact protected QA preview: no production URLs or actual outreach. */
export async function runPublicAcceptance(env=process.env) {
  const origin=assertQaPreviewUrl(env.QA_BASE_URL);
  const share=assertQaShareUrl(env.QA_SHARE_URL,origin);
  const bypass=env.VERCEL_AUTOMATION_BYPASS_SECRET || '';
  if(!share&&!bypass)throw Error('QA_PROTECTED_ACCESS_REQUIRED');
  const engine=env.CODEZERO_BROWSER_ENGINE || 'chromium';
  if(!['chromium','firefox','webkit'].includes(engine))throw Error('QA_BROWSER_ENGINE_INVALID');
  const playwright=await import('../sandbox-runtime/node_modules/playwright/index.mjs');
  const axeSource=readFileSync(new URL('../sandbox-runtime/node_modules/axe-core/axe.min.js',import.meta.url),'utf8');
  const suite=env.QA_PUBLIC_SUITE || 'all';
  if(!['all','metadata','demo','mobile'].includes(suite))throw Error('QA_PUBLIC_SUITE_INVALID');
  const browser=await playwright[engine].launch({headless:true,args:engine==='chromium'?['--no-sandbox']:[]});
  const cases=[],jsErrors=[],blocked=[];
  const run=async(name,fn)=>{
    try{const detail=await fn();cases.push({name,pass:true,...(detail||{})});}
    catch(e){cases.push({name,pass:false,error:String(e.message||e).slice(0,240)});}
  };
  try{
    const context=await browser.newContext({viewport:{width:1280,height:800},
      ...(bypass?{extraHTTPHeaders:{'x-vercel-protection-bypass':bypass}}:{})});
    const page=await context.newPage();
    // Install audit instrumentation before navigation to avoid races with injected preview toolbar scripts.
    await context.addInitScript({content:axeSource});
    page.on('pageerror',e=>jsErrors.push(e.message.slice(0,200)));
    await page.route('**/*',async route=>{
      const url=route.request().url();
      if(url.startsWith(origin+'/') || url.startsWith('https://lfbviwinvgcydgcpfezp.supabase.co/') ||
        url.startsWith('data:') || url.startsWith('blob:'))await route.continue();
      else {try{blocked.push(new URL(url).host);}catch{blocked.push('invalid');}await route.abort();}
    });
    await run('PUB-01 access protected QA preview',async()=>{
      const res=await page.goto(share||origin+'/',{waitUntil:'domcontentloaded',timeout:30000});
      assert.equal(res?.status(),200);
      assert.equal(new URL(page.url()).origin,origin);
      assert.equal(new URL(page.url()).pathname,'/');
    });
    if(suite==='all'||suite==='metadata')for(const path of PUBLIC)await run('PUB-01 metadata '+path,async()=>{
      const res=await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:23000});
      assert.equal(res?.status(),200);
      assert.equal(new URL(page.url()).origin,origin);
      const md=await page.evaluate(()=>({
        title:document.title,desc:document.querySelector('meta[name="description"]')?.content,
        canonical:document.querySelector('link[rel="canonical"]')?.href,
        og:document.querySelector('meta[property="og:title"]')?.content,
        twitter:document.querySelector('meta[name="twitter:card"]')?.content,
        h1:document.querySelector('h1')?.textContent,
      }));
      assert.ok(md.title?.includes('Garciloga'));
      assert.ok(md.desc?.trim());assert.equal(md.canonical,origin+path);
      assert.ok(md.og?.trim());assert.equal(md.twitter,'summary_large_image');
      assert.ok(md.h1?.trim());
    });
    if(suite==='all'||suite==='demo')await run('PUB-02 demo interactive tabs',async()=>{
      await page.goto(origin+'/companies',{waitUntil:'domcontentloaded',timeout:23000});
      const tab=label=>page.getByRole('button',{name:label,exact:true});
      for(const label of ['Competencias','Organigrama','Antes y después']){
        await tab(label).click();
        assert.equal(await tab(label).getAttribute('aria-pressed'),'true',label+' selected');
        const text=await page.locator('body').innerText();
        if(label==='Competencias')assert.ok(text.includes('Cuenta Faro'));
        if(label==='Organigrama')assert.ok(text.includes('Ana · Dirección'));
        if(label==='Antes y después')assert.ok(text.includes('Datos y métricas: antes 1/4, después 3/4'));
      }
    });
    if(suite==='all'||suite==='demo')await run('PUB-02 keyboard interactive controls',async()=>{
      await page.goto(origin+'/companies',{waitUntil:'domcontentloaded',timeout:23000});
      for(const label of ['Organigrama','Antes y después','Competencias']){
        const button=page.getByRole('button',{name:label,exact:true});
        await button.focus();
        await page.keyboard.press('Enter');
        assert.equal(await button.getAttribute('aria-pressed'),'true',label+' keyboard activated');
      }
    });
    if(suite==='all'||suite==='demo')await run('PUB-02 guided commercial contact handoff (no email sent)',async()=>{
      await page.goto(origin+'/companies',{waitUntil:'domcontentloaded'});
      const form=page.locator('form[action="/contact"]');
      await form.locator('input[name="name"]').fill('Persona QA');
      await form.locator('input[name="company"]').fill('Empresa QA Ficticia');
      await form.locator('input[name="size"]').fill('6');
      await form.locator('input[name="positions"]').fill('Customer Success');
      await form.getByRole('button',{name:'Preparar consulta'}).click();
      await page.waitForURL(/\/contact(?:\?|$)/,{timeout:14000});
      const url=new URL(page.url());
      assert.equal(url.pathname,'/contact');
      assert.equal(url.searchParams.get('company'),'Empresa QA Ficticia');
    });
    if(suite==='all'||suite==='mobile')for(const width of WIDTHS)for(const path of MOBILE)await run('PUB-03 mobile '+width+' '+path,async()=>{
      await page.setViewportSize({width,height:844});
      const res=await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:23000});
      assert.equal(res?.status(),200);
      const dim=await page.evaluate(()=>({w:innerWidth,doc:document.documentElement.scrollWidth}));
      assert.ok(dim.doc<=dim.w+2,JSON.stringify(dim));
    });
    if(suite==='all'||suite==='mobile')await page.setViewportSize({width:390,height:844});
    if(suite==='all'||suite==='mobile')for(const path of MOBILE)await run('PUB-03 axe WCAG 2.1 AA '+path,async()=>{
      await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:23000});
      const loaded=await page.evaluate(()=>typeof window.axe?.run==='function');
      assert.ok(loaded,'axe-core instrumentation was not initialized');
      const failures=await page.evaluate(async()=>{
        const result=await window.axe.run(document,{
          runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
        return result.violations.map(v=>({rule:v.id,impact:v.impact,count:v.nodes.length}));
      });
      assert.deepEqual(failures,[]);
    });
    await run('PUB-03 no uncaught browser JS exceptions',async()=>assert.deepEqual(jsErrors,[]));
    await run('PUB-03 no unexpected third-party hosts',async()=>assert.deepEqual([...new Set(blocked)],[]));
    let dbStatus=null;
    try{const response=await context.request.get(origin+'/api/health',{timeout:15000});
      dbStatus=response.status();}catch{dbStatus=0;}
    const pub01=cases.some(x=>x.name.startsWith('PUB-01 metadata')) && cases.filter(x=>x.name.startsWith('PUB-01')).every(x=>x.pass);
    const pub02=cases.some(x=>x.name.startsWith('PUB-02')) && cases.filter(x=>x.name.startsWith('PUB-02')).every(x=>x.pass);
    const pub03=cases.some(x=>x.name.startsWith('PUB-03 mobile')) && cases.filter(x=>x.name.startsWith('PUB-03')).every(x=>x.pass);
    const report={engine,suite,source:'real protected QA preview',publicFunctional:{PUB_01:pub01,PUB_02:pub02,PUB_03:pub03},
      globalReadiness:{http:dbStatus,pass:dbStatus===200},
      certification:dbStatus===200&&pub01&&pub02&&pub03?'eligible_for_review':'blocked_on_QA_database_readiness',
      passed:cases.filter(x=>x.pass).length,failed:cases.filter(x=>!x.pass).length,cases};
    console.log('ENTERPRISE_PUBLIC_E2E_RESULT '+JSON.stringify({
      engine,suite,passed:report.passed,failed:report.failed,
      globalReadiness:report.globalReadiness,
      publicFunctional:report.publicFunctional,
      failures:report.cases.filter(c=>!c.pass),
    }));
    await context.close();return report;
  }catch(error){
    const safeError=String(error?.message||error).replace(/_vercel_share=[^&\s]+/g,'_vercel_share=[redacted]');
    console.error('ENTERPRISE_PUBLIC_E2E_INTERRUPTED '+JSON.stringify({
      suite,passed:cases.filter(x=>x.pass).length,
      failed:cases.filter(x=>!x.pass).length,lastCase:cases.at(-1)?.name,
      reason:safeError.slice(0,220),
    }));
    throw error;
  }finally{await browser.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{const report=await runPublicAcceptance();if(report.failed||!report.globalReadiness.pass)process.exitCode=1;}
  catch(e){console.error('ENTERPRISE_PUBLIC_E2E_BLOCKED '+String(e.message||e).replace(/_vercel_share=[^&\s]+/g,'_vercel_share=[redacted]'));process.exitCode=1;}
}
