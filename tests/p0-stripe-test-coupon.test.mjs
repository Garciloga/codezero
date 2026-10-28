import test from 'node:test';
import assert from 'node:assert/strict';
import {assertTestCouponForPlan} from '../lib/p0/stripe-test-coupon.mjs';
const coupon={id:'coupon_20',valid:true,percent_off:20,duration:'once',
 times_redeemed:1,max_redemptions:2,applies_to:{products:['prod_starter']},
 redeem_by:2040000000};
const price={id:'price_teststarter',active:true,product:'prod_starter',currency:'usd',
 billing_scheme:'per_unit',unit_amount:1200,
 recurring:{interval:'month',interval_count:1,usage_type:'licensed'}};
const sample={coupon,price,couponId:'coupon_20',priceId:'price_teststarter',
 percentOff:20,nowSeconds:1793059200};
test('eligible Test coupon matches exact plan product, percentage and one invoice',()=>{
 const verified=assertTestCouponForPlan(sample);
 assert.deepEqual(verified,{couponId:'coupon_20',priceId:'price_teststarter',
 productId:'prod_starter',percentOff:20});
 assert.equal(assertTestCouponForPlan({...sample,price:{...price,product:{id:'prod_starter'}}}).productId,'prod_starter');
});
test('product restrictions cannot silently authorize discount on a different plan',()=>{
 for(const bad of [
  {...sample,price:{...price,product:'prod_pro'}},
  {...sample,coupon:{...coupon,applies_to:{products:[]}}},
  {...sample,coupon:{...coupon,applies_to:{products:['prod_pro']}}},
  {...sample,priceId:'price_testpro'}
 ])assert.throws(()=>assertTestCouponForPlan(bad));
});
test('expired, exhausted, live-incompatible or mispriced Test coupon is rejected',()=>{
 for(const bad of [
  {...sample,coupon:{...coupon,valid:false}},
  {...sample,coupon:{...coupon,percent_off:25}},
  {...sample,coupon:{...coupon,duration:'forever'}},
  {...sample,coupon:{...coupon,redeem_by:1793059199}},
  {...sample,coupon:{...coupon,times_redeemed:2}},
  {...sample,price:{...price,active:false}},
  {...sample,price:{...price,unit_amount:0}},
  {...sample,price:{...price,recurring:{...price.recurring,interval:'year'}}}
 ])assert.throws(()=>assertTestCouponForPlan(bad));
});
test('general once-only coupons without product restriction can apply to configured plan',()=>{
 const result=assertTestCouponForPlan({...sample,coupon:{id:coupon.id,valid:true,percent_off:20,duration:'once'}});
 assert.equal(result.priceId,price.id);
});
