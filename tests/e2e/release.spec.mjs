import { test, expect } from '@playwright/test';

// 35 distinct scenarios, repeated on desktop, Android and WebKit iPhone emulation.
// Scope: public UI, anonymous access boundaries, financial and expansion guards.
const publicPages = ['/', '/pricing', '/login', '/terms', '/privacy', '/refunds', '/contact', '/roadmap'];
for (const [index, path] of publicPages.entries()) {
  test(`${String(index + 1).padStart(2, '0')} public ${path}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const response = await page.goto(path);
    expect(response.status()).toBe(200);
    await expect(page.locator('h1').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(errors).toEqual([]);
  });
}
const privatePages = ['/dashboard', '/profile', '/admin', '/teams', '/teams/seats', '/pasaporte', '/role-training/career-map', '/community', '/mentoring', '/employment-kit', '/certificates', '/learn/1'];
for (const [index, path] of privatePages.entries()) {
  test(`${index + 9} anonymous cannot open ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    await expect(page.locator('input[name="email"]')).toBeVisible();
  });
}
const denied = [
  ['POST', '/api/stripe/checkout', 403],
  ['POST', '/api/stripe/portal', 403],
  ['GET', '/api/cron/finance', 401],
  ['GET', '/api/cron/company-lifecycle', 401],
  ['POST', '/api/internal/finance/entries', 404],
  ['GET', '/api/v1/assignments', 404],
  ['POST', '/api/projects/submit', 403],
  ['POST', '/api/lessons/complete', 403],
];
for (const [index, [method, path, status]] of denied.entries()) {
  test(`${index + 21} ${method} ${path} rejects unauthorized request`, async ({ request }) => {
    const response = await request.fetch(path, { method, headers: { Origin: 'https://untrusted.example.test' }, data: {} });
    expect(response.status()).toBe(status);
  });
}
test('29 login validates empty input without sending credentials', async ({ page }) => {
  await page.goto('/login');
  let submitted = false;
  page.on('request', r => { if (r.url().endsWith('/api/auth/login')) submitted = true; });
  await page.locator('form button[type="submit"]').click();
  await expect(page.locator('#email-error')).toBeVisible();
  expect(submitted).toBe(false);
});
test('30 login preserves password input masking', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('input[name="password"]')).toHaveAttribute('type', 'password');
});
test('31 registration exposes consent before account creation', async ({ page }) => {
  await page.goto('/login?modo=registro');
  await expect(page.locator('#full_name')).toBeVisible();
  await expect(page.locator('#eligibility')).not.toBeChecked();
  await expect(page.locator('#legal')).not.toBeChecked();
});
test('32 pricing cancellation is visible and makes no payment request', async ({ page }) => {
  let charged = false;
  page.on('request', r => { if (r.method() === 'POST' && r.url().includes('/api/stripe/')) charged = true; });
  await page.goto('/pricing?checkout=cancelled');
  await expect(page.getByRole('status').filter({ hasText: 'Pago cancelado' })).toBeVisible();
  expect(charged).toBe(false);
});
test('33 pricing states MXN and pending technical add-ons', async ({ page }) => {
  await page.goto('/pricing');
  await expect(page.locator('.technical-commercial-section')).toContainText('MXN');
  await expect(page.locator('.technical-commercial-section')).toContainText('aún no se pueden contratar');
  await expect(page.locator('.technical-commercial-section form')).toHaveCount(0);
  await expect(page.locator('.public-plans')).toContainText('$12.70 USD');
  await expect(page.locator('.public-plans')).toContainText('$35.66 USD');
  await expect(page.getByRole('link', { name: 'Elegir USD', exact: true })).toHaveCount(0);
});
test('34 home applies browser security headers', async ({ page }) => {
  const response = await page.goto('/');
  for (const key of ['content-security-policy', 'x-content-type-options', 'referrer-policy']) expect(response.headers()[key]).toBeTruthy();
});
test('35 mobile menu closes with Escape and restores focus', async ({ page }, info) => {
  await page.goto('/');
  // Also exercise the mobile layout on the desktop project.
  if (info.project.name === 'desktop') await page.setViewportSize({ width: 390, height: 844 });
  const menu = page.locator('.public-mobile-menu');
  const toggle = menu.locator('summary');
  await toggle.click();
  await expect(menu).toHaveAttribute('open', '');
  await toggle.press('Escape');
  await expect(menu).not.toHaveAttribute('open', '');
  await expect(toggle).toBeFocused();
});

