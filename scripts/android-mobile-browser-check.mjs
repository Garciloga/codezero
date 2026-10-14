// Visual / interaction regression against the real Next public homepage.
// All traffic stays in CI and the local synthetic Supabase stub.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {chromium} from '../sandbox-runtime/node_modules/playwright/index.mjs';

const port = 3278;
const dbPort = 5478;
const base = 'http://127.0.0.1:' + port;
const database = createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  if (req.url?.startsWith('/auth/v1/')) {
    res.writeHead(401); return res.end(JSON.stringify({message:'QA fixture: no session'}));
  }
  if (req.url?.startsWith('/rest/v1/')) {
    res.setHeader('content-range', '*/0');
    res.writeHead(200); return res.end(req.method === 'HEAD' ? undefined : '[]');
  }
  res.writeHead(404); res.end('{}');
});
await new Promise(resolve => database.listen(dbPort, '127.0.0.1', resolve));
const env = {
  ...process.env,
  NEXT_TELEMETRY_DISABLED:'1',
  NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:' + dbPort,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fixture-anon',
  SUPABASE_SECRET_KEY:'fixture-secret',
  NEXT_PUBLIC_APP_URL:base,
  CODEZERO_ENVIRONMENT:'sandbox',
  CODEZERO_WORKSPACE_SANDBOX:'1',
  CODEZERO_SANDBOX_PROJECT_REF:'local',
};
const logs = [];
const server = spawn(process.execPath,
  ['node_modules/next/dist/bin/next','dev','-H','127.0.0.1','-p',String(port)],
  {env,stdio:['ignore','pipe','pipe']});
server.stdout.on('data', data => logs.push(String(data)));
server.stderr.on('data', data => logs.push(String(data)));
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 180; attempt++) {
    if (server.exitCode !== null) throw Error('Next exited: ' + server.exitCode);
    try { ready = (await fetch(base + '/', {signal:AbortSignal.timeout(2500)})).ok; } catch {}
    if (ready) break;
    await wait(350);
  }
  assert.ok(ready, 'Next public homepage did not become ready');
  browser = await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const screenshots = 'mobile-qa-screenshots';
  await mkdir(screenshots,{recursive:true});
  for (const width of [320,360,390,412,600]) {
    const page = await browser.newPage({viewport:{width,height:840},deviceScaleFactor:1,isMobile:true,hasTouch:true});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const response = await page.goto(base + '/', {waitUntil:'networkidle'});
    assert.equal(response.status(),200,'homepage HTTP at '+width);
    await page.locator('.public-header').waitFor();
    await page.locator('.public-hero h1').waitFor();
    const layout = await page.evaluate(() => {
      const rect = selector => {
        const bounds = document.querySelector(selector).getBoundingClientRect();
        return {left:bounds.left,right:bounds.right,top:bounds.top,bottom:bounds.bottom,height:bounds.height};
      };
      return {
        scrollWidth:document.documentElement.scrollWidth,
        viewport:innerWidth,
        fontSize:parseFloat(getComputedStyle(document.querySelector('.public-hero h1')).fontSize),
        language:rect('.public-header .language-selector'),
        menu:rect('.public-mobile-menu'),
        hero:rect('.public-hero h1'),
        auth:rect('.public-auth'),
      };
    });
    assert.ok(layout.scrollWidth <= layout.viewport + 1, 'horizontal overflow: '+width+' '+JSON.stringify(layout));
    assert.ok(layout.fontSize <= 48, 'headline too large at '+width+': '+layout.fontSize);
    assert.ok(Math.abs(layout.language.top-layout.menu.top)<14, 'menu/language not aligned at '+width);
    assert.ok(layout.menu.right <= width + 1, 'menu clipped at '+width);
    assert.ok(layout.auth.right <= width + 1,'account buttons clipped at '+width);
    assert.ok(layout.hero.right <= width + 1,'hero clipped at '+width);
    assert.ok(layout.menu.height >= 44, 'menu tap target short at '+width);
    assert.ok(layout.language.height >= 44, 'language tap target short at '+width);
    assert.equal(await page.locator('.public-auth a').count(),2, 'guest access actions must remain');
    const menu = page.locator('.public-mobile-menu');
    await menu.locator('summary').click();
    assert.equal(await menu.evaluate(node => node.open),true);
    await menu.locator('summary').press('Escape');
    assert.equal(await menu.evaluate(node => node.open),false);
    assert.ok(errors.length === 0,'client errors: '+JSON.stringify(errors));
    if ([320,390].includes(width)) await page.screenshot({path:`${screenshots}/home-${width}.png`,fullPage:false});
    console.log('PASS: mobile viewport '+width+'px, menu, language, actions, heading, no horizontal clipping');
    await page.close();
  }
  const wide=await browser.newPage({viewport:{width:1280,height:800}});
  const wideRes=await wide.goto(base+'/',{waitUntil:'networkidle'});
  assert.equal(wideRes.status(),200);
  assert.equal(await wide.locator('.public-desktop-nav').isVisible(),true);
  console.log('PASS: desktop navigation preserved at 1280px');
  await wide.close();
} catch(error) {
  console.error('Recent Next output:', logs.slice(-12).join('').slice(-4000));
  throw error;
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise(resolve => database.close(resolve));
}
