import {chromium,webkit,expect} from '@playwright/test';
import fs from 'node:fs/promises';
const origin=process.argv[2];
if(!origin||!/^http:\/\/(192\.168\.[0-9.]+|10\.[0-9.]+|172\.(1[6-9]|2[0-9]|3[01])\.[0-9.]+):3261$/.test(origin))throw Error('Pass the private LAN QA origin');
const results=[];
for(const [engine,type]of [['chromium',chromium],['webkit',webkit]]){
 const browser=await type.launch();
 for(const role of ['learner','manager','skills','bi']){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/qa/'+role,{waitUntil:'domcontentloaded',timeout:60000});
  if(process.env.CODEZERO_UI_CSS_PROBE==='1')await page.addStyleTag({content:await fs.readFile('app/design-system-20261022.css','utf8')});
  const h1=await page.locator('main h1').first().textContent();expect(h1).not.toContain('404');
  await page.locator('.garciloga-mobile-tabs').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await expect(page.locator('.vivo-mobile-navigation')).toHaveAttribute('data-navigation-ready','true');
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollHeight)).toBeGreaterThan(1000);
  await page.evaluate(()=>window.scrollTo(0,Math.min(500,document.documentElement.scrollHeight-innerHeight)));
  console.log(JSON.stringify({engine,role,scroll:await page.evaluate(()=>({y:scrollY,height:document.documentElement.scrollHeight,inner:innerHeight}))}));
  await expect(page.locator('.vivo-shell')).toHaveAttribute('data-mobile-compact','true');
  const header=await page.locator('.vivo-sidebar').evaluate(el=>({position:getComputedStyle(el).position,top:el.getBoundingClientRect().top,height:el.getBoundingClientRect().height}));
  expect(header.position).toBe('sticky');expect(header.top).toBeLessThanOrEqual(1);
  await page.evaluate(()=>{document.documentElement.style.fontSize='200%';window.scrollTo(0,0);});
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);if(overflow)console.log(JSON.stringify(await page.evaluate(()=>Array.from(document.querySelectorAll("body *")).filter(el=>el.getBoundingClientRect().right>innerWidth+1).slice(0,16).map(el=>({tag:el.tagName,css:el.className,width:el.getBoundingClientRect().width,right:el.getBoundingClientRect().right})))));
  await page.screenshot({path:'reports/ui-polish-v2/roles/'+engine+'-'+role+'-text200-390.jpg',type:'jpeg',quality:75});
  expect(overflow).toBe(false);expect(errors).toEqual([]);results.push({engine,role,h1,header,cssTextScale:'200% (does not certify OS text settings)',overflow,errors});
  await page.close();
 }
 await browser.close();
}
const denial=await fetch(origin+'/api/auth/login',{method:'POST',body:'synthetic'});expect(denial.status).toBe(405);
await fs.writeFile('reports/ui-polish-v2/roles/device-smoke.json',JSON.stringify({results,mutationProxyStatus:denial.status},null,2));
console.log(JSON.stringify({screens:results.length,issues:results.filter(r=>r.errors.length||r.overflow),mutationProxyStatus:denial.status}));
