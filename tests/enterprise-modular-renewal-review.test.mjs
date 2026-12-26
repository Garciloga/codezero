import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewEnterpriseQaRenewal} from '../lib/enterprise-modular-renewal-review.ts';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const now=Date.parse('2026-11-05T12:00:00.000Z');
const paid={
 eventId:'evt_paid1',invoiceId:'in_annual1',subscriptionId:'sub_company1',
 paidThrough:'2027-11-05T12:00:00+00:00'
};
const paidEvent={
 eventId:'evt_paid1',invoiceId:'in_annual1',subscriptionId:'sub_company1',
 evidence:'paid_test',eventCreatedAt:'2026-11-05T11:00:00.000Z'
};
const paymentFailure={
 eventId:'evt_failed2',invoiceId:'in_annual2',subscriptionId:'sub_company1',
 evidence:'payment_failed_test',eventCreatedAt:'2027-10-15T11:00:00.000Z'
};
const review=(overrides={})=>reviewEnterpriseQaRenewal({
 nowEpochMs:now,paidTerms:[paid],events:[paidEvent],
 timelineTruncated:false,...overrides
});

test('current signed TEST annual term remains advisory and does not modify entitlements',()=>{
 const r=review();
 assert.equal(r.state,'paid_period_current');
 assert.equal(r.requiresOwnerReview,false);
 assert.equal(r.lastPaidInvoiceId,'in_annual1');
 assert.equal(r.paidThrough,paid.paidThrough);
 assert.equal(r.proposedGraceReviewUntil,null);
 assert.equal(r.grantsEntitlements,false);
 assert.equal(r.suspendsEntitlements,false);
 assert.equal(r.revokesEntitlements,false);
 assert.equal(r.updatesSubscription,false);
});
test('no paid term never becomes an active contract',()=>{
 const r=review({paidTerms:[],events:[]});
 assert.equal(r.state,'no_verified_payment');
 assert.equal(r.requiresOwnerReview,true);
 assert.ok(r.reasons.includes('NO_VERIFIED_PAID_ANNUAL_TERM'));
 assert.equal(r.grantsEntitlements,false);
});
test('failed renewal after last verified payment triggers human review, never suspension',()=>{
 const r=review({events:[paidEvent,paymentFailure]});
 assert.equal(r.state,'paid_period_current');
 assert.deepEqual(r.unresolvedFailedInvoices,['in_annual2']);
 assert.equal(r.requiresOwnerReview,true);
 assert.ok(r.reasons.includes('FAILED_PAYMENT_REQUIRES_OWNER_REVIEW'));
 assert.equal(r.suspendsEntitlements,false);
});
test('payment failure preceding its later paid evidence is not treated as unresolved',()=>{
 const failed={...paymentFailure,eventId:'evt_failedEarlier',invoiceId:'in_annual1',
  eventCreatedAt:'2026-11-04T11:00:00.000Z'};
 const r=review({events:[paidEvent,failed]});
 assert.deepEqual(r.unresolvedFailedInvoices,[]);
 assert.equal(r.requiresOwnerReview,false);
});
test('expired term is an owner-review event at the exact boundary, not a revocation',()=>{
 const expired=review({nowEpochMs:Date.parse('2027-11-05T12:00:00.000Z')});
 assert.equal(expired.state,'paid_period_expired');
 assert.equal(expired.requiresOwnerReview,true);
 assert.equal(expired.revokesEntitlements,false);
});
test('grace is only a bounded proposed REVIEW window, not an access extension',()=>{
 const r=review({proposedGraceReviewDays:7});
 assert.equal(r.proposedGraceReviewUntil,'2027-11-12T12:00:00.000Z');
 assert.equal(r.updatesSubscription,false);
 assert.equal(r.grantsEntitlements,false);
 for(const days of [-1,31,1.5,NaN])
  assert.throws(()=>review({proposedGraceReviewDays:days}),/RENEWAL_REVIEW_INVALID_INPUT/);
});
test('mixed subscriptions, missing paid receipt and competing annual terms fail to review',()=>{
 const other={...paymentFailure,subscriptionId:'sub_other'};
 const mixed=review({events:[paidEvent,other]});
 assert.equal(mixed.state,'conflicting_evidence');
 assert.ok(mixed.reasons.includes('MULTIPLE_SUBSCRIPTIONS_REQUIRE_RECONCILIATION'));
 const missing=review({events:[]});
 assert.equal(missing.state,'conflicting_evidence');
 assert.ok(missing.reasons.includes('PAID_TERM_RECEIPT_NOT_IN_REVIEW_WINDOW'));
 const conflicting=review({paidTerms:[paid,{...paid,invoiceId:'in_other',eventId:'evt_other'}]});
 assert.equal(conflicting.state,'conflicting_evidence');
 assert.ok(conflicting.reasons.includes('COMPETING_PAID_TERMS'));
});
test('truncated receipt history, cancellation and missing payments always demand review',()=>{
 assert.equal(review({timelineTruncated:true}).requiresOwnerReview,true);
 const canceled={eventId:'evt_cancel1',invoiceId:null,
  subscriptionId:'sub_company1',evidence:'canceled_test',
  eventCreatedAt:'2026-11-05T11:02:00.000Z'};
 const r=review({events:[paidEvent,canceled]});
 assert.ok(r.reasons.includes('CANCELLATION_OBSERVED_VERIFY_PROVIDER'));
 assert.equal(r.revokesEntitlements,false);
});
test('reject malformed provider IDs, duplicates and invalid timestamps',()=>{
 assert.throws(()=>review({events:[{...paidEvent,eventId:'bad'}]}),/RENEWAL_REVIEW_INVALID_EVENT/);
 assert.throws(()=>review({events:[paidEvent,paidEvent]}),/RENEWAL_REVIEW_INVALID_EVENT/);
 assert.throws(()=>review({events:[{...paidEvent,eventCreatedAt:'yesterday'}]}),
  /RENEWAL_EVIDENCE_INVALID_DATE/);
 assert.throws(()=>review({events:[{...paidEvent,eventCreatedAt:'2026-11-05T11:00:00'}]}),
  /RENEWAL_EVIDENCE_INVALID_DATE/);
 assert.throws(()=>review({paidTerms:[{...paid,paidThrough:'not-a-date'}]}),
  /RENEWAL_EVIDENCE_INVALID_DATE/);
 assert.throws(()=>review({nowEpochMs:Infinity}),/RENEWAL_REVIEW_INVALID_INPUT/);
});
test('owner-only UI is gated and never exposes an automatic grant or suspension',()=>{
 const page=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 const service=read('lib/enterprise-test-owner-evidence-server.ts');
 const policy=read('lib/enterprise-modular-renewal-review.ts');
 assert.match(page,/paidTermsEnabled&&evidenceEnabled&&<section/);
 assert.match(page,/reviewEnterpriseQaRenewal\(/);
 assert.match(page,/No se dispone de evidencia suficiente/);
 assert.match(page,/ninguna observación suspende ni concede licencias/);
 assert.match(service,/reviewOwnerDetail\(quoteId\)/);
 assert.match(service,/stripe_event_created/);
 assert.match(service,/\.eq\('organization_id',organizationId\)\.eq\('quote_id',quoteId\)/);
 assert.doesNotMatch(policy,/subscriptions\.update\(|subscriptions\.cancel\(|organization_module_entitlements/);
});
