import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planEnterpriseQaSubscriptionLookups}
 from '../lib/enterprise-qa-test-subscription-inventory.ts';
const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const plan=(change={})=>planEnterpriseQaSubscriptionLookups({
 listedSubscriptionIds:['sub_Listed1','sub_Listed2'],
 signedAnnualSubscriptionIds:['sub_Listed1','sub_Clock1','sub_Clock2','sub_Clock1'],
 ...change
});
test('Stripe test-clock annual subscriptions missing from general list are independently retrieved',()=>{
 const r=plan();
 assert.deepEqual(r.lookupIds,['sub_Clock1','sub_Clock2']);
 assert.equal(r.truncated,false);
 assert.equal(r.neverMutatesStripe,true);
});
test('no additional provider calls when all signed annual subscriptions are already listed',()=>{
 const r=plan({signedAnnualSubscriptionIds:['sub_Listed1','sub_Listed2']});
 assert.deepEqual(r.lookupIds,[]);
 assert.equal(r.truncated,false);
});
test('over 20 distinct missing subscriptions must be flagged INCOMPLETE',()=>{
 const r=plan({signedAnnualSubscriptionIds:
  Array.from({length:25},(_,i)=>'sub_Clock'+(i+1))});
 assert.equal(r.lookupIds.length,20);
 assert.equal(r.truncated,true);
 assert.equal(new Set(r.lookupIds).size,20);
});
test('invalid IDs, unsafe counts and unscoped input fail closed',()=>{
 for(const args of [
  {maximumReads:0},{maximumReads:21},{maximumReads:1.5},
  {listedSubscriptionIds:['not_sub_id']},
  {signedAnnualSubscriptionIds:['sub_Clock1','other-tenant']},
  {signedAnnualSubscriptionIds:['']}
 ])assert.throws(()=>plan(args),/QA_SUBSCRIPTION_LOOKUP_INVALID_SCOPE/);
});
test('read-only owner diagnostics fetches only immutable paid ledger IDs and marks errors incomplete',()=>{
 const diagnostics=source('lib/enterprise-qa-seat-diagnostics-server.ts');
 const runner=source('scripts/enterprise-modular-offline-check.mjs');
 assert.match(diagnostics,/planEnterpriseQaSubscriptionLookups\(/);
 assert.match(diagnostics,/signedAnnualSubscriptionIds:termsResult\.data\.map/);
 assert.match(diagnostics,/stripe\.subscriptions\.retrieve\(id\)/);
 assert.match(diagnostics,/Promise\.allSettled/);
 assert.match(diagnostics,/lookupPlan\.truncated\|\|failedProviderLookup/);
 assert.match(diagnostics,/reviewOwnerQueue\(null\)/);
 assert.match(diagnostics,/STRIPE_TEST_SECRET_KEY/);
 assert.doesNotMatch(diagnostics,/stripe\.subscriptions\.update\(|stripe\.subscriptions\.create\(|stripe\.invoices\.pay\(|\.insert\(/);
 assert.match(runner,/enterprise-modular-qa-test-clock-subscription-inventory\.test\.mjs/);
});
