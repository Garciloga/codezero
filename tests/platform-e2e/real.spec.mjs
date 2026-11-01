import {test,expect} from '@playwright/test';
for(const path of ['/','/pricing','/login','/privacy','/terms','/descargas']){
 for(const colorScheme of ['light','dark']){
  test('public render '+path+' '+colorScheme,async({page})=>{
   await page.emulateMedia({colorScheme});
   const errors=[];page.on('pageerror',e=>errors.push(e.name));
   const r=await page.goto(path);
   expect(r.status()).toBe(200);
   await expect(page.locator('h1').first()).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
   expect(errors).toEqual([]);
  });
 }
}
test('QA session persists reload and signout denies private access',async({page,context})=>{
 test.skip(!process.env.QA_EMAIL||!process.env.QA_PASSWORD,'BLOCKED: independent PLATFORM_QA_EMAIL/PASSWORD missing');
 await page.goto('/login');
 await page.locator('[name=email]').fill(process.env.QA_EMAIL);
 await page.locator('[name=password]').fill(process.env.QA_PASSWORD);
 const response=page.waitForResponse(r=>r.url().endsWith('/api/auth/login'));
 await page.locator('form button[type=submit]').click();
 expect((await response).status()).toBe(200);
 await expect(page).toHaveURL(/\/inicio(?:\?|$)/);
 await page.reload();
 await expect(page).toHaveURL(/\/inicio(?:\?|$)/);
 await page.goto('/profile');
 await expect(page.locator('body')).toContainText(process.env.QA_EMAIL);
 await page.evaluate(()=>fetch('/api/auth/signout',{method:'POST',credentials:'same-origin'}));
 expect((await context.cookies()).filter(c=>/^sb-.+-auth-token/.test(c.name))).toEqual([]);
 await page.goto('/inicio');
 await expect(page).toHaveURL(/\/login(?:\?|$)/);
});
