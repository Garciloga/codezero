/** Review synthetic presentation fixtures, not authenticated product flows.
 * Start: python -m http.server 8765 from the repository root.
 * Run: node scripts/pr666-visual-review.mjs [http://127.0.0.1:8765]
 */
import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';
const base=process.argv[2]||'http://127.0.0.1:8765';
const out='docs/design/review';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const results=[];const errors=[];
const page=await browser.newPage();
page.on('pageerror',e=>errors.push(e.message));
for(const width of [320,360,390,412,1440])for(const theme of ['light','dark']){
 await page.setViewportSize({width,height:900});
 await page.goto(base+'/docs/design/review/pr666-preview.html');
 await page.evaluate(t=>document.documentElement.dataset.appearance=t,theme);
 for(const locale of ['es','en','pt','fr']){
  await page.selectOption('#review-language',locale);
  const metrics=await page.evaluate(()=>{
   const s=document.querySelector('#review-language'),style=getComputedStyle(s),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.font=style.font;
   const room=s.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
   return {overflow:document.documentElement.scrollWidth>innerWidth+1,languageWidth:s.getBoundingClientRect().width,room,textWidth:ctx.measureText(s.selectedOptions[0].text).width};
  });
  if(metrics.overflow||metrics.textWidth>metrics.room)throw Error(JSON.stringify({width,theme,locale,...metrics}));
  results.push({fixture:'presentation + language selector',width,theme,locale,...metrics});
 }
 await page.locator('.learning-outline').first().locator('summary').click();
 if(await page.locator('.published-course-index').isVisible())throw Error('Index did not collapse');
 await page.locator('.learning-outline').first().locator('summary').click();
 if(width===390||width===1440){
  await page.locator('#s0').screenshot({path:`${out}/courses-${width}-${theme}.png`});
  await page.locator('#s1').screenshot({path:`${out}/reader-${width}-${theme}.png`});
 }
 await page.emulateMedia({colorScheme:theme});
 await page.goto(base+'/public/experience-center/index.html');
 for(const tab of ['360','sim','control','commercial']){
  await page.locator(`[data-tab="${tab}"]`).click();
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
  if(overflow)throw Error(`Experience overflow ${width}/${theme}/${tab}`);
  results.push({fixture:'experience-center',width,theme,tab,overflow});
 }
 if(width===390||width===1440)await page.screenshot({path:`${out}/experience-${width}-${theme}.png`,fullPage:true});
}
// The demo controls still operate locally after visual changes.
await page.locator('[data-tab="360"]').click();
await page.locator('#new-person').fill('Persona sintética de revisión');
await page.locator('#add-person').click();
if(!await page.locator('#people-list').getByText('Persona sintética de revisión').isVisible())throw Error('Demo add person failed');
await page.locator('[data-tab="sim"]').click();
await page.locator('#price').fill('500');await page.locator('#price').dispatchEvent('input');
results.push({fixture:'experience-center',interaction:'add synthetic person + edit hypothetical price',passed:true});
if(errors.length)throw Error(errors.join('\n'));
await fs.writeFile(out+'/visual-results.json',JSON.stringify({scope:'Synthetic fixtures only; authenticated routes, full translated pages and QA database not verified.',checks:results.length,results},null,2)+'\n');
await browser.close();console.log(`${results.length} visual/interaction checks passed`);
