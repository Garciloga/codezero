import test from 'node:test';
import assert from 'node:assert/strict';
import {assessLegacyBillingCollision} from '../lib/enterprise-modular-legacy-collision.ts';
import {verifyAnnualTestInvoice,requireFiscalLaunchApproval} from '../lib/enterprise-modular-tax-policy.ts';
import {classifyEnterpriseTestLifecycle} from '../lib/enterprise-modular-test-lifecycle.ts';
import {requireVerifiedTestCancellationTerm} from '../lib/enterprise-modular-contract-amendments.ts';
import {inspectEnterpriseActivationPreflight} from '../lib/enterprise-modular-activation-readiness.ts';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const now=Date.parse('2026-11-05T12:00:00Z');
const empty={contract:null,subscriptions:[],seatOrders:[],entitlements:[]};
const contract={active:true,validUntil:'2027-11-05T12:00:00Z',seatLimit:8,planName:'enterprise'};
const invoice={
 currency:'mxn',expectedPretaxCents:480000,providerSubtotalCents:480000,
 providerTotalCents:480000,providerAmountPaidCents:480000,
 providerRemainingCents:0,providerTaxCents:0,automaticTaxStatus:'not_enabled',
 hasDiscounts:false,status:'paid'
};
const life=(eventType,overrides={})=>({
 eventType,subscriptionStatus:'active',cancelAtPeriodEnd:false,
 currentPeriodEndEpochSec:1800000000,invoiceBillingReason:null,
 invoicePaid:false,eventCreatedEpochSec:1793880000,...overrides
});

