import test from 'node:test';import assert from 'node:assert/strict';import {classifySubscription, verifiedCheckoutPlan} from '../lib/subscription-classification.ts';
import {basePriceToPlan, verifiedBasePriceId} from '../lib/billing-interval.ts';
const base={starter:'starter',pro:'pro'},tutor=new Set(['intro','renewal']);const items=(...prices)=>prices.map(id=>({price:{id}}));
test('combined subscriptions remain a base plan regardless of item order',()=>{for(const order of [items('intro','starter'),items('starter','intro')]){const r=classifySubscription(order,base,tutor);assert.equal(r.basePlan,'starter');assert.equal(r.legacyTutor,false);assert.equal(r.tutorItem.price.id,'intro');}});
test('legacy Tutor, unrelated and ambiguous subscriptions cannot become a guessed base plan',()=>{assert.equal(classifySubscription(items('renewal'),base,tutor).legacyTutor,true);assert.equal(classifySubscription(items('other'),base,tutor).basePlan,null);assert.equal(classifySubscription(items('starter','pro'),base,tutor).ambiguousBase,true);});

test('paid Checkout requires actual subscription price to match claimed tier',()=>{
 const base={price_starter:'starter',price_pro:'pro',price_enterprise:'enterprise'};
 const tutor=new Set(['price_tutor']);
 const items=(...ids)=>ids.map(id=>({price:{id}}));
 assert.equal(verifiedCheckoutPlan('starter',items('price_starter'),base,tutor),'starter');
 assert.equal(verifiedCheckoutPlan('pro',items('price_pro','price_tutor'),base,tutor),'pro');
 assert.equal(verifiedCheckoutPlan('enterprise',items('price_enterprise'),base,tutor),'enterprise');
 assert.equal(verifiedCheckoutPlan('pro',items('price_starter'),base,tutor),null);
 assert.equal(verifiedCheckoutPlan('starter',items('price_pro'),base,tutor),null);
 assert.equal(verifiedCheckoutPlan('starter',items('price_starter','price_pro'),base,tutor),null);
 assert.equal(verifiedCheckoutPlan('starter',items('price_unknown'),base,tutor),null);
 assert.equal(verifiedCheckoutPlan('starter',items('price_tutor'),base,tutor),null);
 assert.equal(verifiedCheckoutPlan('starter',items(),base,tutor),null);
 assert.equal(verifiedCheckoutPlan('free',items('price_starter'),base,tutor),null);
 assert.equal(verifiedCheckoutPlan(undefined,items('price_starter'),base,tutor),null);
});

test('integrated checkout and webhook reject ambiguous shared prices across plan tiers', () => {
 const env = {
  STRIPE_STARTER_PRICE_ID: 'price_shared',
  STRIPE_PRO_PRICE_ID: 'price_shared',
  STRIPE_STARTER_ANNUAL_PRICE_ID: 'price_starter_year',
  STRIPE_PRO_ANNUAL_PRICE_ID: 'price_pro_year',
  STRIPE_ENTERPRISE_PRICE_ID: 'price_enterprise'
 };
 const actual = basePriceToPlan(env);
 assert.equal(Object.hasOwn(actual,'price_shared'),false);
 for(const plan of ['starter','pro']){
  assert.equal(verifiedBasePriceId(plan,'month',env),null);
  assert.equal(verifiedCheckoutPlan(plan,items('price_shared'),actual,tutor),null);
 }
 assert.equal(verifiedBasePriceId('starter','year',env),'price_starter_year');
 assert.equal(verifiedBasePriceId('pro','year',env),'price_pro_year');
 assert.equal(verifiedCheckoutPlan('starter',items('price_starter_year'),actual,tutor),'starter');
 assert.equal(verifiedCheckoutPlan('pro',items('price_pro_year','intro'),actual,tutor),'pro');
 assert.equal(verifiedCheckoutPlan('starter',items('price_pro_year'),actual,tutor),null);
 assert.equal(verifiedCheckoutPlan('pro',items('price_starter_year'),actual,tutor),null);
 assert.equal(verifiedCheckoutPlan('pro',items('price_starter_year','price_pro_year'),actual,tutor),null);
 const enterpriseCollision = {...env,STRIPE_ENTERPRISE_PRICE_ID:'price_pro_year'};
 const enterpriseMap = basePriceToPlan(enterpriseCollision);
 assert.equal(Object.hasOwn(enterpriseMap,'price_pro_year'),false);
 assert.equal(verifiedBasePriceId('pro','year',enterpriseCollision),null);
 assert.equal(verifiedCheckoutPlan('enterprise',items('price_pro_year'),enterpriseMap,tutor),null);
});
