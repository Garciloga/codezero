import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewEnterpriseQaSeatProrationPrice}
 from '../lib/enterprise-qa-seat-proration-policy.ts';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const quote=(overrides={})=>reviewEnterpriseQaSeatProrationPrice({
 approvedMaximumCents:3000,latestProviderAmountCents:2900,
 laboratoryMaximumCents:5000,currency:'mxn',livemode:false,
 ...overrides
});
test('one-second-later Stripe TEST proration is allowed below original consented max',()=>{
 const r=quote();
 assert.equal(r.status,'within_approved_maximum');
 assert.equal(r.latestProviderAmountCents,2900);
 assert.equal(r.approvedMaximumCents,3000);
 assert.equal(r.grantsEntitlements,false);
 assert.equal(r.createsLiveCharge,false);
 assert.equal(r.mayReserveOneTestExecution,true);
});
test('exact originally consented TEST quote is allowed',()=>{
 const r=quote({latestProviderAmountCents:3000});
 assert.equal(r.latestProviderAmountCents,3000);
});
test('a provider quote 1 cent above approved maximum must fail',()=>{
 assert.throws(()=>quote({latestProviderAmountCents:3001}),
 /QA_SEAT_PRORATION_EXCEEDS_APPROVED_MAXIMUM/);
});
test('lab maximum is independently enforced, including approved maximum',()=>{
 for(const p of [
  {approvedMaximumCents:6000,latestProviderAmountCents:2900},
  {approvedMaximumCents:5000,latestProviderAmountCents:5001}
 ])assert.throws(()=>quote(p),/QA_SEAT_PRORATION_EXCEEDS_APPROVED_MAXIMUM/);
});
test('invalid, free, cross-currency and live amounts remain blocked',()=>{
 for(const p of [
  {latestProviderAmountCents:0},{latestProviderAmountCents:-1},
  {latestProviderAmountCents:NaN},{latestProviderAmountCents:1.2},
  {approvedMaximumCents:Infinity},{approvedMaximumCents:-1},
  {laboratoryMaximumCents:0},{laboratoryMaximumCents:10000001},
  {currency:'usd'},{livemode:true}
 ])assert.throws(()=>quote(p),/QA_SEAT_PRORATION_INVALID_PROVIDER_QUOTE/);
});
test('QA reserve RPC only accepts new price <= original consented maximum',()=>{
 const sql=file('docs/commercial/sql/ENTERPRISE_QA_SEAT_TEST_EXECUTION_RESERVATIONS_REVIEW_ONLY_20261105.sql');
 const patch=file('docs/commercial/sql/ENTERPRISE_QA_SEAT_APPROVED_MAX_PRORATION_PATCH_QA_ONLY_20261105.sql');
 const writer=file('lib/enterprise-qa-seat-test-execution-server.ts');
 const runner=file('scripts/enterprise-modular-offline-check.mjs');
 for(const source of [sql,patch]){
  assert.match(source,/p_expected_cents>v_request\.provider_estimate_cents/);
  assert.match(source,/v_request\.provider_estimate_cents IS NULL/);
  assert.match(source,/p_expected_cents IS NULL OR p_expected_cents<=0/);
  assert.match(source,/QA_SEAT_TEST_EXECUTION_REQUEST_NOT_READY/);
 }
 assert.match(patch,/SECURITY INVOKER/);
 assert.match(patch,/GRANT EXECUTE ON FUNCTION public\.enterprise_qa_seat_test_execution_reserve/);
 assert.doesNotMatch(patch,/CREATE TABLE|DROP TABLE|UPDATE public\.organization_module_entitlements|stripe\.subscriptions\.update/);
 assert.match(writer,/p_expected_cents:settledPrice\.latestProviderAmountCents/);
 assert.match(writer,/Number\(existing\.expected_provider_cents\)>estimate/);
 assert.match(runner,/enterprise-modular-qa-seat-proration-ceiling\.test\.mjs/);
});