test('a clean organization may proceed to TEST price verification without granting access',()=>{
 const decision=assessLegacyBillingCollision(empty,now);
 assert.equal(decision.permitted,true);
 assert.equal(decision.grantsEntitlements,false);
 assert.equal(decision.changesExistingContract,false);
});
test('an active legacy company contract blocks a new annual checkout',()=>{
 const r=assessLegacyBillingCollision({...empty,contract},now);
 assert.equal(r.permitted,false);
 assert.ok(r.reasons.includes('ACTIVE_LEGACY_CONTRACT'));
});
test('past due, incomplete and canceled subscriptions still paid through period are protected',()=>{
 for(const status of ['active','past_due','trialing','incomplete','unpaid','unknown']){
  const r=assessLegacyBillingCollision({...empty,subscriptions:[{
   source:'stripe',status,livemode:true,currentPeriodEnd:'2027-01-01T00:00:00Z'
  }]},now);
  assert.equal(r.permitted,false,status);
 }
 assert.equal(assessLegacyBillingCollision({...empty,subscriptions:[{
  source:'stripe',status:'canceled',livemode:true,currentPeriodEnd:'2026-10-01T00:00:00Z'
 }]},now).permitted,true);
});
test('pending seat orders, duplicate Stripe subscriptions and paid entitlements block re-selling',()=>{
 assert.equal(assessLegacyBillingCollision({...empty,seatOrders:[{status:'pending',stripeSubscriptionId:null}]},now).permitted,false);
 assert.equal(assessLegacyBillingCollision({...empty,seatOrders:[{status:'canceled',stripeSubscriptionId:'sub_old'}]},now).permitted,false);
 assert.equal(assessLegacyBillingCollision({...empty,entitlements:[{
  entitlementKey:'plan_pro',active:true,validUntil:'2027-01-01T00:00:00Z',sources:['contract']
 }]},now).permitted,false);
});
test('invalid legacy evidence fails closed',()=>{
 assert.throws(()=>assessLegacyBillingCollision({...empty,contract:{...contract,validUntil:'invalid'}},now),/LEGACY_DATE_INVALID/);
});
test('a TEST invoice requires the exact pre-tax sum and full paid total',()=>{
 const r=verifyAnnualTestInvoice(invoice);
 assert.equal(r.totalCents,480000);
 assert.equal(r.grantsEntitlements,false);
 assert.deepEqual(verifyAnnualTestInvoice({...invoice,providerTaxCents:76800,
  providerTotalCents:556800,providerAmountPaidCents:556800,automaticTaxStatus:'complete'}),
 {pretaxCents:480000,taxCents:76800,totalCents:556800,currency:'mxn',
  paidTestEvidence:true,grantsEntitlements:false});
});
test('a tax mismatch, discounts, unpaid total, missing provider tax confirmation fail closed',()=>{
 assert.throws(()=>verifyAnnualTestInvoice({...invoice,providerSubtotalCents:470000}),/ANNUAL_INVOICE_SUBTOTAL_MISMATCH/);
 assert.throws(()=>verifyAnnualTestInvoice({...invoice,hasDiscounts:true}),/UNAPPROVED_TAX_DISCOUNT/);
 assert.throws(()=>verifyAnnualTestInvoice({...invoice,providerTaxCents:100,
  providerTotalCents:480100,providerAmountPaidCents:480100}),/ANNUAL_INVOICE_TAX_NOT_VERIFIED/);
 assert.throws(()=>verifyAnnualTestInvoice({...invoice,providerAmountPaidCents:100}),/ANNUAL_INVOICE_NOT_FULLY_PAID/);
 assert.throws(()=>verifyAnnualTestInvoice({...invoice,providerTotalCents:480001}),/ANNUAL_INVOICE_TAX_TOTAL_MISMATCH/);
});
test('tax approval for Live is separate from successful Test invoice',()=>{
 assert.throws(()=>requireFiscalLaunchApproval({
  ownerApprovedPricing:true,verifiedTaxRegistration:false,verifiedInvoicePolicy:true,
  reviewedMexicanFiscalObligations:true
 }),/FISCAL_LAUNCH_NOT_APPROVED/);
 assert.doesNotThrow(()=>requireFiscalLaunchApproval({
  ownerApprovedPricing:true,verifiedTaxRegistration:true,verifiedInvoicePolicy:true,
  reviewedMexicanFiscalObligations:true
 }));
});
test('annual renewal is evidence only; failed payment, cancellation and reversal never grant rights',()=>{
 const initial=classifyEnterpriseTestLifecycle(life('invoice.paid',{
  invoicePaid:true,invoiceBillingReason:'subscription_create'
 }));
 const renewal=classifyEnterpriseTestLifecycle(life('invoice.paid',{
  invoicePaid:true,invoiceBillingReason:'subscription_cycle'
 }));
 const failed=classifyEnterpriseTestLifecycle(life('invoice.payment_failed'));
 const scheduled=classifyEnterpriseTestLifecycle(life('customer.subscription.updated',{cancelAtPeriodEnd:true}));
 const reversed=classifyEnterpriseTestLifecycle(life('customer.subscription.updated'));
 const canceled=classifyEnterpriseTestLifecycle(life('customer.subscription.deleted',{subscriptionStatus:'canceled'}));
 assert.deepEqual([initial.kind,renewal.kind,failed.kind,scheduled.kind,reversed.kind,canceled.kind],
 ['initial_paid_test','annual_renewal_paid_test','payment_failed_test',
  'cancellation_scheduled_test','cancellation_reversed_test','canceled_test']);
 for(const x of [initial,renewal,failed,scheduled,reversed,canceled]){
  assert.equal(x.grantsEntitlements,false);
  assert.equal(x.revokesEntitlements,false);
 }
});
test('out-of-catalog billing and invalid signed state demand review or denial',()=>{
 assert.equal(classifyEnterpriseTestLifecycle(life('invoice.paid',{
  invoicePaid:true,invoiceBillingReason:'subscription_update'
 })).kind,null);
 assert.throws(()=>classifyEnterpriseTestLifecycle(life('customer.subscription.deleted')),/LIFECYCLE_DELETE_STATUS_MISMATCH/);
 assert.throws(()=>classifyEnterpriseTestLifecycle(life('invoice.paid')),/LIFECYCLE_UNPAID_INVOICE/);
});
test('commercial route uses read-only double-charge audit and no direct legacy contract writes',()=>{
 const checkout=read('lib/enterprise-stripe-test-checkout-server.ts');
 const audit=read('lib/enterprise-modular-legacy-audit-server.ts');
 assert.match(checkout,/requireEnterpriseNoLegacyDoubleCharge\(args\.organizationId\)/);
 assert.match(audit,/\.eq\('organization_id',organizationId\)/);
 assert.match(audit,/LEGACY_BILLING_AUDIT_UNAVAILABLE/);
 assert.match(audit,/free_organization_id\.eq\./);
 assert.doesNotMatch(audit,/\.update\(|\.upsert\(|\.insert\(|subscriptions\.create/);
});

test('only a verified customer manager may schedule TEST cancellation at period end',()=>{
 const service=read('lib/enterprise-test-cancellation-server.ts');
 const route=read('app/api/enterprise-modular/test-cancellation/route.ts');
 assert.match(service,/enterpriseStripeTestCheckoutEnabled\(env\)/);
 assert.match(service,/GARCILOGA_ENTERPRISE_TEST_CANCELLATIONS==='1'/);
 assert.match(service,/requireCustomerQuoteManager\(args\.organizationId\)/);
 assert.match(service,/readEnterpriseTestIntent\(args\.requestKey\)/);
 assert.match(service,/sub\.metadata\?\.organization_id!==args\.organizationId/);
 assert.match(service,/sub\.status!=='active'/);
 assert.match(service,/cancel_at_period_end:true/);
 assert.match(service,/idempotencyKey/);
 assert.match(route,/trustedWorkspaceMutation\(req\)/);
 assert.match(route,/I_CONFIRM_TEST_CANCELLATION_AT_PERIOD_END/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/email_confirmed_at/);
 assert.doesNotMatch(service,/STRIPE_SECRET_KEY\b|sk_live_|subscriptions\.cancel\(|refunds\.create|organization_module_entitlements|commercial_apply_stripe_item/);
});
test('QA ledger accepts repeated failed payments, renewal and cancellation observations without access writes',()=>{
 const sql=read('docs/commercial/sql/ENTERPRISE_TEST_LIFECYCLE_QA_ONLY_20261105.sql');
 const webhook=read('lib/enterprise-test-webhook-server.ts');
 assert.match(sql,/cancellation_scheduled_test/);
 assert.match(sql,/renewal_paid_test/);
 assert.match(sql,/invoice\.payment_failed/);
 assert.match(sql,/evidence_kind IN \('paid_test','renewal_paid_test'\)/);
 assert.match(webhook,/classifyEnterpriseTestLifecycle\(/);
 assert.match(webhook,/verifyAnnualTestInvoice\(/);
 assert.match(webhook,/TEST_EVENT_SUBSCRIPTION_EVENT_STALE|TEST_SUBSCRIPTION_EVENT_STALE/);
 assert.match(webhook,/grantsEntitlements:false/);
 assert.doesNotMatch(webhook,/commercial_apply_stripe_item|organization_module_entitlements|set_company_contract/);
});

test('activation readiness never grants rights from a TEST receipt or unverified feature mapping',()=>{
 const result=inspectEnterpriseActivationPreflight({
  moduleKeys:['workforce_pro','finance_pro','nara_copilot'],
  hasVerifiedLivePayment:false,fiscalPolicyApproved:false,
  legacyMigrationReviewed:false,productionCatalogCertified:false
 });
 assert.equal(result.readyForEntitlements,false);
 assert.equal(result.grantsEntitlements,false);
 assert.equal(result.requiresOwnerFinalApproval,true);
 assert.ok(result.blockers.includes('NO_VERIFIED_LIVE_PAYMENT'));
 assert.ok(result.blockers.includes('MODULE_NOT_CERTIFIED:finance_pro'));
 assert.ok(result.blockers.includes('PROVISIONING_WRITE_PATH_NOT_IMPLEMENTED'));
 assert.throws(()=>inspectEnterpriseActivationPreflight({
  moduleKeys:['fake_module'],hasVerifiedLivePayment:true,
  fiscalPolicyApproved:true,legacyMigrationReviewed:true,
  productionCatalogCertified:true
 }),/ENTITLEMENT_MODULE_UNRECOGNIZED/);
});
test('owner quote dossier shows module readiness blockers, no grant controls',()=>{
 const page=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 assert.match(page,/inspectEnterpriseActivationPreflight\(/);
 assert.match(page,/Activación sigue deshabilitada|activación sigue deshabilitada/);
 assert.doesNotMatch(page,/\.rpc\('commercial_apply_stripe_item'\)|\.insert\('organization_module_entitlements'/);
});

test('Stripe Tax preview is explicitly QA-only and requires a verified registration',()=>{
 const checkout=read('lib/enterprise-stripe-test-checkout-server.ts');
 assert.match(checkout,/GARCILOGA_ENTERPRISE_STRIPE_TEST_AUTOMATIC_TAX==='1'/);
 assert.match(checkout,/GARCILOGA_ENTERPRISE_TAX_REGISTRATION_VERIFIED==='1'/);
 assert.match(checkout,/automatic_tax:\{enabled:true\}/);
 assert.match(checkout,/billing_address_collection:'required'/);
 assert.match(checkout,/enterpriseStripeTestCheckoutEnabled\(\)/);
});

test('Stripe TEST cancellation is eligible only for the current verified paid annual term',()=>{
 const args={
  subscriptionStatus:'active',cancelAtPeriodEnd:false,
  currentPeriodEndEpochMs:Date.parse('2027-11-05T12:00:00Z'),
  verifiedPaidThroughEpochMs:Date.parse('2027-11-05T12:00:00Z'),
  nowEpochMs:now
 };
 assert.equal(requireVerifiedTestCancellationTerm(args),'can_schedule');
 assert.equal(requireVerifiedTestCancellationTerm({...args,cancelAtPeriodEnd:true}),'already_scheduled');
 assert.throws(()=>requireVerifiedTestCancellationTerm({...args,verifiedPaidThroughEpochMs:null}),
  /TEST_CANCELLATION_PAID_TERM_REQUIRED/);
 assert.throws(()=>requireVerifiedTestCancellationTerm({...args,
  verifiedPaidThroughEpochMs:Date.parse('2026-12-05T12:00:00Z')}),
  /TEST_CANCELLATION_PAID_TERM_REQUIRED/);
 assert.throws(()=>requireVerifiedTestCancellationTerm({...args,subscriptionStatus:'past_due'}),
  /TEST_CANCELLATION_SUBSCRIPTION_NOT_ACTIVE/);
 assert.throws(()=>requireVerifiedTestCancellationTerm({...args,subscriptionStatus:'canceled',
  cancelAtPeriodEnd:true}),/TEST_CANCELLATION_SUBSCRIPTION_NOT_ACTIVE/);
 assert.throws(()=>requireVerifiedTestCancellationTerm({...args,nowEpochMs:args.currentPeriodEndEpochMs}),
  /TEST_CANCELLATION_PAID_PERIOD_EXPIRED/);
 assert.throws(()=>requireVerifiedTestCancellationTerm({...args,nowEpochMs:NaN}),
  /TEST_CANCELLATION_INVALID_TIME/);
});
test('TEST cancellation verifies immutable paid-term ownership, invoice term and QA-only scope',()=>{
 const service=read('lib/enterprise-test-cancellation-server.ts');
 const route=read('app/api/enterprise-modular/test-cancellation/route.ts');
 assert.match(service,/enterprise_modular_test_paid_terms/);
 assert.match(service,/requireVerifiedTestCancellationTerm\(/);
 for(const column of ['organization_id','quote_id','quote_revision',
  'checkout_session_id','stripe_subscription_id','stripe_price_id','seat_count']){
  assert.ok(service.includes(".eq('"+column+"'"),column);
 }
 assert.match(service,/\.in\('evidence_kind',\['paid_test','renewal_paid_test'\]\)/);
 assert.match(service,/\.gte\('paid_through'/);
 assert.match(service,/sub\.metadata\?\.quote_revision!==String\(intent\.quoteRevision\)/);
 assert.match(route,/TEST_CANCELLATION_REQUIRES_VERIFIED_PAID_TERM/);
 assert.doesNotMatch(service,/subscriptions\.cancel\(|refunds\.create\(|STRIPE_SECRET_KEY\b/);
});
