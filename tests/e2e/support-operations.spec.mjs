// Local presentation/HTTP regression with synthetic Auth/PostgREST.
// Database lifecycle, rollback and RLS are tested separately in PostgreSQL.
import {test,expect} from '@playwright/test';
import {RELEASE_FIXTURE_LOGIN,RELEASE_PERSONAS} from '../../scripts/release-supabase-fixture.mjs';
async function login(page,persona='owner'){
 await page.goto('/login');await page.locator('[name=email]').fill(RELEASE_PERSONAS[persona].email);await page.locator('[name=password]').fill(RELEASE_FIXTURE_LOGIN);
 await page.locator('form button[type=submit]').click();await expect(page).toHaveURL(/\/inicio/);
}
test('operator queue paginates all tickets deterministically and preserves filters',async({page})=>{
 await login(page);await page.goto('/admin/support?priority=normal');
 await expect(page.locator('a.card[href^="/admin/support/"]')).toHaveCount(25);
 await expect(page.locator('a.card[href^="/admin/support/"]').first()).toContainText('#31');
 await page.getByRole('link',{name:'Tickets 2 / 2',exact:true}).click();
 await expect(page).toHaveURL(/priority=normal.*page=2/);
 await expect(page.locator('a.card[href^="/admin/support/"]')).toHaveCount(6);
 await expect(page.locator('a.card[href^="/admin/support/"]').first()).toContainText('#6');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('out-of-range queue pages recover and empty filters show an explicit empty state',async({page})=>{
 await login(page);await page.goto('/admin/support?page=999');await expect(page).toHaveURL(/page=2/);
 await page.goto('/admin/support?priority=urgent');await expect(page.getByText('No hay tickets con este filtro.')).toBeVisible();
 await expect(page.locator('a.card[href^="/admin/support/"]')).toHaveCount(0);
});
test('operator detail provides lifecycle actions, conversation and private notes',async({page})=>{
 await login(page);await page.goto('/admin/support/31');await expect(page.locator('h1').first()).toContainText('Caso sintético 31');
 await expect(page.getByText('Nota interna sintética.',{exact:true})).toBeVisible();
 for(const action of ['assign','priority','transition','reply','note','resolve'])await expect(page.locator(`form input[name=action][value=${action}]`)).toHaveCount(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('terminal tickets show reopen and only resolved tickets show close',async({page})=>{
 await login(page);await page.goto('/admin/support/30');
 await expect(page.locator('form input[name=action][value=close]')).toHaveCount(1);
 await expect(page.locator('form input[name=action][value=reopen]')).toHaveCount(1);
 await expect(page.locator('form input[name=action][value=reply]')).toHaveCount(0);
 await page.goto('/admin/support/29');
 await expect(page.locator('form input[name=action][value=close]')).toHaveCount(0);
 await expect(page.locator('form input[name=action][value=reopen]')).toHaveCount(1);
});
test('learner cannot open operator views or post operator mutations',async({page})=>{
 await login(page,'learner');
 expect((await page.goto('/admin/support')).status()).toBe(404);
 const response=await page.context().request.post('/api/admin/support/tickets/action',{headers:{Origin:'http://127.0.0.1:3295'},form:{ticket_id:'31',action:'close'}});
 expect(response.status()).toBe(403);
 await page.goto('/help/tickets/31');await expect(page.getByText('Nota interna sintética.',{exact:true})).toHaveCount(0);
});
test('SLA reporting and CSV contain operational data without customer messages or names',async({page})=>{
 await login(page);await page.goto('/admin/support/reports');await expect(page.getByRole('heading',{name:'Operaciones y SLA de soporte'})).toBeVisible();
 const response=await page.context().request.get('/admin/support/reports/export');expect(response.status()).toBe(200);
 expect(response.headers()['cache-control']).toContain('no-store');
 const csv=await response.text();expect(csv).toContain('ticket_id');expect(csv.trim().split('\n')).toHaveLength(32);
 expect(csv).not.toContain('Caso sintético');expect(csv).not.toContain(RELEASE_PERSONAS.learner.email);expect(csv).not.toContain('Nota interna');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('operator rejects a foreign browser origin before attempting a change',async({page})=>{
 await login(page);const response=await page.context().request.post('/api/admin/support/tickets/action',{headers:{Origin:'https://foreign.invalid'},form:{ticket_id:'31',action:'close'}});expect(response.status()).toBe(403);
});
