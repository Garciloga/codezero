export function assertCheckoutCoupon(args:{
 discount:{couponId:string;percentOff:number};
 coupon:{id:string;livemode:boolean;valid:boolean;percent_off:number|null;duration:string;redeem_by?:number|null;max_redemptions?:number|null;times_redeemed?:number;applies_to?:{products?:string[]}|null};
 price:{livemode:boolean;active:boolean;product:string|{id:string};billing_scheme:string;transform_quantity?:unknown;recurring?:{interval:string;interval_count:number;usage_type?:string}|null};
 live:boolean;nowSeconds:number;interval?:'month'|'year';
}):Readonly<{couponId:string;productId:string;percentOff:number}>;
