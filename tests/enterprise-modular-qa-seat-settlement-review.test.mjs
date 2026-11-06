import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewEnterpriseQaSeatSettlement}
 from '../lib/enterprise-qa-seat-settlement-review.ts';
const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const now=Date.parse('2026-11-05T12:00:00.000Z');
const expires=Date.parse('2027-11-05T12:00:00.000Z');
const uuid=(a)=>a;
const request={
 organizationId:uuid('acf32d45-21be-4ad9-9a82-906d2d2d6048'),
 quoteId:uuid('dac91a37-5e70-4a9d-94d4-d282cf2c4d84'),
 quoteRevision:4,requestId:uuid('3ee1c287-6a4e-4e29-b952-d7b67361c136'),
 subscriptionId:'sub_Annual12',currentSeats:5,requestedSeats:8,
 paidThroughEpochMs:expires,direction:'increase',
 reviewStatus:'approved_for_qa_review'
};
const paid={
 organizationId:request.organizationId,quoteId:request.quoteId,
 quoteRevision:request.quoteRevision,requestId:request.requestId,
 eventId:'evt_Upgrade77',invoiceId:'in_Upgrade77',
 originalAnnualInvoiceId:'in_OriginalAnnual9',
 subscriptionId:request.subscriptionId,
 billingReason:'subscription_update',currency:'mxn',livemode:false,
 paid:true,invoiceStatus:'paid',invoiceAmountDueCents:3500,
 amountPaidCents:3500,remainingCents:0,invoiceTaxCents:500,
 taxVerified:true,signedEventVerified:true,providerInvoiceVerified:true,
 updatedSubscriptionSeatCount:8
};
const review=(extra={})=>reviewEnterpriseQaSeatSettlement({
 request,nowEpochMs:now,currentAnnualPaidTermVerified:true,
 verifiedAnnualInvoiceId:'in_OriginalAnnual9',
 tenantSubscriptionVerified:true,legacyContractsReconciled:true,
 amendmentInvoice:paid,...extra
});

