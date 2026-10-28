const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(s)&&Number.isFinite(Date.parse(s));
const trim=s=>typeof s==='string'?s.trim():'';
export function parseDiscountAuthoringInput(value,now=new Date().toISOString()){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_INPUT');
 if(!UUID.test(value.requestId??''))throw Error('INVALID_REQUEST_ID');
 if(!['user','team'].includes(value.scope)||!['starter','pro'].includes(value.plan))throw Error('INVALID_SCOPE_OR_PLAN');
 if(!Number.isInteger(value.percentOff)||value.percentOff<5||value.percentOff>80||value.percentOff%5!==0)throw Error('INVALID_PERCENTAGE');
 const recipient=value.scope==='user'?value.userId:value.organizationId;
 if(!UUID.test(recipient??''))throw Error('INVALID_RECIPIENT');
 if(value.scope==='user'&&value.organizationId!=null||value.scope==='team'&&value.userId!=null)throw Error('AMBIGUOUS_RECIPIENT');
 const couponId=trim(value.couponId);
 if(!/^[a-zA-Z0-9_-]{3,128}$/.test(couponId))throw Error('INVALID_COUPON_ID');
 if(!date(now)||!date(value.startsAt)||value.expiresAt!=null&&!date(value.expiresAt))throw Error('INVALID_DATE');
 if(Date.parse(value.startsAt)<Date.parse(now)-300000)throw Error('START_DATE_IN_PAST');
 if(value.expiresAt!=null&&Date.parse(value.expiresAt)<=Date.parse(value.startsAt))throw Error('INVALID_DATE_WINDOW');
 if(value.expiresAt!=null&&Date.parse(value.expiresAt)<=Date.parse(now))throw Error('DISCOUNT_ALREADY_EXPIRED');
 if(value.maxRedemptions!=null&&(!Number.isInteger(value.maxRedemptions)||value.maxRedemptions<1||value.maxRedemptions>10000))throw Error('INVALID_LIMIT');
 return Object.freeze({
  requestId:value.requestId,scope:value.scope,plan:value.plan,percentOff:value.percentOff,
  userId:value.scope==='user'?recipient:null,organizationId:value.scope==='team'?recipient:null,
  startsAt:value.startsAt,expiresAt:value.expiresAt??null,couponId,maxRedemptions:value.maxRedemptions??null
 });
}
