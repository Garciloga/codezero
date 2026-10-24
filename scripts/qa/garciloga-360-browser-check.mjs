import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {RELEASE_FIXTURE_LOGIN,RELEASE_PERSONAS} from '../release-supabase-fixture.mjs';
// Local synthetic Auth/PostgREST only. Never accepts a remote base URL.
const base='http://127.0.0.1:3295';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const results=[];
try{
 for(const width of [320,360,390,412,1280]){
  const context=await browser.newContext({viewport:{width,height:900},locale:'es-MX'});
  const page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  let writes=0;page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/support/'))writes++;});
  await page.goto(base+'/login');
  const button=page.getByRole('button',{name:'Soporte',exact:true});
  await button.waitFor({state:'visible'});
  await button.click();
  const panel=page.getByRole('dialog',{name:'Soporte',exact:true});
  await panel.waitFor({state:'visible'});
  if(width===390){fs.mkdirSync('reports/release',{recursive:true});await page.screenshot({path:'reports/release/support-390.png'});}
  assert.equal(await panel.locator('a[href="https://wa.me/525533881002"]').count(),1);
  assert.equal(await panel.locator('a[href="mailto:codesceroofficial@gmail.com"]').count(),1);
  assert.equal(await panel.locator('a[href="/login?next=%2Fhelp%2Ftickets"]').count(),1);
  await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
  assert.equal(await button.evaluate(e=>e===document.activeElement),true);
  await page.locator('input[name="email"]').focus();await button.waitFor({state:'hidden'});
  await page.locator('h1').click();await button.waitFor({state:'visible'});
  await page.goto(base+'/contact');await button.waitFor({state:'visible'});
  assert.equal(await page.locator('main a[href="https://wa.me/525533881002"]').count(),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  // Complete support -> login -> fixed internal destination, using synthetic credentials.
  await page.goto(base+'/login?next=%2Fhelp%2Ftickets');
  await page.locator('input[name="email"]').fill(RELEASE_PERSONAS.learner.email);
  await page.locator('input[name="password"]').fill(RELEASE_FIXTURE_LOGIN);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL('**/help/tickets');
  await button.waitFor({state:'visible'});
  const bottom=await button.boundingBox();const dock=await page.locator('.garciloga-mobile-tabs').boundingBox();
  if(dock&&dock.height)assert.ok(bottom.y+bottom.height<=dock.y-8,'support clears mobile dock');
  await button.click();await panel.waitFor({state:'visible'});
  assert.equal(await panel.locator('a[href="/help/tickets"]').count(),2);
  await page.getByRole('button',{name:'Cerrar soporte'}).click();
  // A separate modal takes priority over the launcher.
  await page.evaluate(()=>{const d=document.createElement('dialog');d.id='qa-modal';d.textContent='QA';document.body.append(d);d.showModal();});
  await button.waitFor({state:'hidden'});
  await page.evaluate(()=>document.querySelector('#qa-modal').remove());await button.waitFor({state:'visible'});
  await page.goto(base+'/competencies');
  const universe=page.locator('.gx-universe');await universe.waitFor();
  await expect(universe.locator('.gx-universe-nodes button')).toHaveCount(10);
  await universe.getByRole('button',{name:'Vista 3D',exact:true}).click();
  await universe.locator('.gx-universe-nodes button').first().click();
  await expect(universe.locator('#skills-universe-detail')).toContainText('Nivel actual');
  if(width===390)await page.screenshot({path:'reports/release/skills-3d-390.png'});
  await universe.getByRole('button',{name:'Vista 2D',exact:true}).click();
  await universe.getByLabel('Buscar competencia',{exact:true}).fill('no-such-skill');
  await expect(universe.locator('.gx-universe-nodes button')).toHaveCount(0);
  await universe.getByLabel('Buscar competencia',{exact:true}).fill('');
  await expect(universe.locator('.gx-universe-nodes button')).toHaveCount(10);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  if(width===1280){
   await universe.locator('h2').click();await button.waitFor({state:'visible'});
   await page.evaluate(()=>{const scene=document.createElement('section');scene.id='qa-fullscreen';const start=document.createElement('button');start.id='qa-fullscreen-start';start.textContent='Fullscreen';start.onclick=()=>scene.requestFullscreen();scene.append(start);document.body.append(scene);});
   await page.locator('#qa-fullscreen-start').click();
   await page.waitForFunction(()=>Boolean(document.fullscreenElement));
   await page.locator('#qa-fullscreen .gx-support-trigger').waitFor({state:'visible'});
   await button.click();await panel.waitFor({state:'visible'});await page.keyboard.press('Escape');
   await page.evaluate(()=>document.exitFullscreen());await button.waitFor({state:'visible'});
  }
  assert.equal(writes,0,'opening support and selecting skills must not create tickets');
  assert.deepEqual(errors,[]);
  results.push({width,status:'PASS',scope:'synthetic Chromium, support links/focus/forms/modal/dock/login and skills search/2D/3D; no ticket writes'});
  await context.close();
 }
}finally{await browser.close();fs.mkdirSync('reports/release',{recursive:true});fs.writeFileSync('reports/release/garciloga-360-browser.json',JSON.stringify(results,null,2)+'\n');}
console.log(JSON.stringify(results,null,2));
