import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewQaSeatDecreaseBoundary}
 from '../lib/enterprise-qa-seat-decrease-boundary-policy.ts';
const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const today=Date.parse('2026-11-06T12:00:00Z');
const yearEnd=Date.parse('2027-11-06T12:00:00Z');
const request={
 organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6048',
 quoteId:'dac91a37-5e70-4a9d-94d4-d282cf2c4d84',
 quoteRevision:4,
 requestId:'3ee1c287-6a4e-4e29-b952-d7b67361c136',
 subscriptionId:'sub_SandboxAnnual8',priceId:'price_SandboxAnnual8',
 paidAnnualInvoiceId:'in_TestAnnual8',
 currentSeats:8,requestedSeats:5,paidThroughEpochMs:yearEnd,
 consentedBy:'90ce983a-05e4-44b7-9119-e65a54dff23a',
 reviewedBy:'95cdd421-fc99-488d-9c7d-69f01dc7d99d',
 reviewStatus:'approved_for_qa_review',
 customerConsentRecorded:true,annualTermInvoiceVerified:true
};
const provider={
 subscriptionId:request.subscriptionId,
 organizationId:request.organizationId,quoteId:request.quoteId,
 quoteRevision:request.quoteRevision,subscriptionType:'enterprise_modular_test',
 priceId:request.priceId,status:'active',livemode:false,
 pendingUpdate:false,cancelAtPeriodEnd:false,
 billingInterval:'year',currency:'mxn',seats:8,
 currentPeriodEndEpochMs:yearEnd
};
const check=(changed={})=>reviewQaSeatDecreaseBoundary({
 request,provider,nowEpochMs:today,...changed
});
test('approved annual TEST reduction remains review-only until paid period ends',()=>{
 const r=check();
 assert.equal(r.state,'eligible_for_future_boundary_review');
 assert.equal(r.candidateEffectiveAtEpochMs,yearEnd);
 assert.deepEqual(r.blockers,[]);
 assert.equal(r.originalSeats,8);
 assert.equal(r.requestedSeats,5);
 for(const key of ['allowedImmediateRefund','canAutoModifyStripe',
  'canRevokeCurrentSeats','changesLegacyContract','grantsEntitlements','liveCharge'])
  assert.equal(r[key],false,key);
});
test('at the annual boundary a fresh consent and quote are required; no automatic downgrade',()=>{
 for(const at of [yearEnd,yearEnd+1000]){
  const r=check({nowEpochMs:at});
  assert.equal(r.state,'renewal_boundary_requires_fresh_approval');
  assert.ok(r.blockers.includes('QA_SEAT_DECREASE_FRESH_RENEWAL_APPROVAL_REQUIRED'));
  assert.equal(r.canAutoModifyStripe,false);
 }
});
test('without separate founder review the request cannot be planned as approved',()=>{
 for(const changed of [
  {reviewStatus:'submitted',reviewedBy:null},
  {reviewStatus:'rejected'},
  {reviewedBy:request.consentedBy},
  {reviewedBy:'not-owner'}
 ]){
  const r=check({request:{...request,...changed}});
  assert.equal(r.state,'awaiting_owner_approval',JSON.stringify(changed));
  assert.ok(r.blockers.includes('QA_SEAT_DECREASE_OWNER_APPROVAL_REQUIRED'));
  assert.equal(r.candidateEffectiveAtEpochMs,null);
 }
});
test('cross-tenant or other quote is blocked even with valid review evidence',()=>{
 for(const changed of [
  {organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6049'},
  {quoteId:'dac91a37-5e70-4a9d-94d4-d282cf2c4d85'},
  {quoteRevision:6},{subscriptionId:'sub_OtherTenant'}
 ]){
  const r=check({provider:{...provider,...changed}});
  assert.equal(r.state,'conflicting_evidence',JSON.stringify(changed));
  assert.ok(r.blockers.includes('QA_SEAT_DECREASE_TENANT_OR_QUOTE_MISMATCH'));
 }
});
test('missing annual evidence, manager consent or changed provider state blocks decrease',()=>{
 const cases=[
  {request:{...request,annualTermInvoiceVerified:false}},
  {request:{...request,customerConsentRecorded:false}},
  {provider:{...provider,livemode:true}},
  {provider:{...provider,subscriptionType:'other'}},
  {provider:{...provider,status:'past_due'}},
  {provider:{...provider,pendingUpdate:true}},
  {provider:{...provider,cancelAtPeriodEnd:true}},
  {provider:{...provider,billingInterval:'month'}},
  {provider:{...provider,currency:'usd'}},
  {provider:{...provider,seats:6}},
  {provider:{...provider,priceId:'price_Different'}},
  {provider:{...provider,currentPeriodEndEpochMs:yearEnd+86400000}}
 ];
 for(const changed of cases){
  const r=check(changed);
  assert.equal(r.state,'conflicting_evidence',JSON.stringify(changed));
  assert.equal(r.candidateEffectiveAtEpochMs,null);
  assert.equal(r.allowedImmediateRefund,false);
 }
});
test('five is the minimum seat count; same-seat changes and invalid dates are rejected',()=>{
 for(const changed of [
  {requestedSeats:4},{requestedSeats:8},{requestedSeats:9},
  {currentSeats:5},{currentSeats:100001},
  {paidThroughEpochMs:0},{organizationId:'not-uuid'},
  {consentedBy:'bad'},{paidAnnualInvoiceId:'other'}
 ]){
  assert.throws(()=>check({request:{...request,...changed}}),
   /QA_SEAT_DECREASE_REQUEST_INVALID/,JSON.stringify(changed));
 }
});
test('read-only founder server uses signed annual paid term, separate review and Stripe TEST GET',()=>{
 const server=source('lib/enterprise-qa-seat-decrease-read-server.ts');
 const page=source('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 const runner=source('scripts/enterprise-modular-offline-check.mjs');
 assert.match(server,/enterpriseQaSeatOwnerDecisionsEnabled\(env\)/);
 assert.match(server,/GARCILOGA_ENTERPRISE_QA_SEAT_DECREASE_READ==='1'/);
 assert.match(server,/STRIPE_TEST_SECRET_KEY/);
 assert.match(server,/reviewOwnerDetail\(args\.quoteId\)/);
 assert.match(server,/\.from\('enterprise_modular_test_paid_terms'\)/);
 assert.match(server,/\.from\('enterprise_modular_qa_seat_change_reviews'\)/);
 assert.match(server,/stripe\.subscriptions\.retrieve\(req\.stripe_subscription_id\)/);
 assert.match(server,/reviewQaSeatDecreaseBoundary\(/);
 assert.doesNotMatch(server,/stripe\.subscriptions\.update|stripe\.subscriptions\.cancel|stripe\.refunds\.create|\.insert\(|\.upsert\(|organization_module_entitlements/);
 assert.match(page,/qaSeatDecreaseEnabled/);
 assert.match(page,/readEnterpriseQaSeatDecreaseBoundary\(/);
 assert.match(page,/Reducci[oó]n de licencias al finalizar la anualidad/);
 assert.match(runner,/enterprise-modular-qa-seat-decrease-boundary\.test\.mjs/);
});
