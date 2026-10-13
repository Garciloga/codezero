/**
 * B01-B10 · draft-only enterprise billing decision. Pure, no DB/Stripe calls.
 * NOT wired to routes, RLS or the live seat sync RPC. A caller must independently
 * verify Stripe TEST signature, refetch provider objects and lock the order row.
 */
export type CompanyOrderSnapshot = {
  orderId:string; organizationId:string|null;
  customerId:string|null; subscriptionId:string|null;
  grantedSeats:number; usedSeats:number; plan:"starter"|"pro"|null;
  paidThrough:string|null;
};
export type SeatInvoiceLine = {
  priceId:string; quantity:number|null; periodStart:string; periodEnd:string;
};
export type VerifiedSeatInvoice = {
  id:string; status:string; livemode:boolean; customerId:string;
  subscriptionId:string; lines:readonly SeatInvoiceLine[];
};
export type VerifiedSeatSubscription = {
  id:string; customerId:string; latestInvoiceId:string|null;
  status:string; livemode:boolean; pendingUpdate:boolean;
  basePriceId:string; baseQuantity:number|null;
  basePeriodStart:string; basePeriodEnd:string;
};
export type SeatDecision =
 | {action:"grant";plan:"starter"|"pro";seats:number;paidThrough:string}
 | {action:"retain"|"ignore";reason:string};

const stripeId=(value:string,prefix:string)=>
 new RegExp("^"+prefix+"_[A-Za-z0-9]+$").test(value);
const iso=(value:string|null)=>{
 if(!value)return null;
 const ms=Date.parse(value);
 return Number.isFinite(ms)&&new Date(ms).toISOString()===value?ms:null;
};
const quantity=(n:number|null):n is number=>
 Number.isSafeInteger(n)&&n!==null&&n>=5&&n<=100000;

/** Fail closed on foreign organization, order, customer or subscription. */
export function decideDraftCompanySeatGrant(input:{
 order:CompanyOrderSnapshot; expectedOrderId:string;
 expectedOrganizationId:string|null; invoice:VerifiedSeatInvoice;
 subscription:VerifiedSeatSubscription;
 allowedBasePricePlans:Readonly<Record<string,"starter"|"pro">>;
 nowMs:number;
}):SeatDecision{
 const {order,expectedOrderId,expectedOrganizationId,invoice,subscription,
  allowedBasePricePlans,nowMs}=input;
 if(order.orderId!==expectedOrderId||order.organizationId!==expectedOrganizationId||
   !expectedOrderId||!Number.isFinite(nowMs))
  return {action:"ignore",reason:"order_or_tenant_mismatch"};
 if(invoice.livemode!==false||subscription.livemode!==false)
  return {action:"ignore",reason:"test_mode_required"};
 if(!stripeId(invoice.id,"in")||!stripeId(invoice.customerId,"cus")||
   !stripeId(invoice.subscriptionId,"sub")||
   !stripeId(subscription.id,"sub")||!stripeId(subscription.customerId,"cus")||
   invoice.customerId!==subscription.customerId||
   invoice.subscriptionId!==subscription.id||
   (order.customerId!==null&&order.customerId!==subscription.customerId)||
   (order.subscriptionId!==null&&order.subscriptionId!==subscription.id))
  return {action:"ignore",reason:"owner_mismatch"};
 if(subscription.latestInvoiceId!==invoice.id)
  return {action:"ignore",reason:"stale_invoice"};
 if(subscription.pendingUpdate)
  return {action:"retain",reason:"pending_change"};
 if(invoice.status!=="paid"||subscription.status!=="active")
  return {action:"retain",reason:"unpaid_or_inactive"};
 const baseLines=invoice.lines.filter(line=>
   Object.hasOwn(allowedBasePricePlans,line.priceId));
 if(baseLines.length!==1||baseLines[0].priceId!==subscription.basePriceId)
  return {action:"ignore",reason:"ambiguous_or_missing_base_price"};
 const line=baseLines[0],plan=allowedBasePricePlans[line.priceId];
 if(!plan||!quantity(line.quantity)||!quantity(subscription.baseQuantity)||
   line.quantity!==subscription.baseQuantity)
  return {action:"ignore",reason:"quantity_unverified"};
 if(line.periodStart!==subscription.basePeriodStart||
   line.periodEnd!==subscription.basePeriodEnd)
  return {action:"ignore",reason:"invoice_period_mismatch"};
 const start=iso(line.periodStart),end=iso(line.periodEnd);
 if(start===null||end===null||end<=start||
   end-start>370*86400000||nowMs<start||nowMs>=end)
  return {action:"ignore",reason:"invalid_or_expired_period"};
 if(!Number.isSafeInteger(order.usedSeats)||order.usedSeats<0||
   !Number.isSafeInteger(order.grantedSeats)||order.grantedSeats<0||
   order.usedSeats>line.quantity)
  return {action:"ignore",reason:"seats_below_usage"};
 const previous=iso(order.paidThrough);
 if(order.paidThrough!==null&&previous===null)
  return {action:"ignore",reason:"corrupt_prior_entitlement"};
 if(previous!==null&&(previous>end||
   (previous===end&&order.grantedSeats===line.quantity&&order.plan===plan)))
  return {action:"retain",reason:"already_paid"};
 return {action:"grant",plan,seats:line.quantity,paidThrough:line.periodEnd};
}

/** UI/action guard only. Never substitute this for DB RLS/role verification. */
export function mayManageCompanyBilling(input:{
 requestedOrganizationId:string; membershipOrganizationId:string;
 membershipActive:boolean; membershipRole:string; profileStatus:string;
 platformRole:string;
}):boolean{
 return Boolean(input.requestedOrganizationId)&&
 input.requestedOrganizationId===input.membershipOrganizationId&&
 input.membershipActive===true&&input.profileStatus==="active"&&
 input.platformRole!=="owner"&&
 (input.membershipRole==="owner"||input.membershipRole==="admin");
}
