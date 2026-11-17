import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Enterprise Base per-seat self-service reuses the previously owner-approved Stripe SKU',()=>{
 const page=read('app/teams/seats/page.tsx');
 const form=read('app/teams/seats/purchase.tsx');
 const route=read('app/api/stripe/seats/route.ts');
 assert.match(page,/GARCILOGA_ENTERPRISE_BASE_DIRECT_UPGRADE==='1'/);
 assert.match(page,/!profile.stripe_subscription_id/);
 assert.match(page,/ENTERPRISE_BASE_MONTHLY_CENTS/);
 assert.match(form,/Enterprise Base/);
 assert.match(form,/billingCurrency==='mxn'\|\|p.name!=='enterprise'/);
 assert.match(route,/!\['starter','pro','enterprise'\]\.includes\(plan\)/);
 assert.match(route,/!workspaceProductionEnabled\(\)/);
 assert.match(route,/!process\.env\.STRIPE_SECRET_KEY\?\.startsWith\('sk_live_'\)/);
 assert.match(route,/profile.stripe_subscription_id/);
 assert.match(route,/ENTERPRISE_MODULAR_LIVE_PRODUCT_ID/);
 assert.match(route,/price\.livemode/);
 assert.match(route,/price\.tax_behavior!=='exclusive'/);
 assert.match(route,/ENTERPRISE_PRICE_NOT_APPROVED/);
 assert.match(route,/if\(discountEnabled&&!enterprise\)/);
 assert.match(route,/automatic_tax:\{enabled:true\}/);
 assert.match(route,/tax_id_collection:\{enabled:true\}/);
 assert.match(route,/billing_address_collection:'required'/);
 assert.match(route,/validSeatQuantity\(seats\)/);
 assert.match(route,/payment_authorization/);
 assert.match(route,/terms_accepted/);
});

test('Plans page only advertises the released Enterprise Base price, not premium bundle checkout',()=>{
 const page=read('app/(public)/planes/page.tsx');
 const guide=read('lib/usage-guides/admin.ts');
 assert.match(page,/Contratar Enterprise Base/);
 assert.match(page,/módulos y bundles adicionales requieren una propuesta independiente/);
 assert.match(guide,/¿Cómo contrato Enterprise Base con cinco empleados\?/);
 assert.doesNotMatch(page,/Enterprise Modular disponible para compra inmediata/);
});
