import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const server=read('lib/enterprise-stripe-test-checkout-server.ts');
const route=read('app/api/enterprise-modular/test-checkout/route.ts');
const page=read('app/teams/[organizationId]/cotizador-modular/page.tsx');
const ui=read('app/teams/[organizationId]/cotizador-modular/test-checkout-button.tsx');
const customer=read('app/teams/[organizationId]/cotizador-modular/customer-quote-controls.tsx');

test('real money and production remain fail-closed when sandbox or Stripe Test flags missing',()=>{
 assert.match(server,/import 'server-only'/);
 assert.match(server,/enterpriseQuoteCustomerActionsEnabled\(env\)/);
 assert.match(server,/GARCILOGA_ENTERPRISE_STRIPE_TEST_SESSIONS==='1'/);
 assert.match(server,/GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICES_VERIFIED==='1'/);
 assert.match(server,/env\.STRIPE_TEST_SECRET_KEY\.startsWith\('sk_test_'\)/);
 assert.doesNotMatch(server,/process\.env\.STRIPE_SECRET_KEY\b|sk_live_|rk_live_/);
 assert.match(route,/if\(!enterpriseStripeTestCheckoutEnabled\(\)\)return fail\('TEST_CHECKOUT_DISABLED',404\)/);
});
test('checkout reads only approved, unexpired, tenant-verified immutable quotes',()=>{
 assert.match(server,/requireCustomerQuoteManager\(args\.organizationId\)/);
 assert.match(server,/ctx\.user\.id!==args\.actorId/);
 assert.match(server,/readCustomerQuote\(args\.organizationId,args\.quoteId\)/);
 assert.match(server,/quote\.state!=='owner_approved'/);
 assert.match(server,/quote\.revision!==args\.expectedRevision/);
 assert.match(server,/Date\.parse\(quote\.expiresAt\)<=Date\.now\(\)/);
 assert.match(server,/validateEnterpriseStripeTestPrice\(/);
 assert.match(server,/plan\.expectedAnnualTotalCents!==quote\.annualPrepayCents/);
});
test('Stripe checkout is explicitly TEST annual subscription with safe redirect and idempotency',()=>{
 assert.match(server,/new Stripe\(key!\)/);
 assert.match(server,/assertStripeTestOnly\(key\)/);
 assert.match(server,/createHash\('sha256'\)/);
 assert.match(server,/idempotencyKey/);
 assert.match(server,/stripe\.checkout\.sessions\.create\(/);
 assert.match(server,/mode:'subscription'/);
 assert.match(server,/line_items:\[\{price:plan\.priceId,quantity:plan\.quantity\}\]/);
 assert.match(server,/success_url:redirectBase/);
 assert.match(server,/session\.livemode/);
 assert.match(server,/https:\/\/checkout\.stripe\.com\//);
 assert.match(server,/grantsEntitlements:false/);
 assert.doesNotMatch(server,/recompute_entitlements|organization_module_entitlements|organization_module_subscriptions|syncCommercialEvent/);
});
test('checkout API requires verified session, CSRF, throttling, agreement and no-store',()=>{
 assert.match(route,/trustedWorkspaceMutation\(req\)/);
 assert.match(route,/email_confirmed_at/);
 assert.match(route,/boundedForm\(req,4096\)/);
 assert.match(route,/I_AUTHORIZE_TEST_CARD_ONLY/);
 assert.match(route,/terms_accepted/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/RATE_LIMIT_UNAVAILABLE/);
 assert.match(route,/STRIPE_TEST_PRICE_NOT_READY/);
 assert.match(route,/createsLiveCharge:false,grantsEntitlements:false/);
 assert.match(route,/private, no-store/);
});
test('Stripe test button is only visible with server gate and quote owner approval',()=>{
 assert.match(page,/testCheckoutEnabled=\{enterpriseStripeTestCheckoutEnabled\(\)\}/);
 assert.match(customer,/testCheckoutEnabled&&draft\?\.state==='owner_approved'/);
 assert.match(ui,/I_AUTHORIZE_TEST_CARD_ONLY/);
 assert.match(ui,/crypto\.randomUUID\(\)/);
 assert.match(ui,/attempt\.current\?\.key!==key/);
 assert.match(ui,/window\.location\.assign\(data\.url\)/);
 assert.match(ui,/https:\/\/checkout\.stripe\.com\//);
 assert.doesNotMatch(ui,/sk_test_|sk_live_|STRIPE_SECRET_KEY/);
});
