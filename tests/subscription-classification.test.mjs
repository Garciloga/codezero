import test from 'node:test';import assert from 'node:assert/strict';import {classifySubscription, verifiedCheckoutPlan} from '../lib/subscription-classification.ts';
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