test('36 Android development metrics stay readable in all three public perspectives', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/');
  const views = page.locator('#ejemplos-desarrollo .development-view');
  await expect(views).toHaveCount(3);

  for (let index = 0; index < 3; index++) {
    const view = views.nth(index);
    await view.evaluate(element => { element.open = true; });
    const stats = view.locator('.development-stats');
    await expect(stats.locator(':scope > div')).toHaveCount(3);
    const boxes = await stats.evaluate(element => [...element.children].map(card => {
      const rect = card.getBoundingClientRect();
      const value = card.querySelector('strong').getBoundingClientRect();
      const label = card.querySelector('span').getBoundingClientRect();
      return {
        card: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, height: rect.height },
        value: { right: value.right },
        label: { left: label.left, right: label.right, width: label.width }
      };
    }));
    for (const box of boxes) {
      expect(box.card.height).toBeLessThan(150);
      expect(box.label.left).toBeGreaterThanOrEqual(box.value.right - 1);
      expect(box.label.right).toBeLessThanOrEqual(box.card.right + 1);
      expect(box.label.width).toBeGreaterThan(70);
    }
    expect(boxes[0].card.bottom).toBeLessThanOrEqual(boxes[1].card.top + 1);
    expect(boxes[1].card.bottom).toBeLessThanOrEqual(boxes[2].card.top + 1);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('37 news mobile hero and footer social links fit without clipping on Android', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const response = await page.goto('/news');
  expect(response.status()).toBe(200);

  const hero = page.locator('.public-news .editorial-hero');
  await expect(hero.getByRole('heading', { level: 1 })).toBeVisible();
  const actionLinks = hero.locator('.public-actions a');
  await expect(actionLinks).toHaveCount(2);
  const buttonsFit = await actionLinks.evaluateAll(links => {
    const heroRect = links[0].closest('.editorial-hero').getBoundingClientRect();
    return links.every(link => {
      const rect = link.getBoundingClientRect();
      return rect.width >= 160 && rect.left >= heroRect.left &&
        rect.right <= heroRect.right + 1;
    });
  });
  expect(buttonsFit).toBe(true);

  const footerSocial = page.locator('.public-footer-social nav a');
  await expect(footerSocial).toHaveCount(4);
  const cards = await footerSocial.evaluateAll(links => links.map(link => {
    const rect = link.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, left: rect.left,
      right: rect.right, width: rect.width,
      logo: Boolean(link.querySelector('svg path')) };
  }));
  for (const card of cards) {
    expect(card.width).toBeGreaterThan(160);
    expect(card.logo).toBe(true);
    expect(card.left).toBeGreaterThanOrEqual(0);
    expect(card.right).toBeLessThanOrEqual(361);
  }
  for (let index = 1; index < cards.length; index++) {
    expect(cards[index].top).toBeGreaterThanOrEqual(cards[index - 1].bottom);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('38 desktop homepage title and preview remain readable beneath a compact public header', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const result = await page.evaluate(() => {
    const header = document.querySelector('.public-header');
    const hero = document.querySelector('.public-home .public-hero');
    const heading = hero?.querySelector('h1');
    const para = hero?.querySelector('div>p:not(.public-eyebrow)');
    if (!header || !hero || !heading || !para) return null;
    return {
      headerHeight: header.getBoundingClientRect().height,
      headerBottom: header.getBoundingClientRect().bottom,
      heroTop: hero.getBoundingClientRect().top,
      titleColor: getComputedStyle(heading).color,
      paragraphColor: getComputedStyle(para).color,
      titleOpacity: getComputedStyle(heading).opacity,
      paragraphOpacity: getComputedStyle(para).opacity,
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
    };
  });
  expect(result).toBeTruthy();
  expect(result.headerHeight).toBeLessThan(195);
  expect(result.heroTop).toBeGreaterThanOrEqual(result.headerBottom - 3);
  expect(result.titleOpacity).toBe('1');
  expect(result.paragraphOpacity).toBe('1');
  expect(result.titleColor).toBe(result.paragraphColor);
  expect(result.pageWidth).toBeLessThanOrEqual(result.viewportWidth + 1);
});


test('39 first tap in public mobile menu navigates without a second click', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const menu = page.locator('details.public-mobile-menu');
  const toggle = menu.locator(':scope > summary');
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(menu).toHaveAttribute('open', '');
  const plans = menu.locator('a[href="/planes"]');
  await expect(plans).toBeVisible();
  await plans.click(); // One real click through the deployed navigation component.
  await expect(page).toHaveURL(/\/planes(?:\?|$)/);
  await expect(page.locator('html')).not.toHaveAttribute('data-nav-pending', 'true');
});
