import {test,expect} from '@playwright/test';
import {RELEASE_FIXTURE_LOGIN,RELEASE_PERSONAS} from '../../scripts/release-supabase-fixture.mjs';
async function login(page,who='learner'){
 await page.goto('/login');await page.locator('[name=email]').fill(RELEASE_PERSONAS[who].email);await page.locator('[name=password]').fill(RELEASE_FIXTURE_LOGIN);
 await page.locator('form button[type=submit]').click();await expect(page).toHaveURL(/\/inicio/);
}
async function logout(page){await page.evaluate(async()=>{await fetch('/api/auth/signout',{method:'POST',credentials:'same-origin',redirect:'manual'});});await page.goto('/login');}
const texts={es:{title:'Conoce tu espacio',skip:'Omitir guía',launch:'Ver guía de inicio',finish:'Terminar'},en:{title:'Get to know your space',skip:'Skip guide',launch:'View welcome guide',finish:'Finish'},pt:{title:'Conheça seu espaço',skip:'Pular guia',launch:'Ver guia inicial',finish:'Concluir'},fr:{title:'Découvrez votre espace',skip:'Ignorer le guide',launch:'Voir le guide d’accueil',finish:'Terminer'}};
for(const [locale,t] of Object.entries(texts))test('welcome first visit, skip, completion and reopen: '+locale,async({page,context})=>{
 await context.addCookies([{name:'codezero_locale',value:locale,url:'http://127.0.0.1:3295'}]);
 await login(page);const panel=page.locator('#gx-first-visit-panel');
 await expect(panel).toBeVisible();await expect(panel.getByRole('heading',{name:t.title,exact:true})).toBeVisible();
 expect(await page.locator('.gx-tour-body h3').evaluate(node=>node===document.activeElement)).toBe(false);
 await page.getByRole('button',{name:t.skip,exact:true}).click();await expect(panel).toHaveCount(0);
 await page.reload();await expect(panel).toHaveCount(0);
 await page.getByRole('button',{name:t.launch,exact:true}).click();await expect(panel).toBeVisible();await expect(panel.locator('h3')).toBeFocused();
 await panel.locator('.gx-tour-next').click();await expect(panel.locator('.gx-tour-eyebrow')).toContainText('2');
 await panel.locator('.gx-tour-previous').click();await expect(panel.locator('.gx-tour-eyebrow')).toContainText('1');
 await panel.locator('.gx-tour-next').click();await panel.locator('.gx-tour-next').click();await expect(panel.locator('.gx-tour-next')).toHaveText(t.finish);
 await panel.locator('.gx-tour-next').click();await expect(panel).toHaveCount(0);
 await page.reload();await expect(panel).toHaveCount(0);
 const launch=page.getByRole('button',{name:t.launch,exact:true});
 // focus() does not wait for enabled controls: SSR deliberately disables this
 // button until account-local preferences have loaded. Test a real keyboard action.
 await expect(launch).toBeEnabled();await launch.focus();await expect(launch).toBeFocused();await page.keyboard.press('Enter');await expect(panel).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('welcome dismissal stays with its account on a shared browser',async({page})=>{
 await login(page,'learner');await expect(page.locator('#gx-first-visit-panel')).toBeVisible();await page.locator('.gx-tour-skip').click();
 const firstKey=await page.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith('garciloga.first-visit.v1:')));
 await logout(page);await login(page,'owner');await expect(page.locator('#gx-first-visit-panel')).toBeVisible();await page.locator('.gx-tour-skip').click();
 const keys=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('garciloga.first-visit.v1:')));
 expect(keys).toHaveLength(2);expect(keys).toContain(firstKey);
 await logout(page);await login(page,'learner');await expect(page.locator('#gx-first-visit-panel')).toHaveCount(0);
});
