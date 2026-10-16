import test from 'node:test';
import assert from 'node:assert/strict';
import {quoteTeamSeats,estimateInternalEvaluationCost,planSeatReductionAtRenewal} from '../lib/billing/renewal-seats.ts';

const base={organizationId:'f9320ea2-b35c-42fa-89de-e133ebba6ed6',subscriptionId:'sub_testOnly001',requestId:'121a7f62-b35c-42fa-89de-e133ebba6ed6',plan:'starter',contractedSeats:7,occupiedSeats:5,requestedSeats:5,currentRenewalAt:'2026-11-16T00:00:00Z',snapshotVerifiedAt:'2026-10-16T00:00:00Z',upcomingInvoiceFinalized:false};
function plan(overrides={},tax={}){return planSeatReductionAtRenewal({...base,...overrides},tax);}
function rejects(overrides,code){assert.throws(()=>plan(overrides),{message:code});}
test('Starter 7→5 preserves current cycle, defers to renewal and quotes approved base prices',()=>{
 const p=plan();assert.equal(p.kind,'pending_seat_reduction');assert.equal(p.current.subtotalCents,174300);assert.equal(p.next.subtotalCents,124500);assert.equal(p.monthlyBaseSavingsCents,49800);assert.equal(p.currentPeriodRefundCents,0);assert.equal(p.effectiveAt,new Date(base.currentRenewalAt).toISOString());assert.equal(p.applyStripe,false);assert.equal(p.prorationBehavior,'none');assert.equal(p.next.requiresTaxResolution,true);
});
test('Pro 7→5 uses its approved price, without changing tax policy',()=>{
 const p=plan({plan:'pro'});assert.equal(p.current.subtotalCents,489300);assert.equal(p.next.subtotalCents,349500);assert.equal(p.monthlyBaseSavingsCents,139800);
});
test('finalized upcoming invoice moves reduction to explicitly supplied later eligible renewal',()=>{
 const p=plan({upcomingInvoiceFinalized:true,nextUnfinalizedRenewalAt:'2026-12-16T00:00:00Z'});assert.equal(p.effectiveAt,'2026-12-16T00:00:00.000Z');
 rejects({upcomingInvoiceFinalized:true},'NEXT_ELIGIBLE_RENEWAL_REQUIRED');rejects({upcomingInvoiceFinalized:true,nextUnfinalizedRenewalAt:base.currentRenewalAt},'NEXT_RENEWAL_NOT_AFTER_FINALIZED');
});
test('blocks reduction under contractual minimum and reduction under occupied seats',()=>{
 rejects({contractedSeats:5,occupiedSeats:3,requestedSeats:3},'BELOW_CONTRACTUAL_MINIMUM');
 rejects({occupiedSeats:6,requestedSeats:5},'SEATS_BELOW_OCCUPANCY');
});
test('rejects increases, invalid tenant references, unsupported plan, and corrupted snapshots',()=>{
 rejects({requestedSeats:8},'INCREASE_REQUIRES_SEPARATE_FLOW');rejects({organizationId:'not-an-org'},'INVALID_BILLING_REFERENCE');rejects({requestId:'bad'},'INVALID_BILLING_REFERENCE');rejects({subscriptionId:'random'},'INVALID_BILLING_REFERENCE');rejects({plan:'enterprise'},'UNSUPPORTED_TEAM_PLAN');rejects({occupiedSeats:8},'INVALID_SEAT_SNAPSHOT');rejects({contractedSeats:4},'INVALID_SEAT_SNAPSHOT');
});
test('rejects pending payment and missing / invalid renewal dates',()=>{
 rejects({paymentPending:true},'PAYMENT_PENDING_REQUIRES_RECONCILIATION');rejects({currentRenewalAt:'2026-11-16'},'INVALID_RENEWAL_DATE');rejects({upcomingInvoiceFinalized:true,nextUnfinalizedRenewalAt:'2026-11-01T00:00:00Z'},'NEXT_RENEWAL_NOT_AFTER_FINALIZED');
});
test('no-op on already satisfied quantity, including no Stripe side effects',()=>{
 const p=plan({requestedSeats:7,occupiedSeats:7});assert.equal(p.kind,'no_change');assert.equal(p.applyStripe,false);
});
test('tax quote is explicit and excludes unset fiscal treatment',()=>{
 assert.deepEqual(quoteTeamSeats('starter',5),{subtotalCents:124500,taxCents:null,totalCents:null,currency:'mxn',requiresTaxResolution:true});
 assert.deepEqual(quoteTeamSeats('starter',5,{taxRateBps:1600}),{subtotalCents:124500,taxCents:19920,totalCents:144420,currency:'mxn',requiresTaxResolution:false});
 assert.equal(quoteTeamSeats('pro',5,{taxRateBps:0}).totalCents,349500);
 assert.throws(()=>quoteTeamSeats('pro',5,{taxRateBps:10001}),{message:'INVALID_TAX_RATE'});
 assert.throws(()=>quoteTeamSeats('starter',4),{message:'INVALID_TEAM_SEATS'});
});
test('evaluation costs stay internal, are not an additional customer charge',()=>{
 assert.deepEqual(estimateInternalEvaluationCost(10),{costCents:5000,currency:'mxn',chargeCustomer:false,unitCostCents:500});
 assert.throws(()=>estimateInternalEvaluationCost(-1),{message:'INVALID_EVALUATION_COUNT'});
 assert.throws(()=>estimateInternalEvaluationCost(1.5),{message:'INVALID_EVALUATION_COUNT'});
});
test('same request yields same pending intent for deduplication in transactional store',()=>{
 const a=plan(),b=plan();assert.deepEqual(a,b);assert.equal(a.requiresPersistedIdempotency,true);assert.equal(a.requiresServerAuthorization,true);
});

test('rejects expired renewal deadlines and normalized impossible dates',()=>{
 rejects({snapshotVerifiedAt:'2026-12-01T00:00:00Z'},'RENEWAL_NOT_FUTURE');
 rejects({currentRenewalAt:'2026-11-31T00:00:00Z'},'INVALID_RENEWAL_DATE');
 rejects({snapshotVerifiedAt:'2026-02-30T00:00:00Z'},'INVALID_RENEWAL_DATE');
});
