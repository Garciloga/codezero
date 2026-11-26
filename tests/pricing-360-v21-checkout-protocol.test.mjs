import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkoutParameters,confirmPaidTestInvoice,entitlementPreview} from '../lib/commercial/pricing-360-v21-checkout-protocol.mjs';
const cat=JSON.parse(readFileSync(new URL('../lib/commercial/pricing-360-v2.json',import.meta.url),'utf8'));
const env={"CODEZERO_ENVIRONMENT":"sandbox","CODEZERO_WORKSPACE_SANDBOX":"1","CODEZERO_SANDBOX_PROJECT_REF":"lfbviwinvgcydgcpfezp","NEXT_PUBLIC_SUPABASE_URL":"https://lfbviwinvgcydgcpfezp.supabase.co","VERCEL_ENV":"preview","GARCILOGA_PRICING_V2_QA":"1","GARCILOGA_PRICING_V21_TEST_CHECKOUT":"1","STRIPE_TEST_SECRET_KEY":"sk_test_fixture","NEXT_PUBLIC_APP_URL":"https://qa.example.invalid"},order={"id":"12345678-1234-1234-1234-123456789012","organizationId":"12345678-1234-1234-1234-123456789013","actorId":"12345678-1234-1234-1234-123456789012","requestKey":"12345678-1234-1234-1234-123456789012","catalogVersion":"2026-11-26-v2.1","status":"reserved","managerVerified":true,"internalOrganization":false,"legacyClear":true,"consentVerified":true,"plan":"360","interval":"year","unitAmountCents":143040,"seats":5,"customerId":"cus_fixture","priceId":"price_fixture","sessionId":"cs_test_fixture"},binding={"providerVerified":true,"livemode":false,"catalogVersion":"2026-11-26-v2.1","plan":"360","interval":"year","currency":"mxn","unitAmountCents":143040,"priceId":"price_fixture"},e={"signatureVerified":true,"providerReadback":true,"eventType":"invoice.paid","livemode":false,"invoiceLive":false,"subscriptionLive":false,"sessionLive":false,"eventId":"evt_fixture","invoiceId":"in_fixture","subscriptionId":"sub_fixture","sessionId":"cs_test_fixture","orderId":"12345678-1234-1234-1234-123456789012","organizationId":"12345678-1234-1234-1234-123456789013","catalogVersion":"2026-11-26-v2.1","plan":"360","customerId":"cus_fixture","scope":"garciloga_pricing_v2_1_test","invoiceStatus":"paid","subscriptionStatus":"active","currency":"mxn","lineCount":1,"priceId":"price_fixture","quantity":5,"interval":"year","unitAmountCents":143040,"baseCents":715200,"taxCents":114432,"amountPaidCents":829632,"outOfBand":false,"discountCents":0,"creditCents":0,"paymentSucceeded":true,"periodStart":1999999900,"periodEnd":2031536000},now=2000000000;
const co=(o=order,v=env,b=binding,origin=env.NEXT_PUBLIC_APP_URL)=>checkoutParameters(o,v,b,origin);
const paidOrder={...order,status:'session_bound'};
const pay=(patch={},o=paidOrder)=>confirmPaidTestInvoice(o,{...e,...patch},now);
test('checkout strictly test-only and exact order binding',()=>{
 assert.equal(co().params.line_items[0].quantity,5);assert.equal(co().liveCharge,false);assert.equal(co().params.automatic_tax.enabled,true);
 assert.equal(co().idempotencyKey,'gc-v21-qa-'+order.requestKey);
 for(const change of [{"STRIPE_TEST_SECRET_KEY":"sk_live_fixture"},{"VERCEL_ENV":"production"},{"GARCILOGA_PRICING_V21_TEST_CHECKOUT":"0"},{"CODEZERO_SANDBOX_PROJECT_REF":"other"}])assert.throws(()=>co(order,{...env,...change}),/QA_CHECKOUT_DISABLED/);
 for(const change of [{"legacyClear":false},{"internalOrganization":true},{"managerVerified":false},{"consentVerified":false},{"seats":4},{"catalogVersion":"2026-11-26-v2"}])assert.throws(()=>co({...order,...change}),/ORDER_NOT_ELIGIBLE|PRICE_NOT_VERIFIED/);
 assert.throws(()=>co(order,env,{...binding,providerVerified:false}),/PRICE_NOT_VERIFIED/);
 assert.throws(()=>co(order,env,binding,'https://evil.example.invalid'),/UNSAFE_ORIGIN/);
});
test('paid invoice exact provider binding, no entitlement activation',()=>{
 assert.equal(pay().status,'paid_pending_entitlements');assert.equal(pay().grantsEntitlements,false);
 for(const change of [{"signatureVerified":false},{"invoiceLive":true},{"eventType":"checkout.session.completed"},{"organizationId":"12345678-1234-1234-1234-123456789012"},{"priceId":"price_wrong"},{"quantity":6},{"currency":"usd"},{"amountPaidCents":1},{"paymentSucceeded":false},{"outOfBand":true},{"subscriptionStatus":"trialing"},{"periodEnd":1999999999},{"discountCents":1},{"sessionId":"cs_test_other"}])assert.throws(()=>pay(change),/UNVERIFIED_PAYMENT|ORDER_BINDING_MISMATCH|INVOICE_NOT_MATCHED|INVALID_PAID_PERIOD/);
 assert.equal(pay({}, {...paidOrder,paidThrough:e.periodEnd}).status,'stale_or_duplicate_period');
});
test('cumulative proposed modules only, no contract mutation',()=>{
 const r=entitlementPreview(cat,order,pay(),now);assert.ok(r.proposedModules.includes('prisma'));assert.ok(!r.proposedModules.includes('inventory_office'));assert.equal(r.grantsEntitlements,false);
 assert.throws(()=>entitlementPreview(cat,order,{...pay(),organizationId:order.id},now),/ENTITLEMENT_EVIDENCE_REQUIRED/);
});