test('a separately signed and paid TEST amendment is only eligible for human reconciliation',()=>{
 const r=review();
 assert.equal(r.status,'paid_amendment_observed_test');
 assert.equal(r.invoiceId,'in_Upgrade77');
 assert.deepEqual(r.blockers,[]);
 assert.equal(r.readyForManualCommercialReconciliation,true);
 assert.equal(r.proposedEffectiveAt,'after_verified_paid_invoice');
 for(const k of ['createsCharge','performsStripeUpdate','grantsEntitlements',
  'changesLegacyContract'])assert.equal(r[k],false,k);
});
test('owner QA approval and original annual payment never substitute for distinct amendment invoice',()=>{
 const r=review({amendmentInvoice:null});
 assert.equal(r.status,'awaiting_distinct_paid_invoice');
 assert.equal(r.readyForManualCommercialReconciliation,false);
 assert.ok(r.blockers.includes('SEPARATE_AMENDMENT_INVOICE_REQUIRED'));
 assert.equal(r.grantsEntitlements,false);
 const noApproval=review({request:{...request,reviewStatus:'submitted'}});
 assert.equal(noApproval.status,'not_owner_approved');
 assert.ok(noApproval.blockers.includes('OWNER_QA_APPROVAL_MISSING'));
});
test('same invoice used twice or renewals disguised as seat payments are rejected',()=>{
 const original=review({amendmentInvoice:{
  ...paid,invoiceId:paid.originalAnnualInvoiceId
 }});
 assert.ok(original.blockers.includes('DISTINCT_AMENDMENT_INVOICE_REQUIRED'));
 const mismatch=review({amendmentInvoice:{
  ...paid,originalAnnualInvoiceId:'in_WrongAnnual'
 }});
 assert.ok(mismatch.blockers.includes('DISTINCT_AMENDMENT_INVOICE_REQUIRED'));
 const missing=review({verifiedAnnualInvoiceId:null});
 assert.ok(missing.blockers.includes('CURRENT_ANNUAL_INVOICE_NOT_VERIFIED'));
 assert.equal(missing.readyForManualCommercialReconciliation,false);
 for(const billingReason of ['subscription_cycle','subscription_create','manual']){
  const r=review({amendmentInvoice:{...paid,billingReason}});
  assert.ok(r.blockers.includes('ANNUAL_RENEWAL_CANNOT_PAY_SEAT_AMENDMENT'));
  assert.equal(r.readyForManualCommercialReconciliation,false);
 }
});
test('a signed invoice is bound to exact tenant, quote revision and request ID',()=>{
 const wrongs=[
  {organizationId:'other'}, {quoteId:'other'},
  {quoteRevision:5},{requestId:'other'}
 ];
 for(const change of wrongs){
  const r=review({amendmentInvoice:{...paid,...change}});
  assert.ok(r.blockers.includes('AMENDMENT_TENANT_OR_REQUEST_MISMATCH'));
  assert.equal(r.grantsEntitlements,false);
 }
});
test('Stripe TEST subscription, updated seats, and currency must all be exact',()=>{
 for(const change of [
  {subscriptionId:'sub_Other'},
  {updatedSubscriptionSeatCount:7},
  {livemode:true},{currency:'usd'}
 ]){
  const r=review({amendmentInvoice:{...paid,...change}});
  assert.equal(r.status,'conflicting_evidence');
  assert.equal(r.readyForManualCommercialReconciliation,false);
 }
});
test('missing webhook signature or provider corroboration blocks any invoice review',()=>{
 for(const change of [{signedEventVerified:false},{providerInvoiceVerified:false}]){
  const r=review({amendmentInvoice:{...paid,...change}});
  assert.ok(r.blockers.includes('PROVIDER_SIGNED_INVOICE_REQUIRED'));
  assert.equal(r.readyForManualCommercialReconciliation,false);
 }
});
test('unpaid, partially paid, remaining and invalid amounts all fail closed',()=>{
 for(const change of [
  {paid:false},{invoiceStatus:'open'},{amountPaidCents:3499},
  {remainingCents:1},{invoiceAmountDueCents:0},
  {invoiceAmountDueCents:NaN},{invoiceTaxCents:4000}
 ]){
  const r=review({amendmentInvoice:{...paid,...change}});
  assert.ok(r.blockers.includes('AMENDMENT_INVOICE_NOT_FULLY_PAID'));
  assert.equal(r.readyForManualCommercialReconciliation,false);
 }
});
test('tax remains a separate provider/fiscal review, without hardcoded IVA',()=>{
 const r=review({amendmentInvoice:{...paid,taxVerified:false}});
 assert.ok(r.blockers.includes('AMENDMENT_TAX_REVIEW_REQUIRED'));
 assert.equal(r.readyForManualCommercialReconciliation,false);
 const zero=review({amendmentInvoice:{
  ...paid,invoiceTaxCents:0,taxVerified:false
 }});
 assert.equal(zero.readyForManualCommercialReconciliation,true);
});
test('expired annual term and unrelated legacy entitlements block reconciliation',()=>{
 for(const extra of [
  {nowEpochMs:expires},
  {currentAnnualPaidTermVerified:false},
  {tenantSubscriptionVerified:false},
  {legacyContractsReconciled:false}
 ]){
  const r=review(extra);
  assert.equal(r.status,'conflicting_evidence');
  assert.equal(r.readyForManualCommercialReconciliation,false);
 }
});
test('reductions wait for annual period end and never invent refunds or invoices',()=>{
 const reduction={...request,currentSeats:8,requestedSeats:5,direction:'decrease'};
 const r=review({request:reduction,amendmentInvoice:null});
 assert.equal(r.status,'awaiting_period_end');
 assert.equal(r.proposedEffectiveAt,'period_end');
 assert.equal(r.readyForManualCommercialReconciliation,false);
 assert.equal(r.performsStripeUpdate,false);
 const bad=review({request:reduction});
 assert.ok(bad.blockers.includes('UNEXPECTED_INVOICE_FOR_FUTURE_REDUCTION'));
});
test('no-op and malformed or contradictory seat-change requests throw',()=>{
 for(const change of [
  {requestedSeats:5},{requestedSeats:4},{direction:'decrease'},
  {quoteRevision:0},{requestId:'bad'},{paidThroughEpochMs:0},
  {reviewStatus:'automatic_approval'}
 ]){
  assert.throws(()=>review({request:{...request,...change}}),
   /SEAT_SETTLEMENT_INVALID_REQUEST/);
 }
});
test('owner UI does not infer payment certification from annual receipt or execute billing',()=>{
 const policy=source('lib/enterprise-qa-seat-settlement-review.ts');
 const ui=source('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 const reader=source('lib/enterprise-qa-seat-request-server.ts');
 const runner=source('scripts/enterprise-modular-offline-check.mjs');
 assert.match(ui,/reviewEnterpriseQaSeatSettlement\(/);
 assert.match(ui,/amendmentInvoice:matching&&observed\?/);
 assert.match(ui,/tenantSubscriptionVerified:false/);
 assert.match(ui,/legacyContractsReconciled:false/);
 assert.match(ui,/originalAnnualInvoiceId:observed\.annualInvoiceId/);
 assert.match(ui,/tenantSubscriptionVerified:false/);
 assert.match(ui,/legacyContractsReconciled:false/);
 assert.match(ui,/term\.subscriptionId===item\.subscriptionId/);
 assert.match(reader,/stripe_subscription_id/);
 assert.match(policy,/ANNUAL_RENEWAL_CANNOT_PAY_SEAT_AMENDMENT/);
 assert.doesNotMatch(policy,/stripe\.subscriptions|organization_module_entitlements|refunds\.create/);
 assert.match(runner,/enterprise-modular-qa-seat-settlement-review\.test\.mjs/);
});
