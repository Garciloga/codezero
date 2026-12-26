// Navigation and responsive QA for the public suite structure. Usage: BASE_URL=http://localhost:3100 node scripts/public-suite-browser-qa.mjs
import {chromium} from 'playwright';
import fs from 'node:fs';
const base=process.env.BASE_URL||'http://localhost:3100';
const out=process.env.OUT_DIR||'reports/public-suite-20261103';
const pages=['/','/overview','/soluciones','/productos','/garciloga-talent','/posiciones','/planes','/contact'];
const viewports=[['mobile-360',360,780],['tablet-768',768,1024],['desktop-1440',1440,900]];
const nav=['/','/overview','/soluciones','/productos','/garciloga-talent','/posiciones','/planes','/contact'];
const results=[];const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
for(const [name,width,height] of viewports){
  const ctx=await browser.newContext({viewport:{width,height}});const page=await ctx.newPage();
  for(const path of pages){
    const errors=[];page.removeAllListeners('pageerror');page.on('pageerror',e=>errors.push(String(e)));
    const res=await page.goto(base+path,{waitUntil:'networkidle',timeout:120000});
    const status=res?.status();
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
    const h1=await page.locator('h1').first().innerText().catch(()=>'');
    const headerLinks=await page.$$eval('header .public-nav a',as=>[...new Set(as.map(a=>a.getAttribute('href')))]);
    const navOk=nav.every(h=>headerLinks.includes(h));
    const ok=status===200&&overflow<=1&&errors.length===0&&navOk&&!!h1;
    results.push({viewport:name,path,status,overflow,h1,navOk,errors,ok});
    if(['/','/overview','/soluciones','/planes'].includes(path))await page.screenshot({path:`${out}/${name}${path==='/'?'-inicio':path.replaceAll('/','-')}.png`,fullPage:path!=='/'});
  }
  if(width<900){ // mobile menu opens and navigates
    await page.goto(base+'/',{waitUntil:'networkidle'});
    await page.locator('.public-mobile-menu summary').click();
    await page.locator('.public-mobile-menu a[href="/soluciones"]').click();
    await page.waitForURL('**/soluciones');
    results.push({viewport:name,path:'mobile-menu → /soluciones',ok:page.url().endsWith('/soluciones')});
  }
  await ctx.close();
}
// Language: English via cookie
const ctx=await browser.newContext({viewport:{width:1280,height:900}});
for(const [lang,expected] of [['en','Seven solutions, one platform'],['pt','Sete soluções, uma plataforma'],['fr','Sept solutions, une plateforme']]){
  await ctx.addCookies([{name:'codezero_locale',value:lang,url:base}]);
  const page=await ctx.newPage();await page.goto(base+'/overview',{waitUntil:'networkidle'});
  const text=await page.locator('main').innerText();results.push({viewport:'desktop-1280',path:`/overview [${lang}]`,ok:text.includes(expected)});await page.close();
}
await browser.close();
fs.writeFileSync(`${out}/results.json`,JSON.stringify(results,null,2));
for(const r of results)console.log((r.ok?'PASS':'FAIL'),r.viewport,r.path,r.status??'',r.overflow??'',r.errors?.length?r.errors[0]:'');
process.exit(results.every(r=>r.ok)?0:1);
