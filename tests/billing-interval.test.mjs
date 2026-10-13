import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const compiled = ts.transpileModule(fs.readFileSync('lib/billing-interval.ts', 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const loaded = {exports: {}};
new Function('module', 'exports', compiled)(loaded, loaded.exports);
const {parseBillingInterval, basePriceId, annualBillingConfigured, basePriceToPlan, verifiedBasePriceId} = loaded.exports;

const monthly = {STRIPE_STARTER_PRICE_ID: 'price_s_m', STRIPE_PRO_PRICE_ID: 'price_p_m', STRIPE_ENTERPRISE_PRICE_ID: 'price_e'};
const annual = {...monthly, STRIPE_STARTER_ANNUAL_PRICE_ID: 'price_s_y', STRIPE_PRO_ANNUAL_PRICE_ID: 'price_p_y'};

test('a missing interval means monthly and anything unknown is rejected', () => {
  for (const value of [undefined, null, '', 'month']) assert.equal(parseBillingInterval(value), 'month');
  assert.equal(parseBillingInterval('year'), 'year');
  for (const value of ['annual', 'YEAR', 12, {}, ['year']]) assert.equal(parseBillingInterval(value), null);
});

test('annual stays dormant until both annual prices exist', () => {
  assert.equal(annualBillingConfigured(monthly), false);
  assert.equal(annualBillingConfigured({...monthly, STRIPE_STARTER_ANNUAL_PRICE_ID: 'price_s_y'}), false);
  assert.equal(annualBillingConfigured({...annual, STRIPE_PRO_ANNUAL_PRICE_ID: '  '}), false);
  assert.equal(annualBillingConfigured(annual), true);
  // Annual availability must not advertise a plan that checkout rejects.
  assert.equal(annualBillingConfigured({...annual, STRIPE_PRO_ANNUAL_PRICE_ID: 'price_s_y'}), false);
  assert.equal(annualBillingConfigured({...annual, STRIPE_PRO_ANNUAL_PRICE_ID: 'price_s_m'}), false);
  assert.equal(annualBillingConfigured({...annual, STRIPE_ENTERPRISE_PRICE_ID: 'price_p_y'}), false);
  // A collision confined to a monthly ID does not hide valid, independent annual prices.
  assert.equal(annualBillingConfigured({...annual, STRIPE_PRO_PRICE_ID: 'price_s_m'}), true);
  assert.equal(basePriceId('starter', 'year', monthly), null);
  assert.equal(basePriceId('pro', 'year', annual), 'price_p_y');
  assert.equal(basePriceId('starter', 'month', annual), 'price_s_m');
});

test('webhook map resolves monthly and annual prices to the same plan and skips unset ones', () => {
  assert.deepEqual(basePriceToPlan(annual), {price_s_m: 'starter', price_s_y: 'starter', price_p_m: 'pro', price_p_y: 'pro', price_e: 'enterprise'});
  assert.deepEqual(basePriceToPlan({STRIPE_PRO_PRICE_ID: 'price_p_m'}), {price_p_m: 'pro'});
  assert.equal(Object.hasOwn(basePriceToPlan({}), ''), false);
});

test('conflicting price IDs across tiers fail closed, including enterprise collisions', () => {
  const collision = {...annual, STRIPE_PRO_PRICE_ID: 'price_s_m'};
  const map = basePriceToPlan(collision);
  assert.equal(Object.hasOwn(map, 'price_s_m'), false);
  assert.equal(map.price_p_y, 'pro');
  assert.equal(verifiedBasePriceId('starter', 'month', collision), null);
  assert.equal(verifiedBasePriceId('pro', 'month', collision), null);
  assert.equal(verifiedBasePriceId('pro', 'year', collision), 'price_p_y');

  const enterpriseCollision = {...annual, STRIPE_ENTERPRISE_PRICE_ID: 'price_s_y'};
  assert.equal(Object.hasOwn(basePriceToPlan(enterpriseCollision), 'price_s_y'), false);
  assert.equal(verifiedBasePriceId('starter', 'year', enterpriseCollision), null);
  assert.equal(verifiedBasePriceId('starter', 'month', enterpriseCollision), 'price_s_m');
});

test('annual checkout never reuses the same plan\'s monthly Stripe Price ID', () => {
  const sameTier = {...annual, STRIPE_STARTER_ANNUAL_PRICE_ID: 'price_s_m'};
  assert.equal(basePriceToPlan(sameTier).price_s_m, 'starter');
  assert.equal(verifiedBasePriceId('starter', 'month', sameTier), 'price_s_m');
  assert.equal(verifiedBasePriceId('starter', 'year', sameTier), null);
  assert.equal(annualBillingConfigured(sameTier), false);
  assert.equal(verifiedBasePriceId('pro', 'year', sameTier), 'price_p_y');
  assert.equal(verifiedBasePriceId('pro', 'month', sameTier), 'price_p_m');

  const other = {...annual, STRIPE_PRO_ANNUAL_PRICE_ID: 'price_p_m'};
  assert.equal(verifiedBasePriceId('pro', 'year', other), null);
  assert.equal(verifiedBasePriceId('pro', 'month', other), 'price_p_m');
  assert.equal(annualBillingConfigured(other), false);
});
