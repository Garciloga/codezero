import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assessEnterpriseQaSeatFixtures}
 from '../lib/enterprise-qa-seat-readiness-policy.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const now=Date.parse('2026-11-05T20:00:00Z');
const future=Date.parse('2027-11-05T20:00:00Z');
const sub={
 id:'sub_QaAnnual1',status:'active',livemode:false,
 subscriptionType:'enterprise_modular_test',
 testRequestKey:'d5504700-fc1e-49f5-a3af-7fad4c134ab3',
 organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6048',
 quoteId:'dac91a37-5e70-4a9d-94d4-d282cf2c4d84',
 quoteRevision:4,priceId:'price_QaAnnual1',currency:'mxn',
 recurringInterval:'year',seats:5,paidThroughEpochMs:future
};
const term={
 subscriptionId:sub.id,organizationId:sub.organizationId,
 quoteId:sub.quoteId,quoteRevision:sub.quoteRevision,
 priceId:sub.priceId,seats:5,paidThroughEpochMs:future,
 livemode:false,evidenceKind:'paid_test',invoiceId:'in_QaAnnual1'
};
const assess=(overrides={})=>assessEnterpriseQaSeatFixtures({
 nowEpochMs:now,annualActiveTestPriceCount:1,
 subscriptions:[sub],paidTerms:[term],
 stripeInventoryTruncated:false,paidTermsTruncated:false,...overrides
});
test('matching signed paid annual term and TEST provider subscription forms a candidate, not billing approval',()=>{
 const r=assess();
 assert.equal(r.status,'eligible_paid_annual_found');
 assert.equal(r.eligibleFoundations,1);
 assert.deepEqual(r.blockers,[]);
 for(const key of ['readOnly','allowsTestMutation','grantsEntitlements','certifiesLiveBilling']){
  assert.equal(r[key],key==='readOnly',key);
 }
});
test('annual Stripe TEST price without any subscribed customer is not a paid annual fixture',()=>{
 const r=assess({subscriptions:[],paidTerms:[]});
 assert.equal(r.status,'missing_paid_annual_fixture');
 assert.equal(r.activeAnnualTestPrices,1);
 assert.equal(r.eligibleFoundations,0);
 assert.ok(r.blockers.includes('QA_ANNUAL_ENTERPRISE_TEST_SUBSCRIPTION_MISSING'));
 assert.ok(r.blockers.includes('QA_SIGNED_PAID_ANNUAL_TERM_MISSING'));
});
test('a monthly, Live, canceled or unbound subscription can never pass',()=>{
 for(const bad of [
  {recurringInterval:'month'},{livemode:true},{status:'canceled'},
  {subscriptionType:'different'},{organizationId:'someoneelse'},
  {testRequestKey:null},{seats:1},{currency:'usd'}
 ]){
  const r=assess({subscriptions:[{...sub,...bad}]});
  assert.equal(r.eligibleFoundations,0,JSON.stringify(bad));
  assert.ok(r.blockers.includes('QA_ANNUAL_ENTERPRISE_TEST_SUBSCRIPTION_MISSING'));
 }
});
test('signed annual ledger term must match tenant, revision, price, seats, paid period and invoice',()=>{
 for(const bad of [
  {organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6049'},
  {quoteId:'dac91a37-5e70-4a9d-94d4-d282cf2c4d85'},
  {quoteRevision:5},{priceId:'price_Other'}, {seats:6},
  {paidThroughEpochMs:now-1000},{livemode:true},
  {evidenceKind:'checkout_observed'},{invoiceId:'bad'}
 ]){
  const r=assess({paidTerms:[{...term,...bad}]});
  assert.equal(r.eligibleFoundations,0,JSON.stringify(bad));
  assert.notEqual(r.status,'eligible_paid_annual_found');
 }
});
test('truncated provider or ledger inventory never certifies completeness',()=>{
 for(const override of [
  {stripeInventoryTruncated:true},{paidTermsTruncated:true}
 ]){
  const r=assess(override);
  assert.equal(r.status,'incomplete_inventory');
  assert.ok(r.blockers.includes('QA_FIXTURE_INVENTORY_INCOMPLETE'));
  assert.equal(r.allowsTestMutation,false);
 }
});
test('absence of valid MXN annual prices is disclosed independently from annual paid term',()=>{
 const r=assess({annualActiveTestPriceCount:0});
 assert.ok(r.blockers.includes('QA_ANNUAL_MXN_TEST_PRICE_MISSING'));
 assert.equal(r.allowsTestMutation,false);
});
test('bad inputs cannot silently produce a ready result',()=>{
 for(const change of [
  {nowEpochMs:0},{nowEpochMs:NaN},
  {annualActiveTestPriceCount:-1},{annualActiveTestPriceCount:0.1}
 ]){
  assert.throws(()=>assess(change),/QA_FIXTURE_INVALID_INPUT/);
 }
});
test('founder diagnostics are TEST-only, read-only and gated separately from writes',()=>{
 const server=read('lib/enterprise-qa-seat-diagnostics-server.ts');
 const page=read('app/admin/direccion/cotizaciones/page.tsx');
 const writer=read('lib/enterprise-qa-seat-test-execution-server.ts');
 const runner=read('scripts/enterprise-modular-offline-check.mjs');
 assert.match(server,/workspaceSandboxEnabled\(env\)/);
 assert.match(server,/enterpriseQuoteReviewEnabled\(env\)/);
 assert.match(server,/GARCILOGA_ENTERPRISE_QA_SEAT_READINESS_REPORT==='1'/);
 assert.match(server,/STRIPE_TEST_SECRET_KEY/);
 assert.match(server,/stripe\.subscriptions\.list\(/);
 assert.match(server,/stripe\.prices\.list\(/);
 assert.match(server,/activeAnnualPriceIds\.has\(item\.price\.id\)/);
 assert.match(server,/reviewOwnerQueue\(null\)/);
 assert.match(server,/enterprise_modular_test_paid_terms/);
 assert.match(server,/paidTermsTruncated:termsResult\.data\.length>50/);
 assert.doesNotMatch(server,/stripe\.subscriptions\.update|stripe\.invoices\.pay|refunds\.create|\.insert\(|\.upsert\(|organization_module_entitlements/);
 assert.match(page,/enterpriseQaSeatDiagnosticsEnabled\(\)/);
 assert.match(page,/readEnterpriseQaSeatDiagnostics\(\)/);
 assert.match(page,/diagnostics\.eligibleFoundations/);
 assert.match(writer,/QA_SEAT_TEST_EXECUTION_DISABLED/);
 assert.match(runner,/enterprise-modular-qa-seat-fixture-readiness\.test\.mjs/);
});
