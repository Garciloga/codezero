import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assessEnterpriseQaV2SeatReservation}
 from '../lib/enterprise-qa-v2-seat-reservation-policy.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const now=Date.parse('2026-11-06T12:00:00Z');
const paidThrough='2027-11-06T12:00:00Z';
const org='acf32d45-21be-4ad9-9a82-906d2d2d6048';
const quote='dac91a37-5e70-4a9d-94d4-d282cf2c4d84';
const req={
 requestId:'3ee1c287-6a4e-4e29-b952-d7b67361c136',
 organizationId:org,quoteId:quote,quoteRevision:4,
 subscriptionId:'sub_ContractAnnual1',priceId:'price_MxnAnnual1',
 checkoutSessionId:'cs_test_Annual1',
 sequence:2,oldSeats:8,newSeats:12,
 annualInvoiceId:'in_Annual1',predecessorInvoiceId:'in_Upgrade1',
 paidThrough,approvedMaximumCents:16000,
 reviewedAt:'2026-11-05T12:00:00Z',
 consentedBy:'90ce983a-05e4-44b7-9119-e65a54dff23a',
 ownerId:'95cdd421-fc99-488d-9c7d-69f01dc7d99d',
 ownerReview:'approve_for_qa_review'
};
const prev={
 organizationId:org,quoteId:quote,quoteRevision:4,
 subscriptionId:req.subscriptionId,priceId:req.priceId,
 checkoutSessionId:req.checkoutSessionId,
 annualInvoiceId:req.annualInvoiceId,invoiceId:req.predecessorInvoiceId,
 requestId:'b8f9e1d3-68b1-438f-97b9-155011665d77',
 sequence:1,seats:8,paidThrough,paidAt:'2026-11-05T09:00:00Z',
 evidenceKind:'seat_increase_paid_test',livemode:false
};
const provider={
 subscriptionId:req.subscriptionId,organizationId:org,quoteId:quote,
 quoteRevision:4,priceId:req.priceId,
 checkoutSessionId:req.checkoutSessionId,
 seats:8,paidThrough,status:'active',interval:'year',
 currency:'mxn',livemode:false,pendingUpdate:false,
 cancelAtPeriodEnd:false,subscriptionType:'enterprise_modular_test'
};
const base={
 request:req,predecessor:prev,provider,
 existingUnsettledReservation:false,latestSignedSequence:1,
 inventoryComplete:true,nowEpochMs:now,quoteApproved:true
};
const check=x=>assessEnterpriseQaV2SeatReservation({...base,...x});
test('second increase requires fully verified signed paid predecessor, but cannot call Stripe',()=>{
 const r=check({});
 assert.equal(r.state,'eligible_for_qa_reservation_review');
 assert.equal(r.nextSequence,2);
 assert.equal(r.previousSeats,8);assert.equal(r.requestedSeats,12);
 assert.deepEqual(r.blockers,[]);
 assert.equal(r.canCallStripe,false);
 assert.equal(r.canReserveAutomatically,false);
 assert.equal(r.canBillLive,false);
 assert.equal(r.canGrantEntitlements,false);
});
test('third increase requires a second independently signed v2 receipt',()=>{
 const third={...req,sequence:3,oldSeats:12,newSeats:16,
  predecessorInvoiceId:'in_Upgrade2'};
 const p={...prev,sequence:2,invoiceId:'in_Upgrade2',seats:12,
  evidenceKind:'seat_increase_v2_paid_test'};
 const s={...provider,seats:12};
 const r=check({request:third,predecessor:p,provider:s,
  latestSignedSequence:2});
 assert.equal(r.state,'eligible_for_qa_reservation_review');
 assert.equal(r.canCallStripe,false);
});
test('unsigned, missing or truncated provider evidence always blocks',()=>{
 for(const changed of [
  {inventoryComplete:false},
  {predecessor:null},
  {provider:null},
  {latestSignedSequence:null}
 ]){
  const r=check(changed);
  assert.equal(r.state,'evidence_incomplete');
  assert.equal(r.canCallStripe,false);
 }
});
test('two pending attempts or stale commercial quote block a new reservation',()=>{
 for(const changed of [
  {existingUnsettledReservation:true},{quoteApproved:false},
  {latestSignedSequence:2}
 ]){
  const r=check(changed);
  assert.equal(r.state,'blocked',JSON.stringify(changed));
 }
});
test('cross-tenant, changed quote, altered price or old seat count are blocked',()=>{
 for(const [field,value] of [
  ['organizationId','acf32d45-21be-4ad9-9a82-906d2d2d6049'],
  ['quoteId','dac91a37-5e70-4a9d-94d4-d282cf2c4d85'],
  ['quoteRevision',5],['priceId','price_Other'],
  ['subscriptionId','sub_Other'],['seats',5],
  ['paidThrough','2028-11-06T12:00:00Z'],
  ['checkoutSessionId','cs_test_Other']
 ]){
  const r=check({provider:{...provider,[field]:value}});
  assert.equal(r.state,'blocked',field);
  assert.ok(r.blockers.includes('QA_V2_PROVIDER_SCOPE_MISMATCH'));
 }
});
test('wrong signed predecessor is never valid: invoice, sequence, seats, date, mode',()=>{
 for(const [field,value] of [
  ['invoiceId','in_Other'],['sequence',2],['seats',7],
  ['paidThrough','2028-11-06T12:00:00Z'],
  ['organizationId','acf32d45-21be-4ad9-9a82-906d2d2d6049'],
  ['priceId','price_Other'],['evidenceKind','seat_increase_v2_paid_test'],
  ['livemode',true],['paidAt','2027-11-07T12:00:00Z']
 ]){
  const r=check({predecessor:{...prev,[field]:value}});
  assert.equal(r.state,'blocked',field);
  assert.ok(r.blockers.includes('QA_V2_PREDECESSOR_SCOPE_MISMATCH'));
 }
});
test('not active or pending subscription is rejected without a provider update',()=>{
 for(const bad of [
  {livemode:true},{status:'past_due'},{pendingUpdate:true},
  {cancelAtPeriodEnd:true},{currency:'usd'},{interval:'month'},
  {subscriptionType:'other'}
 ]){
  const r=check({provider:{...provider,...bad}});
  assert.equal(r.state,'blocked',JSON.stringify(bad));
  assert.ok(r.blockers.includes('QA_V2_PROVIDER_NOT_ELIGIBLE'));
 }
});
test('manager and owner must remain different; fresh approval is required',()=>{
 for(const changed of [
  {ownerReview:'missing'},{ownerReview:'reject'},
  {reviewedAt:'2026-10-01T12:00:00Z'},
  {reviewedAt:'2026-11-08T12:00:00Z'}
 ]){
  const r=check({request:{...req,...changed}});
  assert.equal(r.state,'blocked',JSON.stringify(changed));
 }
 assert.throws(()=>check({request:{...req,consentedBy:req.ownerId}}),
  /QA_V2_RESERVATION_SCOPE_INVALID/);
});
test('expired period, invalid money or seat count cannot activate anything',()=>{
 const r=check({nowEpochMs:Date.parse('2027-11-06T12:00:00Z')});
 assert.equal(r.state,'blocked');
 assert.ok(r.blockers.includes('QA_V2_ANNUAL_TERM_EXPIRED'));
 for(const bad of [
  {approvedMaximumCents:0},{oldSeats:5},{newSeats:8},
  {newSeats:100001},{sequence:1},{sequence:101},
  {predecessorInvoiceId:'invalid'}
 ]){
  assert.throws(()=>check({request:{...req,...bad}}),
   /QA_V2_RESERVATION_SCOPE_INVALID/,JSON.stringify(bad));
 }
});
test('v2 database schema is additive, RLS-protected and v1 one-shot remains intact',()=>{
 const ddl=read('docs/commercial/sql/ENTERPRISE_QA_SEAT_V2_SEQUENTIAL_RESERVATIONS_QA_ONLY_20261106.sql');
 const v1=read('docs/commercial/sql/ENTERPRISE_QA_SEAT_TEST_EXECUTION_RESERVATIONS_REVIEW_ONLY_20261105.sql');
 const runner=read('scripts/enterprise-modular-offline-check.mjs');
 assert.match(ddl,/CREATE TABLE public\.enterprise_modular_qa_seat_v2_requests/);
 assert.match(ddl,/CREATE TABLE public\.enterprise_modular_qa_seat_v2_reviews/);
 assert.match(ddl,/CREATE TABLE public\.enterprise_modular_qa_seat_v2_reservations/);
 assert.match(ddl,/CREATE TABLE public\.enterprise_modular_qa_seat_v2_receipts/);
 assert.match(ddl,/UNIQUE\(stripe_subscription_id,sequence_no\)/);
 assert.match(ddl,/pg_catalog\.pg_advisory_xact_lock/);
 assert.match(ddl,/QA_SEAT_V2_UNSETTLED_PREDECESSOR/);
 assert.match(ddl,/QA_SEAT_V2_SIGNED_PREDECESSOR_REQUIRED/);
 assert.match(ddl,/QA_SEAT_V2_COMPETING_REQUEST/);
 assert.match(ddl,/BEFORE UPDATE OR DELETE/);
 assert.equal((ddl.match(/ENABLE ROW LEVEL SECURITY/g)??[]).length,4);
 assert.match(ddl,/GRANT EXECUTE ON FUNCTION public\.enterprise_qa_seat_v2_reserve_review/);
 assert.match(ddl,/'mayCallStripe',false/);
 assert.doesNotMatch(ddl,/\bDROP TABLE\b|\bALTER TABLE public\.enterprise_modular_qa_seat_test_execution_reservations\b|\bTRUNCATE\b|organization_module_entitlements/i);
 assert.match(v1,/stripe_subscription_id text NOT NULL UNIQUE/);
 assert.match(runner,/enterprise-modular-qa-v2-reservation\.test\.mjs/);
});
