import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.MASTER_SUITE_QA_URL??'http://localhost:3000';
const output='reports/master-suite-2026';await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const results=[];
try{
 for(const locale of ['es','en','pt','fr'])for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
  await context.addCookies([{name:'codezero_locale',value:locale,url:base}]);
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const response=await page.goto(base+'/suite',{waitUntil:'networkidle',timeout:120000});
  assert.equal(response.status(),200);await assert.doesNotReject(()=>page.getByRole('heading',{name:'Garciloga Suite',exact:true}).waitFor());
  assert.ok((await page.title()).includes('Garciloga Suite'));
  assert.ok(await page.locator('a[href="/pricing"]').count());
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false,locale+' '+width+' horizontal overflow');
  assert.deepEqual(errors,[]);
  const actionColor=await page.locator('.suite-overview .btn.accent').first().evaluate(el=>getComputedStyle(el).backgroundColor);
  assert.equal(actionColor,'rgb(36, 95, 69)','Suite actions retain the approved green');
  await page.screenshot({path:`${output}/suite-${locale}-${width}.png`,fullPage:true});
  results.push({locale,width,status:'PASS',route:'/suite',pageErrors:errors.length,horizontalOverflow:overflow,actionColor});
  await context.close();
 }
 const page=await browser.newPage();
 for(const route of ['/api/welcome-preferences','/api/announcements']){
  const response=route.endsWith('preferences')?await page.request.get(base+route):await page.request.post(base+route,{headers:{Origin:process.env.MASTER_SUITE_QA_ORIGIN??base},form:{action:'save'}});
  assert.equal(response.status(),401);results.push({route,status:'PASS',assertion:'anonymous request denied with 401'});
 }
 await writeFile(output+'/browser-results.json',JSON.stringify({target:base,environment:'local optimized Next.js build; placeholder Supabase configuration; no authenticated session',results},null,2));
 console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}
