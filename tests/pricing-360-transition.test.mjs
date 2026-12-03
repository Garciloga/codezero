import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {legacyNewSeatCheckoutPaused} from '../lib/commercial/pricing-transition.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const catalog=JSON.parse(read('lib/commercial/pricing-360-v2.json'));
test('new enterprise direction is separate from billing and correctly priced',()=>{
 assert.equal(catalog.checkoutEnabled,false);
 assert.equal(catalog.grantsEntitlements,false);
 assert.equal(catalog.taxIncluded,false);
 assert.deepEqual(catalog.plans.map(p=>p.annualMonthlyCents),[0,4720,7920,11920,15920]);
 assert.deepEqual(catalog.plans.map(p=>p.monthlyCents),[0,5900,9900,14900,19900]);
 assert.equal(catalog.plans[0].maxSeats,5);
 for(const p of catalog.plans.slice(1)){
  assert.equal(p.minSeats,5);
  assert.equal(p.annualMonthlyCents*5,p.monthlyCents*4);
 }
 assert.equal(catalog.plans[4].customQuote,true);
});
test('public enterprise acquisition does not promote the superseded seat offer',()=>{
 for(const path of ['app/(public)/planes/page.tsx','app/(public)/pricing/page.tsx','app/(public)/companies/page.tsx']){
  const source=read(path);
  assert.doesNotMatch(source,/href="\/teams\/seats"|Enterprise Base desde \$40/);
  assert.match(source,/Solicitar una propuesta comercial|<PublicBusinessPricing\s*\/>/);
 }
 const guide=read('lib/usage-guides/admin.ts');
 assert.doesNotMatch(guide,/entra en «Contratar Enterprise Base»/);
});

test('legacy live seat acquisition has both UI and server guards',()=>{
 const ui=read('app/teams/seats/page.tsx');
 const api=read('app/api/stripe/seats/route.ts');
 assert.match(ui,/legacyNewSeatCheckoutPaused\(\)/);
 assert.match(ui,/!order\?\.organization_id/);
 assert.match(api,/legacyNewSeatCheckoutPaused\(\)/);
 assert.match(api,/!existingCompany\?\.organization_id/);
 assert.ok(api.indexOf('LEGACY_NEW_SEAT_CHECKOUT_PAUSED')<api.indexOf('stripe.checkout.sessions.create'));
});

test('public pages use the canonical MXN prices with a quote-only call to action',()=>{
 const priceCards=read('app/components/public-business-pricing.tsx');
 assert.match(priceCards,/pricing-360-v2\.json/);
 for(const field of ['monthlyCents','annualMonthlyCents','annualDiscountPercent','customQuote'])
  assert.ok(priceCards.includes(field));
 assert.match(priceCards,/href="\/contact"/);
 assert.doesNotMatch(priceCards,/\/api\/stripe|\/checkout|\/teams\/seats/);
 for(const path of ['app/(public)/planes/page.tsx','app/(public)/pricing/page.tsx'])
  assert.match(read(path),/<PublicBusinessPricing\s*\/>/);
 assert.match(read('app/(public)/companies/page.tsx'),/\/planes#planes-empresariales/);
 assert.match(read('lib/usage-guides/admin.ts'),/Planes empresariales Garciloga 360°/);
});

test('new legacy acquisition requires a recognized Test credential outside production', () => {
 for (const key of [undefined, 'invalid', 'pk_test_example', 'sk_live_example', 'rk_live_example', 'sk_test_', 'sk_test_example\n']) {
  assert.equal(legacyNewSeatCheckoutPaused({ VERCEL_ENV: 'preview', STRIPE_SECRET_KEY: key }), true);
 }
 for (const key of ['sk_test_example', 'rk_test_example']) {
  assert.equal(legacyNewSeatCheckoutPaused({ VERCEL_ENV: 'preview', STRIPE_SECRET_KEY: key }), false);
  assert.equal(legacyNewSeatCheckoutPaused({ VERCEL_ENV: 'production', STRIPE_SECRET_KEY: key }), true);
 }
});
