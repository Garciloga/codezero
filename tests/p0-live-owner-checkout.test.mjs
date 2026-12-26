import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertCheckoutCoupon} from '../lib/p0/checkout-coupon-guard.mjs';

const coupon={id:'coupon_owner_20',livemode:true,valid:true,percent_off:20,duration:'once',redeem_by:null,max_redemptions:2,times_redeemed:0,applies_to:{products:['prod_starter']}};
const price={id:'price_starter',livemode:true,active:true,product:'prod_starter',currency:'mxn',billing_scheme:'per_unit',transform_quantity:null,recurring:{interval:'month',interval_count:1,usage_type:'licensed'}};
const discount={couponId:'coupon_owner_20',percentOff:20};
const context={coupon,price,discount,live:true,nowSeconds:1_800_000_000};
const code=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('only owner-authorized product-specific once-only live coupon is accepted',()=>{
 assert.deepEqual(assertCheckoutCoupon(context),{couponId:'coupon_owner_20',productId:'prod_starter',percentOff:20});
 for(const mutation of [
  {coupon:{...coupon,livemode:false}},
  {coupon:{...coupon,percent_off:15}},
  {coupon:{...coupon,duration:'forever'}},
  {coupon:{...coupon,valid:false}},
  {coupon:{...coupon,applies_to:null}},
  {coupon:{...coupon,applies_to:{products:['prod_pro']}}},
  {coupon:{...coupon,redeem_by:1_799_999_999}},
  {coupon:{...coupon,max_redemptions:1,times_redeemed:1}},
  {price:{...price,product:'prod_other'}},
  {price:{...price,livemode:false}},
  {price:{...price,recurring:{...price.recurring,interval:'year'}}},
  {discount:{...discount,percentOff:80}},
 ]){
   assert.throws(()=>assertCheckoutCoupon({...context,...mutation}));
 }
});
test('discounted Checkout uses a separate production kill switch and server-only owner grants',()=>{
 const checkout=code('app/api/stripe/checkout/route.ts');
 const seats=code('app/api/stripe/seats/route.ts');
 assert.match(checkout,/workspaceProductionEnabled\(\)/);
 assert.match(checkout,/GARCILOGA_P0_DISCOUNT_LIVE_CHECKOUT/);
 assert.match(checkout,/GARCILOGA_P0_DISCOUNT_OWNER/);
 assert.match(checkout,/currency === 'mxn'/);
 assert.match(checkout,/eligibleDiscount\(/);
 assert.match(checkout,/p0_discount_reserve_checkout/);
 assert.match(checkout,/p0_discount_release_checkout/);
 assert.match(checkout,/assertCheckoutCoupon\(/);
 assert.match(seats,/workspaceProductionEnabled\(\)/);
 assert.match(seats,/GARCILOGA_P0_DISCOUNT_LIVE_CHECKOUT/);
 assert.match(seats,/p0_discount_reserve_checkout/);
 assert.match(seats,/assertCheckoutCoupon\(/);
 assert.ok(seats.indexOf('if(profile.stripe_subscription_id){')<seats.indexOf('let discount:'));
});
test('customer is shown a quote before consent and webhook captures only signed paid sessions',()=>{
 const checkout=code('app/checkout/page.tsx');
 const webhook=code('app/api/stripe/webhook/route.ts');
 assert.match(checkout,/checkoutRequestId:requestId.current/);
 assert.match(checkout,/Descuento autorizado por Garciloga/);
 assert.match(checkout,/solo para la primera factura/i);
 assert.match(webhook,/SEAT_DISCOUNT_BINDING_INVALID/);
 assert.match(webhook,/session.payment_status === 'paid'/);
 assert.match(webhook,/p0_discount_capture_checkout/);
});
test('read-only quote is permissioned and computed from server-approved prices',()=>{
 const preview=code('app/api/p0/discount-preview/route.ts');
 assert.match(preview,/workspaceProductionEnabled\(\)/);
 assert.match(preview,/eligibleDiscount\(/);
 assert.match(preview,/monthlyAmount\(plan,currency\)\*seats/);
 assert.match(preview,/estimateOnly:true/);
});
