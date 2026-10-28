/** Pure Stripe TEST coupon/plan product contract. No network or mutations. */
const fail=code=>{throw Error(code);};
export function assertTestCouponForPlan({coupon,price,couponId,priceId,percentOff,nowSeconds}){
 if(!coupon||!price||!Number.isSafeInteger(nowSeconds)||nowSeconds<0||
    typeof couponId!=='string'||!/^[-_a-zA-Z0-9]{3,128}$/.test(couponId)||
    typeof priceId!=='string'||!/^price_[-_a-zA-Z0-9]+$/.test(priceId)||
    !Number.isInteger(percentOff)||percentOff<5||percentOff>80||percentOff%5!==0)
  fail('INVALID_COUPON_CONTEXT');
 if(coupon.id!==couponId||coupon.valid!==true||
    coupon.percent_off!==percentOff||coupon.duration!=='once')
  fail('STRIPE_TEST_COUPON_MISMATCH');
 if(coupon.redeem_by!=null&&(!Number.isSafeInteger(coupon.redeem_by)||coupon.redeem_by<=nowSeconds))
  fail('STRIPE_TEST_COUPON_EXPIRED');
 if(coupon.max_redemptions!=null&&(!Number.isSafeInteger(coupon.max_redemptions)||
    !Number.isSafeInteger(coupon.times_redeemed)||coupon.times_redeemed>=coupon.max_redemptions))
  fail('STRIPE_TEST_COUPON_CAP_EXCEEDED');
 const product=typeof price.product==='string'?price.product:price.product?.id;
 if(price.id!==priceId||price.active!==true||typeof product!=='string'||!product.startsWith('prod_')||
    !['mxn','usd'].includes(price.currency)||price.billing_scheme!=='per_unit'||
    !Number.isSafeInteger(price.unit_amount)||price.unit_amount<=0||
    price.recurring?.interval!=='month'||price.recurring?.interval_count!==1||
    price.recurring?.usage_type!=='licensed')
  fail('STRIPE_TEST_PRICE_INVALID');
 const eligibleProducts=coupon.applies_to?.products;
 if(eligibleProducts!==undefined){
  if(!Array.isArray(eligibleProducts)||!eligibleProducts.includes(product))
   fail('STRIPE_TEST_COUPON_PRODUCT_MISMATCH');
 }
 return Object.freeze({couponId,priceId,productId:product,percentOff});
}
