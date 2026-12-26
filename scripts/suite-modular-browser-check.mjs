import {chromium} from 'playwright';import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.SUITE_MODULES_QA_URL??'http://localhost:3004',origin=process.env.SUITE_MODULES_QA_ORIGIN??'http://localhost:3000';
const dir='reports/master-suite-2026/modular';await mkdir(dir,{recursive:true});const browser=await chromium.launch({headless:true,args:['--no-sandbox']});const results=[];
try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:900}});
  const response=await page.goto(base+'/admin/direccion/modulos',{waitUntil:'networkidle'});assert.equal(response.status(),404);assert.equal(await page.locator('form[action="/api/suite/modules"]').count(),0);results.push({route:'/admin/direccion/modulos',width,status:'PASS',assertion:'anonymous 404; owner forms absent'});
  const personal=await page.goto(base+'/my-modules',{waitUntil:'networkidle'});assert.equal(personal.status(),200);assert.ok(new URL(page.url()).pathname==='/login');assert.equal(await page.locator('form[action="/api/suite/modules"]').count(),0);results.push({route:'/my-modules',width,status:'PASS',assertion:'anonymous session redirected to login'});
  await page.close();
 }
 const page=await browser.newPage();
 const get=await page.request.get(base+'/api/suite/modules?feature=opportunities');assert.equal(get.status(),401);results.push({route:'GET /api/suite/modules',status:'PASS',httpStatus:401});
 const foreign=await page.request.post(base+'/api/suite/modules',{headers:{Origin:'https://evil.test'},form:{action:'product'}});assert.equal(foreign.status(),403);results.push({route:'POST /api/suite/modules',status:'PASS',assertion:'cross-origin denied',httpStatus:403});
 const own=await page.request.post(base+'/api/suite/modules',{headers:{Origin:origin},form:{action:'product'}});assert.equal(own.status(),401);results.push({route:'POST /api/suite/modules',status:'PASS',assertion:'anonymous mutation denied',httpStatus:401});
 await writeFile(dir+'/browser-access-results.json',JSON.stringify({environment:'optimized local build; feature enabled; placeholder Supabase; no session',results,authenticatedE2E:'BLOCKED: no QA browser session'},null,2)+'\n');console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}
