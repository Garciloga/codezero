import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assessEnterpriseQaMultiSeatChain}
 from '../lib/enterprise-qa-multi-seat-chain-policy.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const organizationId='acf32d45-21be-4ad9-9a82-906d2d2d6048';
const quoteId='dac91a37-5e70-4a9d-94d4-d282cf2c4d84';
const subscriptionId='sub_AnnualQa1';
const paidThrough='2027-11-05T12:00:00Z';
const annualTerms=[{
 invoiceId:'in_Initial1',subscriptionId,organizationId,quoteId,quoteRevision:4,
 priceId:'price_AnnualQa',seats:5,paidThrough,kind:'paid_test'
}];
const requests=[
 {requestId:'3ee1c287-6a4e-4e29-b952-d7b67361c136',organizationId,
  quoteId,quoteRevision:4,subscriptionId,priceId:'price_AnnualQa',oldSeats:5,requestedSeats:8,
  paidThrough,direction:'increase',status:'approved_for_qa_review'},
 {requestId:'b8f9e1d3-68b1-438f-97b9-155011665d77',organizationId,
  quoteId,quoteRevision:4,subscriptionId,priceId:'price_AnnualQa',oldSeats:8,requestedSeats:12,
  paidThrough,direction:'increase',status:'approved_for_qa_review'}
];
const amendments=[
 {invoiceId:'in_Upgrade1',annualInvoiceId:'in_Initial1',eventId:'evt_Upgrade1',
  requestId:requests[0].requestId,subscriptionId,organizationId,quoteId,
  quoteRevision:4,oldSeats:5,requestedSeats:8,paidAt:'2027-03-20T12:00:00Z',
  amountDueCents:12500,amountPaidCents:12500},
 {invoiceId:'in_Upgrade2',annualInvoiceId:'in_Initial1',eventId:'evt_Upgrade2',
  requestId:requests[1].requestId,subscriptionId,organizationId,quoteId,
  quoteRevision:4,oldSeats:8,requestedSeats:12,paidAt:'2027-06-25T12:00:00Z',
  amountDueCents:16000,amountPaidCents:16000}
];
const base={organizationId,quoteId,quoteRevision:4,annualTerms,requests,
 amendments,readsComplete:true};
