import test from 'node:test';
import assert from 'node:assert/strict';
import { BUSINESS_MODULE_PRICES, quoteBusinessSubscription } from '../lib/business-intelligence/pricing.ts';
test('base charges seats beyond five plus selected modules, all in MXN cents', () => {
  const quote=quoteBusinessSubscription({tier:'base',seats:20,modules:['quality','handoff']});
  assert.equal(quote.baseMonthlyCents,39900);
  assert.equal(quote.extraSeatMonthlyCents,73500);
  assert.equal(quote.extraModuleMonthlyCents,54800);
  assert.equal(quote.totalMonthlyCents,168200);
  assert.equal(quote.currency,'MXN');
});
test('bundles include two/six modules, additional modules are add-ons', () => {
  assert.equal(quoteBusinessSubscription({tier:'select',seats:5,modules:['quality','handoff']}).totalMonthlyCents,89900);
  assert.equal(quoteBusinessSubscription({tier:'select',seats:5,modules:['quality','handoff','voice']}).totalMonthlyCents,109800);
  assert.equal(quoteBusinessSubscription({tier:'growth',seats:20,modules:['quality','handoff']}).totalMonthlyCents,214400);
});
test('enterprise includes all modules and charges only additional seats', () => {
  const quote=quoteBusinessSubscription({tier:'enterprise',seats:30});
  assert.equal(quote.modules.length,Object.keys(BUSINESS_MODULE_PRICES).length);
  assert.equal(quote.totalMonthlyCents,374400);
  assert.equal(quote.extraModuleMonthlyCents,0);
});
test('rejects unknown tiers, invalid seats, duplicates, and unknown modules', () => {
  for(const tier of ['free','legacy','__proto__']) assert.throws(()=>quoteBusinessSubscription({tier,seats:5}),/BUSINESS_UNKNOWN_TIER/);
  for(const seats of [0,-1,1.5,Infinity,NaN,10001]) assert.throws(()=>quoteBusinessSubscription({tier:'base',seats}),/BUSINESS_INVALID_SEATS/);
  for(const modules of [['quality','quality'],['unknown'],['__proto__']]) assert.throws(()=>quoteBusinessSubscription({tier:'base',seats:5,modules}),/BUSINESS_INVALID_MODULES/);
});
