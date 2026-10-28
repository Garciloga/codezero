export type TestStripeCoupon={id:string;valid:boolean;percent_off:number|null;duration:string;
 redeem_by?:number|null;max_redemptions?:number|null;times_redeemed?:number;
 applies_to?:{products?:string[]}|null};
export type TestStripePrice={id:string;active:boolean;product:string|{id:string};
 currency:string;billing_scheme:string;unit_amount:number|null;
 recurring?:{interval:string;interval_count:number;usage_type:string}|null};
export function assertTestCouponForPlan(args:{
 coupon:TestStripeCoupon;price:TestStripePrice;couponId:string;priceId:string;
 percentOff:number;nowSeconds:number
}):Readonly<{couponId:string;priceId:string;productId:string;percentOff:number}>;
