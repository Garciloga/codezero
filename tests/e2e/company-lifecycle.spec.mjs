import {test,expect} from '@playwright/test';
import {RELEASE_FIXTURE_LOGIN,RELEASE_PERSONAS} from '../../scripts/release-supabase-fixture.mjs';
import {COMPANY_LIFECYCLE_FIXTURE_ORG as org} from '../../scripts/company-lifecycle-release-fixture.mjs';
async function login(page,who='owner'){
 await page.goto('/login');await page.locator('[name=email]').fill(RELEASE_PERSONAS[who].email);await page.locator('[name=password]').fill(RELEASE_FIXTURE_LOGIN);await page.locator('form button[type=submit]').click();await expect(page).toHaveURL(/\/inicio/);
}
test('manager roster has deterministic pagination, required reasons and history',async({page})=>{
 await login(page);await page.goto(`/teams/${org}/lifecycle`);
 await expect(page.getByRole('heading',{name:'Bajas y reactivaciones',exact:true})).toBeVisible();
 await expect(page.locator('form[action="/api/company/lifecycle"]')).toHaveCount(25);
 const reason=page.locator('input[name=reason]').first();await expect(reason).toHaveAttribute('required','');await reason.fill('ab');expect(await reason.evaluate(n=>n.checkValidity())).toBe(false);
 await page.getByRole('link',{name:'Siguiente',exact:true}).click();await expect(page).toHaveURL(/page=2/);await expect(page.locator('form[action="/api/company/lifecycle"]')).toHaveCount(6);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.getByRole('link',{name:'Ver historial completo'}).click();await expect(page.getByText('Motivo ficticio de QA',{exact:true})).toBeVisible();
});
test('nonmember cannot view private roster or foreign organization',async({page})=>{
 await login(page,'learner');const r=await page.goto(`/teams/${org}/lifecycle`);expect(r.status()).toBe(404);await expect(page.getByText('Compañía ficticia QA')).toHaveCount(0);
});
