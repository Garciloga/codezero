const fs=require('node:fs');
const path=require('node:path');
// Use the desktop's bundled Playwright, or an explicitly configured module on another runner.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const base=process.env.GARCILOGA_PREVIEW_URL||'http://localhost:3008';
let browser;
(async()=>{
 browser=await chromium.launch({headless:true,channel:'chrome'});
 const context=await browser.newContext({colorScheme:'light',reducedMotion:'reduce'});
 const page=await context.newPage();
 const findings=[];
 const quick=process.env.VERIFY_PUBLIC_QUICK==='1';
 const themesOnly=process.env.VERIFY_PUBLIC_THEME_ONLY==='1';
 const routes=themesOnly?[]:quick?['/','/buscar-trabajo','/news']:['/', '/buscar-trabajo','/roadmap','/companies','/como-funciona','/programas','/ruta','/about','/news'];
 for(const route of routes){
  for(const width of (quick?[390,1440]:[320,390,1440])){
   await page.setViewportSize({width,height:960});
   const response=await page.goto(base+route,{waitUntil:'networkidle'});
   const state=await page.evaluate(()=>({title:document.querySelector('h1')?.textContent,overflow:document.documentElement.scrollWidth>innerWidth,headers:document.querySelectorAll('.public-header').length,privateShell:document.querySelectorAll('.vivo-sidebar').length}));
   findings.push({route,width,status:response.status(),...state});
   if(response.status()!==200||state.overflow||!state.title||state.headers!==1||state.privateShell!==0)throw Error(JSON.stringify(findings.at(-1)));
   if(route==='/'||route==='/buscar-trabajo'){
    await page.screenshot({path:`reports/content-release/${route==='/'?'home':'jobs'}-viewport-${width}.png`,fullPage:false,animations:'disabled'});
   }
  }
 }
 await page.goto(base+'/',{waitUntil:'networkidle'});
 const step=page.locator('.launch-preview details').nth(1);
 await step.locator('summary').click();
 if(!await step.getAttribute('open')?.then(v=>v!==null))throw Error('Walkthrough failed');
 await page.getByRole('link',{name:'Buscar trabajo',exact:true}).first().click();
 await page.waitForURL('**/buscar-trabajo');
 findings.push({interaction:'hero step expands and Buscar trabajo navigates',passed:true});
 for(const colorScheme of ['light','dark']){
  const themeContext=await browser.newContext({colorScheme,reducedMotion:'reduce',viewport:{width:1440,height:1000}});
  const themePage=await themeContext.newPage();
  await themePage.goto(base+'/',{waitUntil:'networkidle'});
  await themePage.evaluate(()=>document.fonts.ready);
  const contrast=await themePage.locator('.launch-preview').evaluate(el=>{
   const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);
   const lum=rgb=>rgb.map(x=>{const v=x/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
   const bg=getComputedStyle(el).backgroundColor;
   const samples=[...el.querySelectorAll('h2,p,summary')].map(node=>{const fg=getComputedStyle(node).color;const a=lum(rgb(fg)),b=lum(rgb(bg));return {text:node.textContent,foreground:fg,background:bg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}});
   return {samples,minimum:Math.min(...samples.map(x=>x.ratio))};
  });
  findings.push({colorScheme,contrast});
  if(contrast.minimum<4.5)throw Error('Preview contrast below 4.5: '+JSON.stringify(contrast));
  await themePage.screenshot({path:`reports/content-release/home-${colorScheme}-viewport.png`,animations:'disabled'});
  await themeContext.close();
 }
 fs.writeFileSync(`reports/content-release/${themesOnly?'browser-themes':'browser'}.json`,JSON.stringify(findings,null,2));
 await browser.close();
 console.log(`${findings.filter(x=>x.route).length} route/viewport checks, navigation and light/dark preview contrast passed.`);
})().catch(async e=>{console.error(e);await browser?.close();process.exitCode=1;});
