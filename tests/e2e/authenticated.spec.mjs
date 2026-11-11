import { test, expect } from '@playwright/test';
import { RELEASE_FIXTURE_LOGIN, RELEASE_PERSONAS } from '../../scripts/release-supabase-fixture.mjs';

// RV-4 · Authenticated release journeys against the synthetic Auth/PostgREST of
// release-fixture-server. Personas sign in through the real login form and API.
// Scope: session lifecycle, role boundaries and mobile layout of private pages.
// Not a production Auth session; real accounts remain a physical acceptance item.
test.describe.configure({ mode: 'serial' });

async function signIn(page, persona) {
  await page.goto('/login');
  await page.locator('input[name="email"]').fill(RELEASE_PERSONAS[persona].email);
  await page.locator('input[name="password"]').fill(RELEASE_FIXTURE_LOGIN);
  const response = page.waitForResponse(r => r.url().endsWith('/api/auth/login'));
  await page.locator('form button[type="submit"]').click();
  return (await response).status();
}
async function noOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
}
const authCookies = async context => (await context.cookies()).filter(cookie => /^sb-.+-auth-token(?:\.\d+)?$/.test(cookie.name));

test('A01 learner signs in through the form and reaches Inicio', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  expect(await signIn(page, 'learner')).toBe(200);
  await expect(page).toHaveURL(/\/inicio(?:\?|$)/);
  await expect(page.locator('h1').first()).toBeVisible();
  const cookies = await authCookies(context);
  expect(cookies.length).toBeGreaterThan(0);
  for (const cookie of cookies) expect(cookie.sameSite).not.toBe('None');
  expect(errors).toEqual([]);
});
test('A02 wrong password is rejected without creating a session', async ({ page, context }) => {
  await page.goto('/login');
  await page.locator('input[name="email"]').fill(RELEASE_PERSONAS.learner.email);
  await page.locator('input[name="password"]').fill('incorrect-password');
  const response = page.waitForResponse(r => r.url().endsWith('/api/auth/login'));
  await page.locator('form button[type="submit"]').click();
  expect((await response).status()).toBe(401);
  await expect(page).toHaveURL(/\/login/);
  expect(await authCookies(context)).toEqual([]);
});
test('A03 suspended account cannot keep a session', async ({ page, context }) => {
  expect(await signIn(page, 'suspended')).toBe(401);
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/inicio');
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  expect(await authCookies(context)).toEqual([]);
});
test('A04 session survives reload and private pages are not cached', async ({ page }) => {
  await signIn(page, 'learner');
  await expect(page).toHaveURL(/\/inicio/);
  const response = await page.reload();
  expect(response.status()).toBe(200);
  await expect(page).toHaveURL(/\/inicio/);
  expect(response.headers()['cache-control']).toMatch(/no-store/);
});
test('A05 learner opens the profile with their own synthetic identity', async ({ page }) => {
  await signIn(page, 'learner');
  await expect(page).toHaveURL(/\/inicio/);
  const response = await page.goto('/profile');
  expect(response.status()).toBe(200);
  await expect(page).toHaveURL(/\/profile/);
  await expect(page.locator('body')).toContainText(RELEASE_PERSONAS.learner.email);
  await expect(page.locator('body')).not.toContainText(RELEASE_PERSONAS.owner.email);
});
test('A06 learner is denied the administration area', async ({ page }) => {
  await signIn(page, 'learner');
  await expect(page).toHaveURL(/\/inicio/);
  const response = await page.goto('/admin');
  const denied = response.status() === 404 || response.status() === 403 || !/\/admin(?:\?|$)/.test(new URL(page.url()).pathname);
  expect(denied).toBe(true);
  await expect(page.locator('body')).not.toContainText(RELEASE_PERSONAS.owner.email);
});
test('A07 owner reaches the administration area', async ({ page }) => {
  await signIn(page, 'owner');
  await expect(page).toHaveURL(/\/inicio/);
  const response = await page.goto('/admin');
  expect(response.status()).toBe(200);
  await expect(page).toHaveURL(/\/admin(?:\?|$)/);
  await expect(page.locator('h1').first()).toBeVisible();
});
test('A08 signed-in API rejects a foreign origin', async ({ page }) => {
  await signIn(page, 'learner');
  await expect(page).toHaveURL(/\/inicio/);
  const response = await page.request.post('/api/profile/update', { headers: { Origin: 'https://untrusted.example.test' }, form: { full_name: 'Cambio externo' } });
  expect(response.status()).toBe(403);
});
test('A09 sign-out ends the session and Back does not reveal private pages', async ({ page, context }) => {
  await signIn(page, 'learner');
  await expect(page).toHaveURL(/\/inicio/);
  const status = await page.evaluate(async () => (await fetch('/api/auth/signout', { method: 'POST', credentials: 'same-origin', redirect: 'manual' })).type);
  expect(['opaqueredirect', 'basic']).toContain(status);
  expect(await authCookies(context)).toEqual([]);
  await page.goto('/inicio');
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  // The earlier /inicio entry is no-store, so history navigation re-checks the session.
  await page.goBack({ waitUntil: 'load' }).catch(() => {});
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(page.locator('input[name="email"]')).toBeVisible();
});

