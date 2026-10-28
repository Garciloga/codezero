/** P0: pure purchase policy. Checkout input never grants discounts. */
export const DISCOUNT_PERCENTAGES=Object.freeze(Array.from({length:16},(_,i)=>(i+1)*5));
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLANS=new Set(['starter','pro']);
const validDate=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&/^\d{4}-\d{2}-\d{2}T/.test(v);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function validateDiscountGrant(grant){
 if(!object(grant)||!UUID.test(grant.id??'')||!DISCOUNT_PERCENTAGES.includes(grant.percent_off))throw Error('INVALID_DISCOUNT');
 if(!PLANS.has(grant.plan_name)||!['user','team'].includes(grant.scope))throw Error('INVALID_DISCOUNT_TARGET');
 if(!UUID.test(grant.scope==='user'?grant.target_user_id??'':grant.organization_id??''))throw Error('INVALID_DISCOUNT_TARGET');
 if(grant.scope==='user'&&grant.organization_id!=null)throw Error('AMBIGUOUS_DISCOUNT_SCOPE');
 if(grant.scope==='team'&&grant.target_user_id!=null)throw Error('AMBIGUOUS_DISCOUNT_SCOPE');
 if(grant.active!==true&&grant.active!==false)throw Error('INVALID_DISCOUNT_STATE');
 if(!validDate(grant.starts_at)||(grant.expires_at!=null&&(!validDate(grant.expires_at)||Date.parse(grant.expires_at)<=Date.parse(grant.starts_at))))throw Error('INVALID_DISCOUNT_WINDOW');
 if(grant.redemptions!=null&&(!Number.isSafeInteger(grant.redemptions)||grant.redemptions<0))throw Error('INVALID_DISCOUNT_REDEMPTIONS');
 if(grant.max_redemptions!=null&&(!Number.isSafeInteger(grant.max_redemptions)||grant.max_redemptions<1))throw Error('INVALID_DISCOUNT_REDEMPTIONS');
 if(typeof grant.stripe_coupon_id!=='string'||!/^([a-zA-Z0-9_-]{3,128})$/.test(grant.stripe_coupon_id))throw Error('MISSING_APPROVED_COUPON');
 return grant;
}
export function selectCheckoutDiscount(grants,context){
 if(!Array.isArray(grants)||!object(context)||!UUID.test(context.userId??'')||!PLANS.has(context.plan)||!validDate(context.at))throw Error('INVALID_CHECKOUT_CONTEXT');
 if(!Array.isArray(context.organizationIds)||!context.organizationIds.every(x=>UUID.test(x)))throw Error('INVALID_TEAM_MEMBERSHIP');
 const memberships=new Set(context.organizationIds),at=Date.parse(context.at);
 const eligible=grants.map(validateDiscountGrant).filter(grant=>grant.active&&grant.plan_name===context.plan&&Date.parse(grant.starts_at)<=at&&(grant.expires_at==null||Date.parse(grant.expires_at)>at)&&(grant.max_redemptions==null||(grant.redemptions??0)<grant.max_redemptions)&&(grant.scope==='user'?grant.target_user_id===context.userId:memberships.has(grant.organization_id)));
 eligible.sort((a,b)=>Number(b.scope==='user')-Number(a.scope==='user')||b.percent_off-a.percent_off||Date.parse(b.starts_at)-Date.parse(a.starts_at)||a.id.localeCompare(b.id));
 const winner=eligible[0];return winner?Object.freeze({grantId:winner.id,percentOff:winner.percent_off,couponId:winner.stripe_coupon_id,scope:winner.scope,discountDuration:'first_invoice'}):null;
}
export function assertApprovedCoupon(discount,coupon){
 if(!discount||!object(coupon)||coupon.id!==discount.couponId||coupon.valid!==true||coupon.percent_off!==discount.percentOff||coupon.duration!=='once')throw Error('STRIPE_COUPON_MISMATCH');
 return discount.couponId;
}
