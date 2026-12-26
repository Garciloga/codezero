import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const service=read('lib/enterprise-test-seat-amendment-preview-server.ts');
const route=read('app/api/enterprise-modular/test-seat-preview/route.ts');
const page=read('app/teams/[organizationId]/cotizador-modular/page.tsx');
const quote=read('app/teams/[organizationId]/cotizador-modular/quote-client.tsx');
const customer=read('app/teams/[organizationId]/cotizador-modular/customer-quote-controls.tsx');
const component=read('app/teams/[organizationId]/cotizador-modular/test-seat-preview-controls.tsx');

test('Stripe TEST seat estimator requires sandbox, a verified manager and exact tenant',()=>{
 assert.match(service,/import 'server-only'/);
 assert.match(service,/enterpriseStripeTestCheckoutEnabled\(env\)/);
 assert.match(service,/GARCILOGA_ENTERPRISE_TEST_SEAT_PREVIEW==='1'/);
 assert.match(service,/requireCustomerQuoteManager\(args\.organizationId\)/);
 assert.match(service,/ctx\.user\.id!==args\.actorId/);
 assert.match(service,/intent\.organizationId!==args\.organizationId/);
 assert.match(service,/intent\.quoteId!==args\.quoteId/);
 assert.match(service,/sub\.metadata\?\.organization_id!==args\.organizationId/);
 assert.match(service,/sub\.metadata\?\.quote_id!==args\.quoteId/);
});
test('receipt must be a signed, stored paid TEST invoice before any prorated preview',()=>{
 assert.match(service,/enterprise_modular_test_payment_receipts/);
 assert.match(service,/\.eq\('organization_id',args\.organizationId\)/);
 assert.match(service,/\.eq\('quote_id',args\.quoteId\)/);
 assert.match(service,/\.eq\('stripe_subscription_id',subId\)/);
 assert.match(service,/\.in\('evidence_kind',\['paid_test','renewal_paid_test'\]\)/);
 assert.match(service,/TEST_SEAT_PREVIEW_PAID_RECEIPT_REQUIRED/);
 assert.match(service,/sub\.status!=='active'/);
 assert.match(service,/sub\.cancel_at_period_end/);
 assert.match(service,/item\.price\.id!==intent\.priceId/);
});
test('stripe quote preview only, never subscription mutation, refunds or live entitlements',()=>{
 assert.match(service,/stripe\.invoices\.createPreview\(/);
 assert.match(service,/proration_behavior:'always_invoice'/);
 assert.match(service,/preview\.livemode/);
 assert.match(service,/providerProrationCents/);
 assert.match(service,/executesBilling:false,grantsEntitlements:false/);
 assert.doesNotMatch(service,/subscriptions\.update\(|subscriptions\.create\(|refunds\.create\(|commercial_apply_stripe_item|organization_module_entitlements|STRIPE_SECRET_KEY\b/);
});
test('session-safe recovery only accepts unique Checkout for same quote and manager',()=>{
 assert.match(service,/\.eq\('created_by',args\.actorId\)/);
 assert.match(service,/\.not\('checkout_session_id','is',null\)/);
 assert.match(service,/matches\.length!==1/);
 assert.match(service,/TEST_SEAT_PREVIEW_INTENT_AMBIGUOUS/);
});
test('route is CSRF-protected, authenticated, rate-limited, no-store and accepts no extra form rows',()=>{
 assert.match(route,/trustedWorkspaceMutation\(req\)/);
 assert.match(route,/email_confirmed_at/);
 assert.match(route,/boundedForm\(req,4096\)/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/form\.getAll\(k\)\.length!==1/);
 assert.match(route,/no-store/);
 assert.match(route,/status:|return fail\(409/);
});
test('customer-facing estimate remains gated and never claims to charge or unlock paid rights',()=>{
 assert.match(page,/enterpriseTestSeatPreviewEnabled\(\)/);
 assert.match(quote,/testSeatPreviewEnabled=\{testSeatPreviewEnabled\}/);
 assert.match(customer,/testSeatPreviewEnabled&&draft\?\.state==='owner_approved'/);
 assert.match(component,/test-seat-preview/);
 assert.match(component,/executesBilling!==false/);
 assert.match(component,/grantsEntitlements!==false/);
 assert.match(component,/No modifica el contrato ni realiza cargos/);
});
