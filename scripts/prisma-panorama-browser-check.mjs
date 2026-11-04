import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdirSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import {chromium,firefox,webkit} from '../sandbox-runtime/node_modules/playwright/index.mjs';

// Disposable local target only. No credentials, real accounts or external requests.
const origin='http://localhost:3256',dbOrigin='http://127.0.0.1:5456';
const engine=process.env.CODEZERO_BROWSER_ENGINE??'chromium';
assert.ok(['chromium','firefox','webkit'].includes(engine));
const db=http.createServer((req,res)=>{
 res.setHeader('Content-Type','application/json');
 if(req.url.startsWith('/auth/')){res.writeHead(401);return res.end('{"message":"Anonymous fixture"}');}
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end('{}');}
 res.setHeader('Content-Range','0-0/0');res.end('[]');
});
await new Promise((resolve,reject)=>{db.once('error',reject);db.listen(5456,'127.0.0.1',resolve);});
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>['PATH','HOME','CI','TMP','TEMP','SYSTEMROOT'].includes(key)));
Object.assign(env,{NEXT_PUBLIC_SUPABASE_URL:dbOrigin,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'validation-placeholder',SUPABASE_SECRET_KEY:'validation-placeholder',NEXT_PUBLIC_APP_URL:origin,NEXT_TELEMETRY_DISABLED:'1'});
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3256'],{env,stdio:['ignore','pipe','pipe']});
let logs='';app.stdout.on('data',b=>logs=(logs+b).slice(-5000));app.stderr.on('data',b=>logs=(logs+b).slice(-5000));
let browser;const errors=[];
try{
 let ready=false;for(let i=0;i<120;i++){try{const r=await fetch(origin);if(r.ok){ready=true;break;}}catch{}await pause(500);}
 assert.ok(ready,'Next local target did not start: '+logs);
 browser=await ({chromium,firefox,webkit})[engine].launch({headless:true});
 mkdirSync('reports/prisma-panorama',{recursive:true});
 for(const width of [360,390,1365])for(const scheme of ['light','dark']){
  const ctx=await browser.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce'});
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
  const writes=[];page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method()+' '+new URL(r.url()).pathname);});
  await page.route('**/*',route=>{const u=new URL(route.request().url());return [origin,dbOrigin].includes(u.origin)?route.continue():route.abort();});
  await page.goto(origin,{waitUntil:'networkidle'});
  const section=page.locator('#arbol-interactivo');await section.waitFor({state:'visible'});
  assert.equal(await section.locator('.ppt-node').count(),24);
  if(width<=390){
   const results=section.locator('.ppt-results');
   const initial=await results.innerText();
   assert.ok(initial.includes('Toma una decisión'),'zero decisions must show an initial prompt');
   const boxes=await results.locator('.ppt-metrics>div').evaluateAll(cards=>cards.map(card=>{
    const rect=card.getBoundingClientRect(),label=card.querySelector('span').getBoundingClientRect();
    const value=card.querySelector('strong').getBoundingClientRect();
    const delta=card.querySelector('small').getBoundingClientRect();
    return {left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,height:rect.height,
      labelLeft:label.left,labelRight:label.right,labelWidth:label.width,
      valueLeft:value.left,valueRight:value.right,deltaRight:delta.right};
   }));
   assert.equal(boxes.length,3);
   for(const box of boxes){
    assert.ok(box.height>=65&&box.height<=125,'metric card must be compact: '+JSON.stringify(box));
    assert.ok(box.labelWidth>=70,'label has enough space: '+JSON.stringify(box));
    assert.ok(box.labelRight<=box.valueLeft+1,'label and value must not overlap');
    assert.ok(box.valueRight<=box.right+1,'metric value must stay inside card');
    assert.ok(box.deltaRight<=box.valueLeft+1,'metric delta must stay under label');
   }
   for(let i=0;i<2;i++)assert.ok(boxes[i].bottom<=boxes[i+1].top+1,'metrics must stack, not squeeze across narrow columns');
   await results.screenshot({path:`reports/prisma-panorama/panel-${engine}-${width}-${scheme}.png`});
  }
  // Wait for hydration through a meaningful state change, never accept SSR alone.
  await section.getByRole('button',{name:'Ver ruta: investigar',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.ppt-metrics strong')?.textContent==='85');
  assert.equal(await section.locator('.ppt-link.active').count(),10);
  await section.getByRole('button',{name:'Ver ruta: prometer',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.ppt-metrics strong')?.textContent==='36');
  assert.equal(await section.locator('.ppt-effect.observed').count(),3);
  await section.getByRole('button',{name:'Ver ruta: recuperar',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.ppt-metrics strong')?.textContent==='85');
  await section.getByRole('button',{name:'Probar mis decisiones',exact:true}).click();
  for(const label of ['Investigar antes de comprometer','Definir el problema con evidencia','Definir criterios de éxito con el equipo','Aplicar criterio y practicar','Resolver un caso con la evidencia disponible','Registrar evidencia y justificación','Medir resultados y evidencias','Validar competencias mediante las evidencias','Ver el avance pedagógico simulado','Continuar el desarrollo'])await section.getByRole('button',{name:label,exact:true}).click();
  assert.ok((await section.locator('.ppt-player').innerText()).includes('Recorrido terminado'));
  assert.equal(await section.locator('.ppt-skill').count(),4);
  assert.equal(await section.locator('.ppt-impact-signals>div').count(),2);
  await section.locator('.ppt-node').first().focus();await page.keyboard.press('Enter');
  assert.ok(await section.locator('.ppt-inspection').isVisible());
  await section.getByRole('button',{name:'Ajustar mapa',exact:true}).click();
  const dimensions=await page.evaluate(()=>({body:document.documentElement.scrollWidth,viewport:innerWidth}));
  assert.ok(dimensions.body<=dimensions.viewport+1,JSON.stringify({width,scheme,...dimensions}));
  await section.scrollIntoViewIfNeeded();
  await page.screenshot({path:`reports/prisma-panorama/${engine}-${width}-${scheme}.png`,fullPage:false});
  console.log(JSON.stringify({result:'PASS',engine,width,scheme,checks:['hydration','three-engine-paths','deferred-effect','manual-complete-path','keyboard','zoom','no-page-overflow']}));
  assert.deepEqual(writes,[],'Public demo must not submit data');
  await ctx.close();
 }
 assert.deepEqual(errors,[],'Browser JavaScript errors');
}finally{
 await browser?.close();
 const closed=new Promise(resolve=>app.once('exit',resolve));app.kill('SIGTERM');await Promise.race([closed,pause(3000)]);
 await new Promise(resolve=>db.close(resolve));
}
