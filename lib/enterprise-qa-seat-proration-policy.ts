/**
 * QA-only subscription increase. Stripe prorations shrink as time passes.
 * The customer accepts an upper bound, not an exact second-specific value.
 * NEVER permit a higher TEST amount or an implicit license grant.
 */
export type QaSeatProrationPriceReview={
 status:'within_approved_maximum';
 approvedMaximumCents:number;
 latestProviderAmountCents:number;
 currency:'mxn';
 mayReserveOneTestExecution:true;
 grantsEntitlements:false;
 createsLiveCharge:false;
};
export function reviewEnterpriseQaSeatProrationPrice(args:{
 approvedMaximumCents:number;
 latestProviderAmountCents:number;
 laboratoryMaximumCents:number;
 currency:string;
 livemode:boolean;
}):QaSeatProrationPriceReview{
 const {approvedMaximumCents,latestProviderAmountCents,
  laboratoryMaximumCents,currency,livemode}=args;
 if(![approvedMaximumCents,latestProviderAmountCents,
     laboratoryMaximumCents].every(x=>Number.isSafeInteger(x)&&x>0)||
    laboratoryMaximumCents>10000000||
    currency!=='mxn'||livemode!==false)
  throw Error('QA_SEAT_PRORATION_INVALID_PROVIDER_QUOTE');
 if(approvedMaximumCents>laboratoryMaximumCents||
    latestProviderAmountCents>approvedMaximumCents||
    latestProviderAmountCents>laboratoryMaximumCents)
  throw Error('QA_SEAT_PRORATION_EXCEEDS_APPROVED_MAXIMUM');
 return {
  status:'within_approved_maximum',approvedMaximumCents,
  latestProviderAmountCents,currency:'mxn',
  mayReserveOneTestExecution:true,
  grantsEntitlements:false,createsLiveCharge:false
 };
}
