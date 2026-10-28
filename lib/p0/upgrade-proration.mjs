/** Preview-only upgrade contract. Stripe invoice preview is authoritative. */
const STRIPE_ID=Object.freeze({subscription:/^sub_[a-zA-Z0-9_]+$/,item:/^si_[a-zA-Z0-9_]+$/,price:/^price_[a-zA-Z0-9_]+$/});
const PLANS=['starter','pro'];
export function buildUpgradePreviewIntent(snapshot,target){
 if(!snapshot||!target||!STRIPE_ID.subscription.test(snapshot.subscriptionId??'')||!STRIPE_ID.item.test(snapshot.baseItemId??'')||!STRIPE_ID.price.test(target.priceId??''))throw Error('INVALID_STRIPE_REFERENCE');
 if(!PLANS.includes(snapshot.plan)||!PLANS.includes(target.plan)||PLANS.indexOf(target.plan)<=PLANS.indexOf(snapshot.plan))throw Error('NOT_AN_UPGRADE');
 if(!['mxn','usd'].includes(snapshot.currency)||target.currency!==snapshot.currency||!['month','year'].includes(snapshot.interval)||target.interval!==snapshot.interval)throw Error('CURRENCY_OR_INTERVAL_MISMATCH');
 if(snapshot.status!=='active'||snapshot.pendingUpdate||snapshot.hasUnpaidInvoice||snapshot.quantity!==1||!Array.isArray(snapshot.items)||snapshot.items.filter(i=>i.id===snapshot.baseItemId).length!==1)throw Error('SUBSCRIPTION_REQUIRES_RECONCILIATION');
 if(!Number.isSafeInteger(snapshot.periodStart)||!Number.isSafeInteger(snapshot.periodEnd)||snapshot.periodEnd<=snapshot.periodStart||!Number.isSafeInteger(target.prorationDate)||target.prorationDate<snapshot.periodStart||target.prorationDate>=snapshot.periodEnd)throw Error('INVALID_PRORATION_DATE');
 if(snapshot.items.some(i=>!STRIPE_ID.item.test(i.id??'')||!STRIPE_ID.price.test(i.priceId??'')||!Number.isSafeInteger(i.quantity)||i.quantity<1))throw Error('INVALID_SUBSCRIPTION_ITEMS');
 return Object.freeze({kind:'preview_only',subscriptionId:snapshot.subscriptionId,subscriptionItemId:snapshot.baseItemId,oldPlan:snapshot.plan,newPlan:target.plan,newPriceId:target.priceId,currency:target.currency,interval:target.interval,prorationDate:target.prorationDate,preservedItems:Object.freeze(snapshot.items.filter(i=>i.id!==snapshot.baseItemId).map(i=>Object.freeze({...i}))),stripePreviewRequired:true,customerConfirmationRequired:true,paymentBehavior:'pending_if_incomplete',prorationBehavior:'always_invoice'});
}
