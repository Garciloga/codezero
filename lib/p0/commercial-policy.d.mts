export type DiscountGrant={
 id:string;scope:'user'|'team';target_user_id:string|null;organization_id:string|null;
 plan_name:'starter'|'pro';percent_off:number;active:boolean;starts_at:string;expires_at:string|null;
 redemptions:number;max_redemptions:number|null;stripe_coupon_id:string;
};
export type SelectedDiscount = Readonly<{grantId:string;percentOff:number;couponId:string;scope:'user'|'team';discountDuration:'first_invoice'}>;
export const DISCOUNT_PERCENTAGES:readonly number[];
export function validateDiscountGrant(grant:DiscountGrant):DiscountGrant;
export function selectCheckoutDiscount(grants:DiscountGrant[],context:{userId:string;organizationIds:string[];plan:'starter'|'pro';at:string}):SelectedDiscount|null;
export function assertApprovedCoupon(discount:SelectedDiscount,coupon:{id:string;valid:boolean;percent_off:number;duration:string}):string;