// Mobile regression: the narrowest supported widths on every project.
const widths = [320, 360, 390, 412];
const privatePages = ['/inicio', '/profile'];
for (const width of widths) {
  test(`A10 private pages fit ${width}px without horizontal scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page, 'learner');
    await expect(page).toHaveURL(/\/inicio/);
    for (const path of privatePages) {
      const response = await page.goto(path);
      expect(response.status(), path).toBe(200);
      expect(await noOverflow(page), `${path} @ ${width}px`).toBe(true);
    }
  });
}
for (const width of widths) {
  test(`A11 public login fits ${width}px and keeps controls reachable`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/login');
    expect(await noOverflow(page)).toBe(true);
    const submit = page.locator('form button[type="submit"]');
    await submit.scrollIntoViewIfNeeded();
    const box = await submit.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(24);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  });
}


/** First-tap release gates exercise the actual Next client navigation with disposable Auth.
 * Android and iPhone projects are browser emulation, NOT a physical WebView certification. */
test('A12 first tap opens profile through the actual authenticated navigation', async ({ page }, info) => {
  if (info.project.name === 'desktop') await page.setViewportSize({ width: 1440, height: 900 });
  else await page.setViewportSize({ width: 390, height: 844 });
  expect(await signIn(page, 'learner')).toBe(200);
  await expect(page).toHaveURL(/\/inicio(?:\?|$)/);

  if (info.project.name === 'desktop') {
    const profile = page.locator('.vivo-toolbar a.ox22-desktop-account[href="/profile"]');
    await expect(profile).toBeVisible();
    await profile.click(); // One user action; a second click is never issued.
  } else {
    const menu = page.locator('details.vivo-mobile-navigation');
    const toggle = menu.locator(':scope > summary');
    await expect(menu).not.toHaveAttribute('open', '');
    await expect(toggle).toBeVisible();
    await toggle.click(); // One touch must open the actual mobile disclosure.
    await expect(menu).toHaveAttribute('open', '');
    const profile = menu.locator('a.vivo-mobile-profile-shortcut[href="/profile"]');
    await expect(profile).toBeVisible();
    await profile.click(); // One touch must navigate, even though the menu closes.
  }

  await expect(page).toHaveURL(/\/profile(?:\?|$)/);
  await expect(page.locator('html')).not.toHaveAttribute('data-nav-pending', 'true');
  await expect(page.locator('#main-content')).toBeVisible();
});

test('A13 desktop duplicate bells issue only one in-flight notifications read', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Two simultaneous bell instances are desktop-only');
  const requests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/notifications') requests.push(request.url());
  });
  expect(await signIn(page, 'learner')).toBe(200);
  await expect(page).toHaveURL(/\/inicio(?:\?|$)/);
  requests.length = 0;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('.vivo-toolbar .notification-bell')).toBeVisible();
  await expect.poll(() => requests.length, { timeout: 10000 }).toBeGreaterThanOrEqual(1);
  await page.waitForTimeout(250);
  expect(requests.length, 'Both bells must share a pending request on the same route').toBe(1);
});

test('A14 welcome visibility is stable on reload and remains scoped to the signed-in account', async ({page})=>{
 expect(await signIn(page,'learner')).toBe(200);await expect(page).toHaveURL(/\/inicio(?:\?|$)/);
 const current=RELEASE_PERSONAS.learner.id,other=RELEASE_PERSONAS.owner.id;
 const hidden='garciloga:welcome:card-hidden:v1:',progress='garciloga:welcome:v3:';
 await page.evaluate(({hidden,other})=>localStorage.setItem(hidden+other,'1'),{hidden,other});
 const card=page.locator('[data-welcome-card="pending"]');await expect(card).toBeVisible();
 await card.locator('[data-welcome-card-hide]').click();await expect(card).toHaveCount(0);
 await page.addInitScript(()=>{
  window.__welcomeFlash=false;
  new MutationObserver(()=>{
   const card=document.querySelector('[data-welcome-card="pending"]');
   if(document.documentElement.dataset.welcomeCardVisible==='false'&&card&&getComputedStyle(card).display!=='none')window.__welcomeFlash=true;
  }).observe(document,{subtree:true,childList:true});
 });
 await page.reload({waitUntil:'load'});await expect(card).toHaveCount(0);
 expect(await page.evaluate(()=>window.__welcomeFlash)).toBe(false);
 await page.evaluate(({hidden,progress,current})=>{localStorage.removeItem(hidden+current);localStorage.setItem(progress+current,JSON.stringify({completed:true,goal:'role'}));},{hidden,progress,current});
 await page.reload({waitUntil:'load'});await expect(card).toHaveCount(0);
 expect(await page.evaluate(()=>window.__welcomeFlash)).toBe(false);
 await page.goto('/inicio?guia=bienvenida');await expect(page.locator('dialog[open]')).toBeVisible();
 await page.getByRole('button',{name:'Omitir por ahora',exact:true}).click();await expect(page.locator('dialog[open]')).toHaveCount(0);
 expect(await page.evaluate(({hidden,other})=>localStorage.getItem(hidden+other),{hidden,other})).toBe('1');
});

test('A15 login and invitation forms are visible before client bundles hydrate',async({browser},testInfo)=>{
 const {viewport,userAgent,isMobile,hasTouch,deviceScaleFactor}=testInfo.project.use;
 const context=await browser.newContext({viewport,userAgent,isMobile,hasTouch,deviceScaleFactor});
 // React streaming needs its inline segment scripts; block external bundles to prevent hydration.
 await context.route('**/*',route=>route.request().resourceType()==='script'?route.abort():route.continue());
 try{
  const page=await context.newPage();
  for(const [query,registration,talent] of [ ['',false,false],['?modo=registro',true,false],['?modo=registro&next=%2Ftalent%2Fon-demand%2Fportal',true,true],['?modo=registro&modo=login',true,false] ]){
   const response=await page.goto('http://127.0.0.1:3295/login'+query);
   expect(response.status()).toBe(200);
   await expect(page.locator('input[name="email"]')).toBeVisible();
   await expect(page.locator('input[name="password"]')).toBeVisible();
   await expect(page.locator('input[name="full_name"]')).toHaveCount(registration?1:0);
   await expect(page.locator('select[name="learning_position_key"]')).toHaveCount(registration&&!talent?1:0);
   await expect(page.getByText('Preparando acceso…',{exact:true})).toHaveCount(0);
  }
 }finally{await context.close();}
});

test('A16 login mode switches remain interactive and reject external return destinations',async({page})=>{
 await page.goto('/login?next=https%3A%2F%2Fexample.invalid');
 await page.getByRole('tab',{name:'Crear cuenta',exact:true}).click();
 await expect(page.locator('input[name="full_name"]')).toBeVisible();
 await page.getByRole('tab',{name:'Entrar',exact:true}).click();
 await expect(page.locator('input[name="full_name"]')).toHaveCount(0);
 await page.locator('input[name="email"]').fill(RELEASE_PERSONAS.learner.email);
 await page.locator('input[name="password"]').fill(RELEASE_FIXTURE_LOGIN);
 const login=page.waitForResponse(r=>r.url().endsWith('/api/auth/login'));
 await page.locator('form button[type="submit"]').click();expect((await login).status()).toBe(200);
 await expect(page).toHaveURL(/http:\/\/127\.0\.0\.1:3295\/inicio(?:\?|$)/);
});
