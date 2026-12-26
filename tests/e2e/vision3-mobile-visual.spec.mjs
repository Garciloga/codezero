import {test,expect} from '@playwright/test';
// Public, read-only mobile QA: no credentials, writes or private screenshots.
for(const route of ['/','/login']){
 test('Vision 3 mobile public '+route+' fits device',async({page})=>{
  const response=await page.goto(route,{waitUntil:'domcontentloaded'});
  expect(response?.status()).toBeLessThan(500);
  await page.locator('body').waitFor({state:'visible'});
  const measure=await page.evaluate(()=>({
   viewport:innerWidth,
   scroll:document.documentElement.scrollWidth,
   headings:Array.from(document.querySelectorAll('h1,h2')).filter(el=>{
    const r=el.getBoundingClientRect();return r.height>0&&r.width>0&&r.right>0&&r.left<innerWidth;
   }).length
  }));
  expect(measure.scroll,'No horizontal root overflow').toBeLessThanOrEqual(measure.viewport+2);
  expect(measure.headings,'Visible title').toBeGreaterThan(0);
  await page.screenshot({path:'test-results/vision3-'+test.info().project.name+'-'+(route==='/'?'home':'login')+'.png',fullPage:true});
 });
}
