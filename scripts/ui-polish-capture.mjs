import { chromium, webkit } from '@playwright/test';
import fs from 'node:fs/promises';

// Local synthetic fixture only. No credentials, deployments or writes to app data.
const stage = process.argv[2];
if (!['before', 'after'].includes(stage)) throw Error('Use before or after');
const dir = `reports/ui-polish-v2/${stage}`;
await fs.mkdir(dir, { recursive: true });
const results = [];
for (const [engine, browserType] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await browserType.launch();
  for (const [width, height] of [[360,800],[390,844],[430,932],[768,1024],[1024,768],[1440,1000]]) {
    const page = await browser.newPage({ viewport: {width, height}, reducedMotion: 'reduce',colorScheme:'light',hasTouch:stage==='after'&&width<=1024,isMobile:stage==='after'&&width<=430 });
    for (const [name, path] of [['home','/'], ['login','/login?modo=registro'], ['pricing','/pricing'],...(stage==='after'?[['offline','/offline']]:[])]) {
      const errors = [];
      const onError = e => errors.push(e.message);
      page.on('pageerror', onError);
      const response = await page.goto(`http://127.0.0.1:3295${path}`);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({path:`${dir}/${engine}-${name}-${width}.jpg`,type:'jpeg',quality:75,fullPage:name==='login'});
      results.push({engine,width,height,path,status:response.status(),errors,
        ...await page.evaluate(() => ({overflow:document.documentElement.scrollWidth>innerWidth+1,
          font:getComputedStyle(document.body).fontFamily}))});
      page.off('pageerror',onError);
    }
    await page.close();
  }
  await browser.close();
}
await fs.writeFile(`${dir}/results.json`,JSON.stringify(results,null,2));
console.log(JSON.stringify({captures:results.length,issues:results.filter(r=>r.overflow||r.status!==200||r.errors.length)}));
