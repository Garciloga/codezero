import {chromium,webkit,expect} from '@playwright/test';
import fs from 'node:fs/promises';
const results=[];
for(const [engine,type] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await type.launch();
 for(const mode of ['light','dark']){
  const page=await browser.newPage({viewport:{width:390,height:844},colorScheme:mode,reducedMotion:'reduce',serviceWorkers:'block'});
  const writes=[];
  page.on('request',r=>{if(r.method()!=='GET'&&r.url().includes('/api/auth/'))writes.push(r.url());});
  await page.goto('http://127.0.0.1:3295/login?modo=registro');
  await expect(page.locator('html')).toHaveAttribute('data-appearance',mode);
  await page.waitForLoadState('networkidle');
  const legal=page.locator('#legal');
  await legal.focus();
  await legal.press('Space');
  await expect(legal).toBeChecked();
  await legal.press('Space');
  await expect(legal).not.toBeChecked();
  const keyboardFocus=await legal.evaluate(el=>getComputedStyle(el).outlineStyle);
  expect(keyboardFocus).toBe('solid');
  await expect(page.locator('#email')).toHaveAttribute('type','email');
  await expect(page.locator('#email')).toHaveAttribute('autocomplete','email');
  await page.locator('form button[type="submit"]').click();
  await expect(page.locator('#email-error')).toBeVisible();
  const styles=await legal.evaluate(el=>({appearance:getComputedStyle(el).appearance,
    focus:getComputedStyle(el).outlineStyle,size:el.getBoundingClientRect().width,
    labelHeight:el.closest('label').getBoundingClientRect().height}));
  expect(styles.appearance).toBe('none');
  expect(styles.labelHeight).toBeGreaterThanOrEqual(44);
  const button=page.locator('form button[type="submit"]');
  const colors=await button.evaluate(el=>({background:getComputedStyle(el).backgroundColor,color:getComputedStyle(el).color,height:el.getBoundingClientRect().height}));
  expect(colors.height).toBeGreaterThanOrEqual(44);
  // Test the actual rendered button, rather than assuming a token won the cascade.
  const luminance=c=>{const v=c.match(/\d+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return v[0]*.2126+v[1]*.7152+v[2]*.0722;};
  const [hi,lo]=[luminance(colors.background),luminance(colors.color)].sort((a,b)=>b-a);
  const contrast=(hi+.05)/(lo+.05);
  expect(contrast).toBeGreaterThanOrEqual(4.5);
  expect(writes).toEqual([]);
  await page.screenshot({path:`reports/ui-polish-v2/after/${engine}-registration-${mode}-390.jpg`,type:'jpeg',quality:75,fullPage:true});

  const validationAuthRequests=writes.length;
  let interceptedAuthRequests=0,releaseResponse;
  const gate=new Promise(resolve=>{releaseResponse=resolve;});
  await page.route("**/api/auth/**",async route=>{
    interceptedAuthRequests++;await gate;
    await route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({error:"Servicio no disponible. Intenta de nuevo."})});
  });
  await page.getByRole("tab",{name:"Entrar",exact:true}).click();
  await page.locator("#email").fill("visual-qa@example.invalid");
  await page.locator("#password").fill("Synthetic-Only-123");

  await button.click();
  await expect(page.locator("form[aria-busy]")).toHaveAttribute("aria-busy","true");
  expect(await button.evaluate(el=>getComputedStyle(el,"::before").content)).not.toBe("none");
  await page.screenshot({path:"reports/ui-polish-v2/after/"+engine+"-loading-login-"+mode+"-390.jpg",type:"jpeg",quality:75,fullPage:true});
  await expect.poll(()=>interceptedAuthRequests).toBe(1);
  releaseResponse();
  await expect(page.locator("form[aria-busy]")).toHaveAttribute("aria-busy","false");
  expect(interceptedAuthRequests).toBe(1);

  results.push({engine,mode,styles,keyboardFocus,colors,contrast,validationAuthRequests,interceptedAuthRequests,loadingForm:"login"});
  await page.close();
 }
 await browser.close();
}
await fs.writeFile('reports/ui-polish-v2/after/interactions.json',JSON.stringify(results,null,2));
console.log(JSON.stringify(results));
