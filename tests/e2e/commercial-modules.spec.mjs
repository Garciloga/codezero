import { test, expect } from '@playwright/test';
// Fronteras de la contratación modular: catálogo público sin secretos, sin acceso anónimo,
// sin acceso cross-origin, y sin checkout cuando la bandera o Test Mode no están habilitados.
const ORG = '00000000-0000-4000-8000-000000000001';
test('catálogo público: precios aprobados, sin IDs de Stripe ni datos de clientes', async ({ request }) => {
  const r = await request.get('/api/commercial/catalog'); expect(r.status()).toBe(200);
  const body = await r.json(); const text = JSON.stringify(body);
  expect(text).not.toMatch(/price_|prod_|sk_|cus_|sub_|si_/);
  const byKey = Object.fromEntries(body.items.map(i => [i.key, i]));
  expect(byKey.plan_pro.priceCents).toBe(69900);
  expect(byKey.talent_growth.flow).toBe('legacy:talent-finance');
  expect(byKey.route_qa.availableNow).toBe(false);
  expect(byKey.plan_enterprise.priceCents).toBeNull();
});
test('derechos: anónimo rechazado y organización inválida rechazada', async ({ request }) => {
  expect((await request.get(`/api/commercial/entitlements?organization=${ORG}`)).status()).toBe(401);
  expect((await request.get('/api/commercial/entitlements?organization=x')).status()).toBe(400);
});
for (const path of ['/api/commercial/checkout', '/api/commercial/change', '/api/commercial/seats']) {
  test(`${path}: cross-origin o anónimo nunca procede`, async ({ request, baseURL }) => {
    const data = { organizationId: ORG, selection: [{ key: 'ai_tutor', quantity: 1 }], target: [], userId: ORG, entitlement: 'technical_teams', action: 'assign' };
    const evil = await request.post(path, { data, headers: { origin: 'https://evil.example' } });
    expect([403, 404]).toContain(evil.status());
    const anon = await request.post(path, { data, headers: { origin: new URL(baseURL).origin } });
    expect([401, 404]).toContain(anon.status());
  });
}
test('cron de expiración exige secreto', async ({ request }) => {
  expect((await request.get('/api/cron/commercial-expiry')).status()).toBe(401);
  expect((await request.get('/api/cron/commercial-expiry', { headers: { authorization: 'Bearer wrong' } })).status()).toBe(401);
});
