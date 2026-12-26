import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 previewEnterpriseSeatAmendment,
 requireVerifiedTestSeatAmendmentTerm,
 reviewEnterpriseSeatChangeReadiness
} from '../lib/enterprise-modular-contract-amendments.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const now=Date.parse('2026-11-05T12:00:00Z');
const end=Date.parse('2027-11-05T12:00:00Z');
const term={
 organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6048',
 stripeSubscriptionId:'sub_annualtest',seatCount:5,
 paidThroughEpochMs:end,renewalAtEpochMs:end,
 currency:'mxn',billedInterval:'year'
};
const paid={
 subscriptionStatus:'active',cancelAtPeriodEnd:false,
 currentPeriodEndEpochMs:end,verifiedPaidThroughEpochMs:end,
 nowEpochMs:now
};
const options={
 currentPaidPeriodVerified:true,
 legacyContractsReconciled:false,
 managerConsentVerified:false,
 ownerApprovalVerified:false,
 providerPreviewCents:2500
};

test('TEST seat-change preview requires signed evidence covering the current period',()=>{
 assert.doesNotThrow(()=>requireVerifiedTestSeatAmendmentTerm(paid));
 assert.throws(()=>requireVerifiedTestSeatAmendmentTerm({
  ...paid,verifiedPaidThroughEpochMs:null
 }),/TEST_SEAT_CHANGE_CURRENT_PAID_TERM_REQUIRED/);
 assert.throws(()=>requireVerifiedTestSeatAmendmentTerm({
  ...paid,verifiedPaidThroughEpochMs:end-86400000
 }),/TEST_SEAT_CHANGE_CURRENT_PAID_TERM_REQUIRED/);
 assert.throws(()=>requireVerifiedTestSeatAmendmentTerm({
  ...paid,verifiedPaidThroughEpochMs:NaN
 }),/TEST_SEAT_CHANGE_CURRENT_PAID_TERM_REQUIRED/);
});
test('paused, canceled and scheduled cancellation cannot generate new seat amendments',()=>{
 for(const subscriptionStatus of ['past_due','canceled','paused','unpaid']){
  assert.throws(()=>requireVerifiedTestSeatAmendmentTerm({
   ...paid,subscriptionStatus
  }),/TEST_SEAT_CHANGE_INACTIVE_SUBSCRIPTION/);
 }
 assert.throws(()=>requireVerifiedTestSeatAmendmentTerm({
  ...paid,cancelAtPeriodEnd:true
 }),/TEST_SEAT_CHANGE_INACTIVE_SUBSCRIPTION/);
 assert.throws(()=>requireVerifiedTestSeatAmendmentTerm({
  ...paid,currentPeriodEndEpochMs:now
 }),/TEST_SEAT_CHANGE_PERIOD_INVALID/);
 assert.throws(()=>requireVerifiedTestSeatAmendmentTerm({
  ...paid,currentPeriodEndEpochMs:8640000000000001
 }),/TEST_SEAT_CHANGE_PERIOD_INVALID/);
});
test('increase preview requires fresh provider quote, consent, owner approval and invoice',()=>{
 const plan=previewEnterpriseSeatAmendment({term,targetSeatCount:9,nowEpochMs:now});
 const review=reviewEnterpriseSeatChangeReadiness({...options,plan});
 assert.equal(plan.kind,'increase');
 assert.equal(review.kind,'increase');
 assert.equal(review.currentSeats,5);
 assert.equal(review.requestedSeats,9);
 assert.equal(review.effectiveAt,'after_stripe_paid_confirmation');
 assert.equal(review.suggestedProrationCents,2500);
 assert.equal(review.requiresVerifiedInvoice,true);
 assert.equal(review.requiresContractReconciliation,true);
 assert.ok(review.blockers.includes('CUSTOMER_CONSENT_REQUIRED'));
 assert.ok(review.blockers.includes('OWNER_APPROVAL_REQUIRED'));
 assert.ok(review.blockers.includes('LEGACY_CONTRACT_RECONCILIATION_REQUIRED'));
 for(const field of ['createsOrder','mutatesSubscription','grantsEntitlements'])
  assert.equal(review[field],false);
});
test('even approvals do not create a Live order or grant access from a test preview',()=>{
 const plan=previewEnterpriseSeatAmendment({term,targetSeatCount:7,nowEpochMs:now});
 const r=reviewEnterpriseSeatChangeReadiness({
  ...options,plan,managerConsentVerified:true,ownerApprovalVerified:true,
  legacyContractsReconciled:true
 });
 assert.deepEqual(r.blockers,[]);
 assert.equal(r.createsOrder,false);
 assert.equal(r.mutatesSubscription,false);
 assert.equal(r.grantsEntitlements,false);
});
test('missing fresh proration cannot be represented as a verified amount',()=>{
 const plan=previewEnterpriseSeatAmendment({term,targetSeatCount:6,nowEpochMs:now});
 const r=reviewEnterpriseSeatChangeReadiness({...options,plan,providerPreviewCents:null});
 assert.ok(r.blockers.includes('FRESH_PROVIDER_PRORATION_REQUIRED'));
 for(const amount of [-1,NaN,Infinity,1.5])
  assert.throws(()=>reviewEnterpriseSeatChangeReadiness({
   ...options,plan,providerPreviewCents:amount
  }),/SEAT_CHANGE_PROVIDER_ESTIMATE_INVALID/);
});
test('reductions are scheduled for period end, never refunded or changed immediately',()=>{
 const plan=previewEnterpriseSeatAmendment({
  term:{...term,seatCount:9},targetSeatCount:5,nowEpochMs:now
 });
 const r=reviewEnterpriseSeatChangeReadiness({...options,plan,providerPreviewCents:null});
 assert.equal(r.kind,'decrease');
 assert.equal(r.effectiveAt,'period_end');
 assert.equal(r.requiresVerifiedInvoice,false);
 assert.equal(r.suggestedProrationCents,null);
 assert.equal(r.mutatesSubscription,false);
 assert.throws(()=>reviewEnterpriseSeatChangeReadiness({...options,plan}),
  /SEAT_CHANGE_UNEXPECTED_PRORATION/);
});
test('no-op seat changes never promise an invoice, grant or new order',()=>{
 const plan=previewEnterpriseSeatAmendment({term,targetSeatCount:5,nowEpochMs:now});
 const r=reviewEnterpriseSeatChangeReadiness({...options,plan,providerPreviewCents:null});
 assert.equal(r.kind,'unchanged');
 assert.equal(r.requiresOwnerApproval,false);
 assert.equal(r.requiresCustomerConsent,false);
 assert.equal(r.createsOrder,false);
});
test('forged approval or seat-count plan shape is denied',()=>{
 const plan=previewEnterpriseSeatAmendment({term,targetSeatCount:7,nowEpochMs:now});
 assert.throws(()=>reviewEnterpriseSeatChangeReadiness({
  ...options,plan:{...plan,requireCustomerConsent:false}
 }),/SEAT_CHANGE_PLAN_INVALID/);
 // A misleading EXTRA property must also fail, rather than being ignored.
 assert.throws(()=>reviewEnterpriseSeatChangeReadiness({
  ...options,plan:{...plan,requiresCustomerConsent:false}
 }),/SEAT_CHANGE_PLAN_INVALID/);
 assert.throws(()=>reviewEnterpriseSeatChangeReadiness({
  ...options,plan:{...plan,effectiveAt:'period_end'}
 }),/SEAT_CHANGE_PLAN_INVALID/);
 assert.throws(()=>reviewEnterpriseSeatChangeReadiness({
  ...options,plan:{...plan,autoApplies:true}
 }),/SEAT_CHANGE_PLAN_INVALID/);
 assert.throws(()=>previewEnterpriseSeatAmendment({
  term,targetSeatCount:4,nowEpochMs:now
 }),/AMENDMENT_INVALID_SEATS/);
});
test('seat preview server must check same tenant, current term, provider and QA-only flags',()=>{
 const service=read('lib/enterprise-test-seat-amendment-preview-server.ts');
 const route=read('app/api/enterprise-modular/test-seat-preview/route.ts');
 const ui=read('app/teams/[organizationId]/cotizador-modular/test-seat-preview-controls.tsx');
 const required=[
  ".from('enterprise_modular_test_paid_terms')",
  ".eq('organization_id',args.organizationId)",
  ".eq('quote_id',args.quoteId)",
  ".eq('quote_revision',intent.quoteRevision)",
  ".eq('checkout_session_id',intent.checkoutSessionId)",
  ".eq('stripe_subscription_id',subId)",
  ".eq('stripe_price_id',intent.priceId)",
  ".eq('seat_count',intent.seatCount)",
  ".gte('paid_through'",
  "requireVerifiedTestSeatAmendmentTerm(",
  "reviewEnterpriseSeatChangeReadiness("
 ];
 for(const check of required)assert.ok(service.includes(check),check);
 assert.match(service,/enterpriseStripeTestCheckoutEnabled\(env\)/);
 assert.match(service,/GARCILOGA_ENTERPRISE_TEST_SEAT_PREVIEW==='1'/);
 assert.match(route,/TEST_CURRENT_PAID_PERIOD_NOT_VERIFIED/);
 assert.match(ui,/conciliación de los contratos existentes/);
 assert.doesNotMatch(service,/subscriptions\.update\(|subscriptions\.create\(|refunds\.create\(|commercial_apply_stripe_item|organization_module_entitlements|STRIPE_SECRET_KEY\b/);
});
