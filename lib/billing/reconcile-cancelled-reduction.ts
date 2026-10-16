import {BASE_PRICES} from '../modular-offers.ts';

/**
 * Side-effect-free Stripe TEST evidence gate for RELEASE of reserved seat capacity.
 * The trusted backend must retrieve schedule, subscription and latest invoice
 * directly from Stripe, verify ownership in the Billing database, and invoke a
 * separate authorized SQL transition. This module neither contacts Stripe nor
 * cancels schedules, authorizes browser input, or writes entitlements.
 */
export type ReductionToReconcile={
  id:string;organizationId:string;seatOrderId:string;
  subscriptionId:string;customerId:string;scheduleId:string;
  plan:'starter'|'pro';originalSeats:number;targetSeats:number;approvedPriceId:string;
  effectiveAt:string;status:'scheduled'|'needs_reconciliation'|'applied'|'cancelled';
};
export type RetrievedStripeTestRelease={
  livemode:boolean;scheduleRetrieved:boolean;subscriptionRetrieved:boolean;
  latestInvoiceRetrieved:boolean;invoicePaymentVerified:boolean;
  schedule:{id:string;status:string;subscriptionId:string|null;releasedSubscriptionId:string|null;customerId:string};
  subscription:{id:string;customerId:string;status:string;cancelAtPeriodEnd:boolean;
    pendingUpdate:boolean;periodEnd:string;items:readonly {priceId:string;quantity:number}[]};
  latestInvoice:{
    status:string;paidOutOfBand:boolean;subscriptionId:string;customerId:string;
    periodStart:string;periodEnd:string;currency:string;
    subtotalCents:number;taxCents:number;amountPaidCents:number;
    lines:readonly {priceId:string;quantity:number;subtotalCents:number}[];
  };
  verifiedAt:string;
};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function providerId(x:string,prefix:string){return typeof x==='string' && x.startsWith(prefix) && x.length>=prefix.length+4 && /^[A-Za-z0-9_]+$/.test(x);}
function time(s:string){
  if(typeof s!=='string'|| !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s))throw Error('RECONCILIATION_TIME_INVALID');
  const t=Date.parse(s);
  if(!Number.isFinite(t))throw Error('RECONCILIATION_TIME_INVALID');
  const canonical=new Date(t).toISOString();
  if(s!==canonical && s!==canonical.replace(/\.000Z$/,'Z'))throw Error('RECONCILIATION_TIME_INVALID');
  return t;
}
export function verifyStripeTestScheduleCancellation(intent:ReductionToReconcile,evidence:RetrievedStripeTestRelease){
  if(evidence.livemode!==false)throw Error('STRIPE_TEST_ONLY');
  if(!evidence.scheduleRetrieved||!evidence.subscriptionRetrieved||
     !evidence.latestInvoiceRetrieved||!evidence.invoicePaymentVerified)
    throw Error('RECONCILIATION_EVIDENCE_INCOMPLETE');
  if(!['scheduled','needs_reconciliation'].includes(intent.status))throw Error('INTENT_NOT_UNRESOLVED');
  if(!UUID.test(intent.id)||!UUID.test(intent.organizationId)||!UUID.test(intent.seatOrderId)||
     !providerId(intent.subscriptionId,'sub_')||!providerId(intent.customerId,'cus_')||
     !providerId(intent.scheduleId,'sub_sched_')||!providerId(intent.approvedPriceId,'price_'))
    throw Error('RECONCILIATION_REFERENCE_INVALID');
  if(!['starter','pro'].includes(intent.plan))throw Error('RECONCILIATION_PLAN_INVALID');
  if(!Number.isSafeInteger(intent.originalSeats)||!Number.isSafeInteger(intent.targetSeats)||
     intent.targetSeats<5||intent.originalSeats<=intent.targetSeats||intent.originalSeats>100000)
    throw Error('RECONCILIATION_SEATS_INVALID');
  const due=time(intent.effectiveAt),now=time(evidence.verifiedAt);
  if(now>=due)throw Error('RENEWAL_ALREADY_REACHED');
  const {schedule,subscription,latestInvoice}=evidence;
  // Stripe's /release clears schedule.subscription and moves the link into
  // released_subscription. /cancel terminates the subscription as well.
  if(schedule.id!==intent.scheduleId||schedule.customerId!==intent.customerId||
    subscription.id!==intent.subscriptionId||
    subscription.customerId!==intent.customerId||latestInvoice.subscriptionId!==intent.subscriptionId||
    latestInvoice.customerId!==intent.customerId)
    throw Error('RECONCILIATION_OWNER_MISMATCH');
  if(schedule.status!=='released')throw Error('SCHEDULE_NOT_RELEASED');
  if(schedule.subscriptionId!==null||schedule.releasedSubscriptionId!==intent.subscriptionId)
    throw Error('RELEASED_SUBSCRIPTION_MISMATCH');
  if(subscription.status!=='active'||subscription.cancelAtPeriodEnd||subscription.pendingUpdate||
     time(subscription.periodEnd)!==due)throw Error('SUBSCRIPTION_UNSTABLE');
  if(subscription.items.length!==1||subscription.items[0].priceId!==intent.approvedPriceId||
     subscription.items[0].quantity!==intent.originalSeats)
    throw Error('ORIGINAL_PAID_CAPACITY_NOT_RESTORED');
  if(latestInvoice.status!=='paid'||latestInvoice.paidOutOfBand)
    throw Error('LAST_INVOICE_NOT_VERIFIED_PAID');
  // A "paid" historic invoice alone is not proof that the original seven
  // seats are still paid for in the CURRENT cycle. Require one exact line.
  const start=time(latestInvoice.periodStart),end=time(latestInvoice.periodEnd);
  if(start>=end||start>now||end!==due)
    throw Error('LATEST_INVOICE_NOT_CURRENT_PERIOD');
  const expectedBase=BASE_PRICES[intent.plan]*intent.originalSeats;
  const line=latestInvoice.lines?.[0];
  if(latestInvoice.currency!=='mxn'||latestInvoice.lines?.length!==1||
     line?.priceId!==intent.approvedPriceId||line?.quantity!==intent.originalSeats||
     line?.subtotalCents!==expectedBase||latestInvoice.subtotalCents!==expectedBase||
     !Number.isSafeInteger(latestInvoice.taxCents)||latestInvoice.taxCents<0||
     !Number.isSafeInteger(latestInvoice.amountPaidCents)||
     latestInvoice.amountPaidCents!==expectedBase+latestInvoice.taxCents)
    throw Error('LATEST_PAID_CAPACITY_MISMATCH');
  return {
    organizationId:intent.organizationId,seatOrderId:intent.seatOrderId,
    intentId:intent.id,subscriptionId:intent.subscriptionId,
    customerId:intent.customerId,scheduleId:intent.scheduleId,
    verifiedAt:evidence.verifiedAt,
    action:'authorize_manual_release_review' as const,
    requiresDatabaseLockAndFreshRead:true as const,
    mayMutateStripe:false as const
  };
}
