/**
 * Enterprise Modular compatibility gate with existing Garciloga contracts.
 * Pure, conservative and intentionally independent of Stripe/database.
 *
 * Never upgrades a legacy contract; unknown states require manual review.
 */
export type LegacyContractFact={
 active:boolean;validUntil:string;seatLimit:number;planName:string;
}|null;
export type LegacySubscriptionFact={
 status:string;source:string;currentPeriodEnd:string|null;livemode:boolean;
};
export type LegacySeatOrderFact={
 status:string;stripeSubscriptionId:string|null;
};
export type LegacyEntitlementFact={
 entitlementKey:string;active:boolean;validUntil:string;sources:readonly string[];
};
export type LegacyBillingFacts={
 contract:LegacyContractFact;
 subscriptions:readonly LegacySubscriptionFact[];
 seatOrders:readonly LegacySeatOrderFact[];
 entitlements:readonly LegacyEntitlementFact[];
};
export type LegacyBillingDecision={
 permitted:boolean;
 requiresOwnerReview:boolean;
 reasons:readonly string[];
 grantsEntitlements:false;
 changesExistingContract:false;
};
function validExpiry(value:string):number{
 const ms=Date.parse(value);
 if(!Number.isFinite(ms))throw Error('LEGACY_DATE_INVALID');
 return ms;
}
export function assessLegacyBillingCollision(
 facts:LegacyBillingFacts,nowEpochMs:number
):LegacyBillingDecision{
 if(!Number.isSafeInteger(nowEpochMs)||nowEpochMs<0)throw Error('INVALID_TIMESTAMP');
 const reasons:string[]=[];
 if(facts.contract){
  const c=facts.contract;
  if(typeof c.active!=='boolean'||!Number.isSafeInteger(c.seatLimit)||c.seatLimit<0||
     typeof c.planName!=='string')throw Error('LEGACY_CONTRACT_INVALID');
  const until=validExpiry(c.validUntil);
  if(c.active&&until>nowEpochMs)reasons.push('ACTIVE_LEGACY_CONTRACT');
 }
 for(const sub of facts.subscriptions){
  if(typeof sub.source!=='string'||typeof sub.status!=='string'||
     typeof sub.livemode!=='boolean')throw Error('LEGACY_SUBSCRIPTION_INVALID');
  const state=sub.status.trim().toLowerCase();
  const until=sub.currentPeriodEnd===null?null:validExpiry(sub.currentPeriodEnd);
  // Do not charge twice for a cancelled-but-still-paid period.
  const ended=state==='canceled'&&until!==null&&until<=nowEpochMs;
  if(!ended)reasons.push('EXISTING_MODULE_SUBSCRIPTION');
 }
 for(const order of facts.seatOrders){
  if(typeof order.status!=='string')throw Error('LEGACY_SEAT_ORDER_INVALID');
  const state=order.status.trim().toLowerCase();
  if(order.stripeSubscriptionId||!['canceled','failed','expired','refunded'].includes(state))
   reasons.push('EXISTING_SEAT_ORDER');
 }
 for(const entitlement of facts.entitlements){
  if(!Array.isArray(entitlement.sources)||typeof entitlement.entitlementKey!=='string'||
    typeof entitlement.active!=='boolean')throw Error('LEGACY_ENTITLEMENT_INVALID');
  if(!entitlement.active||validExpiry(entitlement.validUntil)<=nowEpochMs)continue;
  const paidPlan=/^plan_(starter|pro|enterprise)$/.test(entitlement.entitlementKey);
  const billed=entitlement.sources.some(s=>['stripe','contract','paid','commercial'].includes(s.toLowerCase()));
  if(paidPlan||billed)reasons.push('ACTIVE_PAID_ENTITLEMENTS');
 }
 const unique=[...new Set(reasons)];
 return {
  permitted:unique.length===0,
  requiresOwnerReview:unique.length>0,reasons:unique,
  grantsEntitlements:false,changesExistingContract:false
 };
}
