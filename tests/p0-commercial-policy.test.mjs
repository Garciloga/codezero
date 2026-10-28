import test from 'node:test';
import assert from 'node:assert/strict';
import {DISCOUNT_PERCENTAGES,selectCheckoutDiscount,assertApprovedCoupon} from '../lib/p0/commercial-policy.mjs';
import {buildUpgradePreviewIntent} from '../lib/p0/upgrade-proration.mjs';
import {visiblePrismaChapters,prismaDashboardSummary} from '../lib/p0/starter-prisma.mjs';
import {authorizedPositionScope,filterAssignedPositionActivities} from '../lib/p0/position-scope.mjs';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',c='33333333-3333-4333-8333-333333333333';
const base={id:c,percent_off:20,plan_name:'starter',scope:'user',target_user_id:a,organization_id:null,active:true,starts_at:'2026-10-27T00:00:00Z',expires_at:'2026-12-01T00:00:00Z',redemptions:0,max_redemptions:1,stripe_coupon_id:'test_coupon_20'};
const context={userId:a,organizationIds:[b],plan:'starter',at:'2026-10-28T00:00:00Z'};
test('discounts are limited to 5 through 80 in steps of five',()=>assert.deepEqual(DISCOUNT_PERCENTAGES,Array.from({length:16},(_,i)=>(i+1)*5)));
test('individual discount takes precedence over team and never stacks',()=>{
 const team={...base,id:b,scope:'team',target_user_id:null,organization_id:b,percent_off:80,stripe_coupon_id:'team_80'};
 assert.deepEqual(selectCheckoutDiscount([team,base],context),{grantId:c,percentOff:20,couponId:'test_coupon_20',scope:'user',discountDuration:'first_invoice'});
});
test('invalid, expired, revoked, exhausted, mismatched team grants are denied',()=>{
 assert.throws(()=>selectCheckoutDiscount([{...base,percent_off:81}],context));
 assert.equal(selectCheckoutDiscount([{...base,expires_at:'2026-10-27T12:00:00Z'}],context),null);
 assert.equal(selectCheckoutDiscount([{...base,active:false}],context),null);
 assert.equal(selectCheckoutDiscount([{...base,redemptions:1}],context),null);
 assert.equal(selectCheckoutDiscount([{...base,scope:'team',target_user_id:null,organization_id:c}],context),null);
});
test('only owner-approved matching, once-only Stripe coupon is accepted',()=>{
 const d=selectCheckoutDiscount([base],context);
 assert.equal(assertApprovedCoupon(d,{id:'test_coupon_20',valid:true,percent_off:20,duration:'once'}),'test_coupon_20');
 assert.throws(()=>assertApprovedCoupon(d,{id:'test_coupon_20',valid:true,percent_off:80,duration:'forever'}));
});
const snapshot={subscriptionId:'sub_abc',baseItemId:'si_one',plan:'starter',currency:'mxn',interval:'month',status:'active',pendingUpdate:false,hasUnpaidInvoice:false,quantity:1,periodStart:1000,periodEnd:2000,items:[{id:'si_one',priceId:'price_starter',quantity:1},{id:'si_extra',priceId:'price_extra',quantity:2}]};
const target={plan:'pro',currency:'mxn',interval:'month',priceId:'price_pro',prorationDate:1500};
test('upgrade only creates a preview intent and preserves addons',()=>{
 const p=buildUpgradePreviewIntent(snapshot,target);
 assert.equal(p.kind,'preview_only');assert.deepEqual(p.preservedItems,[snapshot.items[1]]);
 assert.equal(p.stripePreviewRequired,true);assert.equal(p.customerConfirmationRequired,true);
});
test('upgrade prevents wrong currency, downgrades, unpaid invoices, or stale dates',()=>{
 assert.throws(()=>buildUpgradePreviewIntent(snapshot,{...target,currency:'usd'}));
 assert.throws(()=>buildUpgradePreviewIntent({...snapshot,plan:'pro'},target));
 assert.throws(()=>buildUpgradePreviewIntent({...snapshot,hasUnpaidInvoice:true},target));
 assert.throws(()=>buildUpgradePreviewIntent(snapshot,{...target,prorationDate:2000}));
});
const chapters=[{id:'first',status:'published'},{id:'second',status:'published'},{id:'draft',status:'draft'}];
test('starter has exactly one approved chapter, free none, pro published chapters',()=>{
 assert.deepEqual(visiblePrismaChapters({plan:'starter',chapters,starterChapterId:'first'}).map(c=>c.id),['first']);
 assert.deepEqual(visiblePrismaChapters({plan:'free',chapters,starterChapterId:'first'}),[]);
 assert.deepEqual(visiblePrismaChapters({plan:'pro',chapters,starterChapterId:'first'}).map(c=>c.id),['first','second']);
});
test('dashboard progress excludes locked content and does not award certifications',()=>{
 assert.deepEqual(prismaDashboardSummary({completedStageIds:['s1','s2'],stages:[{id:'s1',chapterId:'first'},{id:'s2',chapterId:'second'}],chapters,allowedChapterIds:['first']}),{availableChapters:1,lockedChapters:2,totalStages:1,completedStages:1,progressPercent:100,certificationsGranted:false});
});
test('team position only shows exact published assigned-position activities',()=>{
 const identity={userId:a,organizationId:b,membershipActive:true},assignment={userId:a,organizationId:b,active:true,positionKey:'account_manager'};
 const scope=authorizedPositionScope(assignment,identity);
 assert.equal(scope.positionKey,'account_manager');
 assert.deepEqual(filterAssignedPositionActivities(scope,[{id:1,positionKey:'account_manager',status:'published'},{id:2,positionKey:'customer_success',status:'published'},{id:3,positionKey:'account_manager',status:'draft'}]).map(x=>x.id),[1]);
 assert.equal(authorizedPositionScope(assignment,{...identity,membershipActive:false}),null);
 assert.deepEqual(filterAssignedPositionActivities(null,[{id:1,positionKey:'account_manager',status:'published'}]),[]);
});

test('upgrade rejects Stripe IDs with valid-looking but wrong object prefixes',()=>{
 const invalid=[
  [{...snapshot,subscriptionId:'price_wrongtype'},target],
  [{...snapshot,subscriptionId:'si_wrongtype'},target],
  [{...snapshot,baseItemId:'sub_wrongtype',items:[{id:'sub_wrongtype',priceId:'price_starter',quantity:1}]},target],
  [snapshot,{...target,priceId:'si_wrongtype'}],
  [{...snapshot,items:[{id:'si_one',priceId:'sub_wrongtype',quantity:1}]},target],
  [{...snapshot,items:[{id:'price_wrongtype',priceId:'price_starter',quantity:1},{id:'si_one',priceId:'price_starter',quantity:1}]},target]
 ];
 for(const [source,upgrade] of invalid)
  assert.throws(()=>buildUpgradePreviewIntent(source,upgrade),/INVALID_STRIPE_REFERENCE|INVALID_SUBSCRIPTION_ITEMS/);
});