const check=changes=>assessEnterpriseQaMultiSeatChain({...base,...changes});
test('sequential 5 → 8 → 12 paid signed TEST amendments are read-only, never executable',()=>{
 const r=check({});
 assert.equal(r.state,'sequential_chain_observed_read_only');
 assert.equal(r.verifiedIncreases,2);
 assert.equal(r.initialSeats,5);
 assert.equal(r.verifiedSeats,12);
 assert.deepEqual(r.invoiceIds,['in_Upgrade1','in_Upgrade2']);
 for(const key of ['nextIncreaseExecutorEnabled','canModifyStripe','grantsEntitlements','liveCharge'])
  assert.equal(r[key],false,key);
 assert.equal(r.requiresV2ReservationAndSignedReceipt,true);
});
test('single paid amendment remains visible; second mutation is NOT enabled',()=>{
 const r=check({requests:requests.slice(0,1),amendments:amendments.slice(0,1)});
 assert.equal(r.state,'first_increase_paid_test');
 assert.equal(r.verifiedIncreases,1);
 assert.equal(r.verifiedSeats,8);
 assert.equal(r.nextIncreaseExecutorEnabled,false);
});
test('unsigned and absent annual invoices can never unlock a later increase',()=>{
 const noTerm=check({annualTerms:[]});
 assert.equal(noTerm.state,'conflicting_evidence');
 assert.equal(noTerm.verifiedIncreases,0);
 const noInvoices=check({amendments:[]});
 assert.equal(noInvoices.state,'awaiting_first_increase');
 assert.equal(noInvoices.verifiedIncreases,0);
});
test('another company, quote or revision cannot lend a signed invoice',()=>{
 for(const field of ['organizationId','quoteId','quoteRevision']){
  const bad=field==='quoteRevision'?5:field==='organizationId'?
   'acf32d45-21be-4ad9-9a82-906d2d2d6049':
   'dac91a37-5e70-4a9d-94d4-d282cf2c4d85';
  for(const target of ['annualTerms','requests','amendments']){
   const modified={...base[target][0],[field]:bad};
   const r=check({[target]:[modified,...base[target].slice(1)]});
   assert.equal(r.state,'conflicting_evidence',field+' '+target);
   assert.equal(r.verifiedIncreases,0);
  }
 }
});
test('a skipped seat count 5 → 12 followed by 8 cannot be certified',()=>{
 const r=check({amendments:[amendments[1],amendments[0]]});
 assert.equal(r.state,'sequential_chain_observed_read_only'); // sorted by paid timestamp
 const gap=check({amendments:[amendments[0],{...amendments[1],oldSeats:7}]});
 assert.equal(gap.state,'conflicting_evidence');
 assert.equal(gap.verifiedIncreases,0);
});
test('different annual invoice or different subscription cannot be merged',()=>{
 for(const wrong of [
  {annualInvoiceId:'in_OtherAnnual'},
  {subscriptionId:'sub_Other'},
  {paidAt:'2027-11-06T12:00:00Z'},
  {paidAt:'not-a-date'},
  {amountPaidCents:15999},
  {amountDueCents:0},
  {oldSeats:5},
  {requestedSeats:100001}
 ]){
  const r=check({amendments:[amendments[0],{...amendments[1],...wrong}]});
  assert.equal(r.state,'conflicting_evidence',JSON.stringify(wrong));
 }
});
test('duplicate signed Stripe event, invoice or request is rejected',()=>{
 for(const wrong of [
  {invoiceId:amendments[0].invoiceId},
  {eventId:amendments[0].eventId},
  {requestId:amendments[0].requestId},
  {paidAt:amendments[0].paidAt}
 ]){
  const r=check({amendments:[amendments[0],{...amendments[1],...wrong}]});
  assert.equal(r.state,'conflicting_evidence',JSON.stringify(wrong));
 }
});
test('unapproved/rejected customer requests cannot become paid-chain evidence',()=>{
 for(const status of ['submitted','rejected']){
  const r=check({requests:[requests[0],{...requests[1],status}]});
  assert.equal(r.state,'conflicting_evidence',status);
 }
 const missing=check({requests:[requests[0]]});
 assert.equal(missing.state,'conflicting_evidence');
});
test('a payment from another paid term cannot support the current amendment',()=>{
 for(const wrong of [
  {paidThrough:'2028-11-05T12:00:00Z'},
  {oldSeats:7},{requestedSeats:13},{direction:'decrease'},
  {subscriptionId:'sub_Other'}, {priceId:'price_Other'}
 ]){
  const r=check({requests:[requests[0],{...requests[1],...wrong}]});
  assert.equal(r.state,'conflicting_evidence',JSON.stringify(wrong));
 }
});
test('two original paid annual contracts in same quote are not silently joined',()=>{
 const second={...annualTerms[0],invoiceId:'in_Second',subscriptionId:'sub_Other'};
 const r=check({annualTerms:[...annualTerms,second]});
 assert.equal(r.state,'conflicting_evidence');
});
test('truncated or unreadable signed ledger never certifies a historical chain',()=>{
 for(const bad of [
  {readsComplete:false},
  {amendments:Array.from({length:26},()=>amendments[0])},
  {requests:Array.from({length:26},()=>requests[0])},
  {annualTerms:Array.from({length:26},()=>annualTerms[0])}
 ]){
  const r=check(bad);
  assert.equal(r.state,'evidence_incomplete');
  assert.equal(r.verifiedIncreases,0);
 }
});
test('founder UI and existing one-shot SQL intentionally block a second Stripe mutation',()=>{
 const policy=read('lib/enterprise-qa-multi-seat-chain-policy.ts');
 const page=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 const runner=read('scripts/enterprise-modular-offline-check.mjs');
 const ddl=read('docs/commercial/sql/ENTERPRISE_QA_SEAT_TEST_EXECUTION_RESERVATIONS_REVIEW_ONLY_20261105.sql');
 const writer=read('lib/enterprise-qa-seat-test-execution-server.ts');
 assert.match(policy,/nextIncreaseExecutorEnabled:false/);
 assert.match(policy,/requiresV2ReservationAndSignedReceipt:true/);
 assert.match(ddl,/stripe_subscription_id text NOT NULL UNIQUE/);
 assert.match(ddl,/QA_SEAT_TEST_EXECUTION_SUBSCRIPTION_ALREADY_RESERVED/);
 assert.match(writer,/\.from\('enterprise_modular_qa_seat_test_execution_reservations'\)/);
 assert.match(page,/assessEnterpriseQaMultiSeatChain\(/);
 assert.match(page,/priceId:r\.priceId/);
 const requestsRead=read('lib/enterprise-qa-seat-request-server.ts');
 assert.match(requestsRead,/stripe_subscription_id,stripe_price_id,old_seats/);
 assert.match(page,/Continuidad de ampliaciones · Laboratorio QA/);
 assert.match(page,/readsComplete:!paidTermsFailed/);
 assert.match(runner,/enterprise-modular-qa-multi-seat-chain\.test\.mjs/);
 assert.doesNotMatch(policy,/stripe\.subscriptions\.update|\.insert\(|\.upsert\(|refunds\.create|organization_module_entitlements/);
});
