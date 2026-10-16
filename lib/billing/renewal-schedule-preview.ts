/**
 * Pure, test-mode-only plan for a Stripe subscription schedule update.
 * Input MUST come from trusted backend re-fetches after a separately authorized
 * seat reduction request, not from a browser, user metadata or HR event.
 *
 * Caller must separately verify Stripe's after-write response and invoices.
 * This helper DOES NOT call Stripe, approve taxes, or persist a schedule.
 */
export type PendingReduction={
 kind:'pending_seat_reduction';organizationId:string;subscriptionId:string;
 requestId:string;currentSeats:number;nextSeats:number;effectiveAt:string;
 applyStripe:false;
};
export type BillingScheduleFlags={
 hasDiscounts:boolean;hasManualTaxRates:boolean;hasPendingInvoiceItems:boolean;
 hasTransfers:boolean;automaticTaxEnabled:boolean;
};
export type StripeTestSchedule={
 livemode:boolean;id:string;status:string;subscriptionId:string|null;customerId:string;
 currentPhase:{start:number;end:number}|null;
 phases:readonly {start_date:number;end_date:number;items:readonly {price:string;quantity:number}[]}[];
 flags:BillingScheduleFlags;
};
export type SchedulePreviewInput={
 intent:PendingReduction;schedule:StripeTestSchedule;
 trustedCustomerId:string;approvedPriceId:string;
 verifiedAt:string;taxTreatmentApprovedForTest:boolean;
};
const STRIPE_ID=/^[A-Za-z0-9_]+$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function stripeId(s:string,prefix:string){return typeof s==='string'&&s.startsWith(prefix)&&s.length>prefix.length+3&&STRIPE_ID.test(s);}
function instant(text:string){
 if(typeof text!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(text))throw Error('INVALID_SCHEDULE_TIMESTAMP');
 const millis=Date.parse(text);
 if(!Number.isFinite(millis))throw Error('INVALID_SCHEDULE_TIMESTAMP');
 const canonical=new Date(millis).toISOString();
 if(text!==canonical&&text!==canonical.replace(/\.000Z$/,'Z'))throw Error('INVALID_SCHEDULE_TIMESTAMP');
 return millis;
}
function unix(time:number){return Number.isSafeInteger(time)&&time>0&&time<=253402300799;}
export function previewStripeTestSeatReductionSchedule(input:SchedulePreviewInput){
 const {intent,schedule,approvedPriceId,trustedCustomerId}=input;
 if(schedule.livemode!==false)throw Error('TEST_SCHEDULE_ONLY');
 if(intent.kind!=='pending_seat_reduction'||intent.applyStripe!==false||
    !stripeId(intent.subscriptionId,'sub_')||!UUID.test(intent.requestId)||
    !stripeId(schedule.id,'sub_sched_')||!stripeId(trustedCustomerId,'cus_')||
    schedule.subscriptionId!==intent.subscriptionId||schedule.customerId!==trustedCustomerId)
  throw Error('SCHEDULE_OWNERSHIP_MISMATCH');
 if(schedule.status!=='active')throw Error('SCHEDULE_NOT_ACTIVE');
 if(!Number.isSafeInteger(intent.currentSeats)||!Number.isSafeInteger(intent.nextSeats)||
    intent.nextSeats<5||intent.currentSeats>100000||intent.nextSeats>=intent.currentSeats)
  throw Error('INVALID_SCHEDULE_CAPACITY');
 if(!stripeId(approvedPriceId,'price_'))throw Error('PRICE_NOT_APPROVED');
 const nowMs=instant(input.verifiedAt),dueMs=instant(intent.effectiveAt);
 const current=schedule.currentPhase;
 if(!current||!unix(current.start)||!unix(current.end)||current.start>=current.end||
    nowMs<current.start*1000||nowMs>=current.end*1000||dueMs!==current.end*1000)
  throw Error('SCHEDULE_RENEWAL_BOUNDARY_MISMATCH');
 if(schedule.phases.length!==1)throw Error('SCHEDULE_CONTAINS_OTHER_CHANGES');
 const first=schedule.phases[0];
 if(first.start_date!==current.start||first.end_date!==current.end||first.items.length!==1||
    first.items[0].price!==approvedPriceId||first.items[0].quantity!==intent.currentSeats)
  throw Error('CURRENT_BILLING_PHASE_NOT_PRESERVED');
 const flags=schedule.flags;
 const flagKeys=['hasDiscounts','hasManualTaxRates','hasPendingInvoiceItems','hasTransfers','automaticTaxEnabled'] as const;
 if(!flags||Object.keys(flags).length!==flagKeys.length||flagKeys.some(key=>flags[key]!==false))
  throw Error('COMPLEX_BILLING_SETTINGS_REQUIRE_REVIEW');
 if(input.taxTreatmentApprovedForTest!==true)
  throw Error('TAX_TREATMENT_NOT_APPROVED');
 return {
  mode:'test' as const,scheduleId:schedule.id,subscriptionId:intent.subscriptionId,
  requestId:intent.requestId,customerId:trustedCustomerId,
  effectiveAt:intent.effectiveAt,
  mutationAllowedWithoutProviderRevalidation:false as const,
  requiresPostWriteReadback:true as const,
  stripeUpdateParams:{
   end_behavior:'release' as const,proration_behavior:'none' as const,
   phases:[
    {start_date:current.start,end_date:current.end,
     items:[{price:approvedPriceId,quantity:intent.currentSeats}],proration_behavior:'none' as const},
    {start_date:current.end,iterations:1,
     items:[{price:approvedPriceId,quantity:intent.nextSeats}],proration_behavior:'none' as const}
   ]
  }
 };
}
