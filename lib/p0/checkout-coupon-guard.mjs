/** Server-only pure contract: a grant and coupon must match the checkout's real product and Stripe mode. */
const fail = code => {throw Error(code);};
export function assertCheckoutCoupon({discount,coupon,price,live,nowSeconds,interval='month'}){
 if(!discount||!coupon||!price||typeof live!=='boolean'||!Number.isSafeInteger(nowSeconds)||nowSeconds<0)fail('INVALID_COUPON_CONTEXT');
 const product=typeof price.product==='string'?price.product:price.product?.id;
 if(price.livemode!==live||coupon.livemode!==live||
    !price.active||!product?.startsWith('prod_')||
    price.billing_scheme!=='per_unit'||price.transform_quantity||
    !['month','year'].includes(interval)||price.recurring?.interval!==interval||price.recurring?.interval_count!==1||
    price.recurring?.usage_type!=='licensed')fail('STRIPE_PRICE_MISMATCH');
 if(discount.couponId!==coupon.id||coupon.valid!==true||
    coupon.percent_off!==discount.percentOff||coupon.duration!=='once')fail('STRIPE_COUPON_MISMATCH');
 // Every owner-authored live coupon is restricted to a specific Stripe product.
 // Never accept a global coupon with broader application.
 if(!Array.isArray(coupon.applies_to?.products)||!coupon.applies_to.products.includes(product))
  fail('STRIPE_COUPON_PRODUCT_MISMATCH');
 if(coupon.redeem_by!=null&&coupon.redeem_by<=nowSeconds)fail('STRIPE_COUPON_EXPIRED');
 if(coupon.max_redemptions!=null&&coupon.times_redeemed>=coupon.max_redemptions)fail('STRIPE_COUPON_EXHAUSTED');
 return Object.freeze({couponId:coupon.id,productId:product,percentOff:discount.percentOff});
}
