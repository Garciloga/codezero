import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';
const out='docs/design/review/mobile-layout';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const page=await browser.newPage();
await page.goto('http://127.0.0.1:3010/about',{waitUntil:'networkidle',timeout:20000});

const guest=await page.locator('.public-auth').innerHTML();const results=[];
for(const width of [320,360,390,412,768,1440])for(const account of ['guest','authenticated']){
 await page.setViewportSize({width,height:900});
 await page.locator('.public-auth').evaluate((e,{account,guest})=>e.innerHTML=account==='guest'?guest:'<a class="btn" href="/dashboard">Ir a mi panel</a>',{account,guest});
 const m=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,header:document.querySelector('.public-header').getBoundingClientRect().height,menu:document.querySelector('.public-mobile-menu summary').getBoundingClientRect().height}));
 results.push({width,account,...m});
 if(m.overflow||(width<=768&&(m.header>210||m.menu>64)))throw Error(JSON.stringify(results.at(-1)));
 if(width===390)await page.screenshot({path:`${out}/header-${account}.png`});
}
await page.addStyleTag({content:await fs.readFile('app/(public)/launch.css','utf8')});
await page.locator('main').first().evaluate(e=>e.outerHTML='<main class="wrap public-home"><section class="public-hero"><div><p class="public-eyebrow">Workforce Development &amp; Skills Intelligence Suite</p><h1>Desarrolla habilidades para el trabajo real, desde tu primer puesto.</h1><p>Aprende con casos, practica decisiones y reúne evidencias para avanzar profesionalmente.</p><div class="public-actions"><a class="btn accent" href="/login?modo=registro">Empezar gratis</a><a class="btn secondary" href="/programas">Ver programas por puesto</a></div></div><aside class="card launch-preview"><h2>De una decisión a una evidencia</h2><p>Recorrido ilustrativo · datos ficticios</p></aside></section></main>');
for(const width of [320,360,390,412,768,1440]){
 await page.setViewportSize({width,height:900});
 const m=await page.evaluate(()=>{const r=document.querySelector('.public-hero').getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth+1,left:r.left,right:innerWidth-r.right};});
 results.push({width,fixture:'hero',...m});if(m.overflow||(width<900&&Math.abs(m.left-m.right)>2))throw Error('Hero imbalance '+JSON.stringify(m));
 if(width===390)await page.screenshot({path:out+'/home.png'});
}
await page.addStyleTag({content:await fs.readFile('app/internal/finance/finops/finops.css','utf8')});
await page.locator('body').evaluate(()=>{document.body.innerHTML='<div class="vivo-content"><main class="wrap finops-page finance-page"><nav class="nav finance-nav" aria-label="Finanzas">'+['Libro','Planeación','Gastos y renovaciones','CFDI y comprobantes','Conciliación Stripe','Alertas'].map(l=>'<a class="btn secondary" href="#">'+l+'</a>').join('')+'</nav><h1>Gastos y renovaciones</h1><section class="card"><h2>Movimientos (1)</h2><div style="overflow-x:auto"><table class="finance-ledger"><thead><tr><th>Fecha</th><th>Tipo</th><th>Concepto</th><th>Base</th><th>IVA</th></tr></thead><tbody><tr>'+[['Fecha','2026-10-23'],['Tipo','Gasto'],['Concepto','Licencias de formación · tres meses'],['Base','$1,020.00'],['IVA','$0.00'],['ISR retenido','$0.00'],['IVA retenido','$0.00']].map(([l,v])=>'<td data-label="'+l+'">'+v+'</td>').join('')+'</tr></tbody></table></div></section></main></div>';});
for(const width of [320,360,390,412,768,1440]){
 await page.setViewportSize({width,height:900});
 const m=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,nav:document.querySelector('.finance-nav').getBoundingClientRect().height,display:getComputedStyle(document.querySelector('.finance-nav')).display,direction:getComputedStyle(document.querySelector('.finance-nav')).flexDirection,wrap:getComputedStyle(document.querySelector('.finance-nav')).flexWrap,buttons:[...document.querySelectorAll('.finance-nav .btn')].map(x=>x.getBoundingClientRect().height)}));results.push({width,fixture:'finance',...m});
 if(m.overflow||m.nav>90||m.buttons.some(h=>h<43.75||h>64.25))throw Error(JSON.stringify(results.at(-1)));
 if(width===390)await page.screenshot({path:`${out}/finance.png`,fullPage:true});
}
await fs.writeFile(`${out}/results.json`,JSON.stringify({scope:'Real public header; synthetic signed-in header and finance data, no authenticated E2E.',results},null,2));
await browser.close();console.log(`${results.length} layout checks passed`);
