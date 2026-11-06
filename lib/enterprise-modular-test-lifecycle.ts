/**
 * READ-ONLY subscription lifecycle classification for Enterprise Modular QA.
 * Billing events never directly grant, suspend or revoke customer access.
 * Their order is irrelevant to the immutable evidence ledger.
 */
export type TestLifecycleKind=
 'initial_paid_test'|'annual_renewal_paid_test'|
 'payment_failed_test'|'cancellation_scheduled_test'|
 'cancellation_reversed_test'|'canceled_test';
export type TestLifecycleInput={
 eventType:string;
 subscriptionStatus:string;
 cancelAtPeriodEnd:boolean;
 currentPeriodEndEpochSec:number|null;
 invoiceBillingReason:string|null;
 invoicePaid:boolean;
 eventCreatedEpochSec:number;
};
export type TestLifecycleDecision={
 kind:TestLifecycleKind|null;
 needsHumanReview:boolean;
 grantsEntitlements:false;
 revokesEntitlements:false;
 updatesLiveSubscription:false;
};
export function classifyEnterpriseTestLifecycle(
 input:TestLifecycleInput
):TestLifecycleDecision{
 if(!Number.isSafeInteger(input.eventCreatedEpochSec)||input.eventCreatedEpochSec<=0)
  throw Error('LIFECYCLE_EVENT_TIMESTAMP_INVALID');
 if(input.currentPeriodEndEpochSec!==null&&
   (!Number.isSafeInteger(input.currentPeriodEndEpochSec)||input.currentPeriodEndEpochSec<=0))
  throw Error('LIFECYCLE_PERIOD_INVALID');
 const allowed=['active','trialing','past_due','unpaid','canceled','incomplete','paused','incomplete_expired'];
 if(!allowed.includes(input.subscriptionStatus))
  throw Error('LIFECYCLE_UNKNOWN_SUBSCRIPTION_STATE');
 let kind:TestLifecycleKind|null=null;
 switch(input.eventType){
  case 'invoice.paid':
   if(!input.invoicePaid)throw Error('LIFECYCLE_UNPAID_INVOICE');
   if(input.invoiceBillingReason==='subscription_create')kind='initial_paid_test';
   else if(input.invoiceBillingReason==='subscription_cycle')kind='annual_renewal_paid_test';
   // Prorations, threshold charges and manual adjustments need human review.
   break;
  case 'invoice.payment_failed':
   kind='payment_failed_test';break;
  case 'customer.subscription.updated':
   if(input.subscriptionStatus==='canceled')break;
   kind=input.cancelAtPeriodEnd?'cancellation_scheduled_test':'cancellation_reversed_test';
   break;
  case 'customer.subscription.deleted':
   if(input.subscriptionStatus!=='canceled')throw Error('LIFECYCLE_DELETE_STATUS_MISMATCH');
   kind='canceled_test';break;
 }
 return {
  kind,needsHumanReview:kind===null||kind==='payment_failed_test'||kind==='canceled_test',
  grantsEntitlements:false,revokesEntitlements:false,updatesLiveSubscription:false
 };
}
