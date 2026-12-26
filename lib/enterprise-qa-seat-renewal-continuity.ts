/**
 * Read-only reconciliation after a paid TEST increase. The original annual
 * Checkout intent still describes the INITIAL seat count. A future annual
 * subscription_cycle invoice must NOT be forced into that original receipt
 * or paid-term ledger, whose immutable amount and seat FK reflect initial
 * Checkout only.
 *
 * This review never records a paid renewal, changes seats, or grants access.
 */
export type QaAnnualPostAmendment = {
 organizationId:string;quoteId:string;quoteRevision:number;
 subscriptionId:string;priceId:string;originalSeats:number;
 initialAnnualInvoiceId:string;initialPaidThroughEpochMs:number;
 amendmentRequestId:string;amendmentInvoiceId:string;
 amendmentPaidEpochMs:number;updatedSeats:number;
};
export type QaProviderPostAmendment = {
 subscriptionId:string;organizationId:string|null;quoteId:string|null;
 quoteRevision:number|null;requestId:string|null;
 status:string;livemode:boolean;pendingUpdate:boolean;
 subscriptionType:string|null;
 priceId:string;currency:string;interval:string;
 priceUnitAmountCents:number|null;seats:number;
 currentPeriodEndEpochMs:number;
};
export type QaLatestRenewalInvoice = {
 invoiceId:string;subscriptionId:string;
 reason:string;livemode:boolean;currency:string;
 status:string;subtotalCents:number;
 totalCents:number;amountPaidCents:number;remainingCents:number;
 paidAtEpochMs:number|null;createdAtEpochMs:number;
 hasDiscounts:boolean;
};
export type QaSignedPostAmendmentRenewalEvidence={
 eventId:string;invoiceId:string;subscriptionId:string;
 amendmentRequestId:string;organizationId:string;quoteId:string;
 quoteRevision:number;seatCount:number;periodEndEpochMs:number;
 totalCents:number;livemode:boolean;evidenceKind:string;
};
export type QaPostAmendmentRenewalReview = {
 state:'awaiting_next_renewal'|'provider_renewal_payment_pending'|
  'paid_renewal_requires_signed_ledger'|'paid_renewal_recorded_test'|
  'conflicting_evidence';
 blockers:readonly string[];
 originalAnnualSeats:number;verifiedAmendedSeats:number;
 latestRenewalInvoiceId:string|null;proposedNewPeriodEndEpochMs:number|null;
 mayRecordRenewal:false;grantsEntitlements:false;
 updatesSubscription:false;changesLegacyContracts:false;
};
const uuid=(x:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
const id=(x:string,p:string)=>new RegExp('^'+p+'[A-Za-z0-9]+$').test(x);
const positive=(x:number)=>Number.isSafeInteger(x)&&x>0;
const cents=(x:number)=>Number.isSafeInteger(x)&&x>=0;

export function reviewQaPostAmendmentRenewal(args:{
 original:QaAnnualPostAmendment;
 provider:QaProviderPostAmendment;
 latestInvoice:QaLatestRenewalInvoice|null;
 signedRenewalReceipt?:QaSignedPostAmendmentRenewalEvidence|null;
 nowEpochMs:number;
}):QaPostAmendmentRenewalReview {
 const {original:o,provider:p,latestInvoice:i}=args;
 if(!positive(args.nowEpochMs)||!uuid(o.organizationId)||
    !uuid(o.quoteId)||!uuid(o.amendmentRequestId)||
    !positive(o.quoteRevision)||!id(o.subscriptionId,'sub_')||
    !id(o.priceId,'price_')||!id(o.initialAnnualInvoiceId,'in_')||
    !id(o.amendmentInvoiceId,'in_')||
    o.initialAnnualInvoiceId===o.amendmentInvoiceId||
    !positive(o.initialPaidThroughEpochMs)||!positive(o.amendmentPaidEpochMs)||
    o.amendmentPaidEpochMs>o.initialPaidThroughEpochMs||
    !Number.isSafeInteger(o.originalSeats)||o.originalSeats<5||
    !Number.isSafeInteger(o.updatedSeats)||o.updatedSeats<=o.originalSeats||
    o.updatedSeats>100000)
  throw Error('QA_RENEWAL_AMENDMENT_INPUT_INVALID');
 const blockers:string[]=[];
 if(p.subscriptionId!==o.subscriptionId||
    p.organizationId!==o.organizationId||p.quoteId!==o.quoteId||
    p.quoteRevision!==o.quoteRevision||p.requestId!==o.amendmentRequestId)
  blockers.push('QA_RENEWAL_PROVIDER_IDENTITY_CHANGED');
 if(p.livemode!==false||p.status!=='active'||p.pendingUpdate||
    p.subscriptionType!=='enterprise_modular_test')
  blockers.push('QA_RENEWAL_PROVIDER_NOT_ACTIVE_OR_PENDING');
 if(p.priceId!==o.priceId||p.currency!=='mxn'||p.interval!=='year'||
    !positive(p.priceUnitAmountCents??NaN))
  blockers.push('QA_RENEWAL_ANNUAL_PRICE_INVALID');
 if(!Number.isSafeInteger(p.seats)||p.seats!==o.updatedSeats)
  blockers.push('QA_RENEWAL_SEATS_DIVERGED_FROM_PAID_AMENDMENT');
 if(!positive(p.currentPeriodEndEpochMs)||
    p.currentPeriodEndEpochMs<o.initialPaidThroughEpochMs)
  blockers.push('QA_RENEWAL_PERIOD_INVALID');
 if(i){
  if(!id(i.invoiceId,'in_')||i.invoiceId===o.initialAnnualInvoiceId||
     (i.reason==='subscription_cycle'&&i.invoiceId===o.amendmentInvoiceId)||
     i.subscriptionId!==o.subscriptionId||i.livemode!==false||
     i.currency!=='mxn')
   blockers.push('QA_RENEWAL_INVOICE_IDENTITY_CONFLICT');
  if(i.reason!=='subscription_cycle'){
   // Stripe's latest invoice can still be the paid amendment invoice, not
   // a new billing cycle. Do not mistake it for the following annual term.
   if(i.invoiceId!==o.amendmentInvoiceId||i.reason!=='subscription_update')
    blockers.push('QA_RENEWAL_INVOICE_UNEXPECTED_REASON');
  }else{
   if(!cents(i.subtotalCents)||!cents(i.totalCents)||
      !cents(i.amountPaidCents)||!cents(i.remainingCents)||
      !positive(i.createdAtEpochMs)||i.hasDiscounts||
      i.totalCents<i.subtotalCents||
      p.currentPeriodEndEpochMs<=o.initialPaidThroughEpochMs)
    blockers.push('QA_RENEWAL_INVOICE_TOTAL_INVALID');
   const expected=Number(p.priceUnitAmountCents)*o.updatedSeats;
   if(!Number.isSafeInteger(expected)||expected<=0||
      i.subtotalCents!==expected)
    blockers.push('QA_RENEWAL_SUBTOTAL_DIFFERS_FROM_NEW_SEATS');
   if(i.createdAtEpochMs<=o.amendmentPaidEpochMs||
      i.paidAtEpochMs!==null&&i.paidAtEpochMs<=o.amendmentPaidEpochMs)
    blockers.push('QA_RENEWAL_CREATED_BEFORE_AMENDMENT');
  }
 }
 const result=(state:QaPostAmendmentRenewalReview['state']):QaPostAmendmentRenewalReview=>({
  state,blockers,originalAnnualSeats:o.originalSeats,
  verifiedAmendedSeats:o.updatedSeats,
  latestRenewalInvoiceId:i?.reason==='subscription_cycle'?i.invoiceId:null,
  proposedNewPeriodEndEpochMs:p.currentPeriodEndEpochMs,
  mayRecordRenewal:false,grantsEntitlements:false,
  updatesSubscription:false,changesLegacyContracts:false
 });
 if(blockers.length)return result('conflicting_evidence');
 if(!i||i.reason!=='subscription_cycle')
  return result('awaiting_next_renewal');
 if(i.status!=='paid'||!positive(i.paidAtEpochMs??NaN)||
    i.amountPaidCents!==i.totalCents||i.remainingCents!==0)
  return result('provider_renewal_payment_pending');
 const signed=args.signedRenewalReceipt??null;
 if(signed){
  if(!id(signed.eventId,'evt_')||signed.invoiceId!==i.invoiceId||
     signed.subscriptionId!==o.subscriptionId||
     signed.amendmentRequestId!==o.amendmentRequestId||
     signed.organizationId!==o.organizationId||
     signed.quoteId!==o.quoteId||
     signed.quoteRevision!==o.quoteRevision||
     signed.seatCount!==o.updatedSeats||
     signed.periodEndEpochMs!==p.currentPeriodEndEpochMs||
     signed.totalCents!==i.totalCents||signed.livemode!==false||
     signed.evidenceKind!=='renewal_after_amendment_paid_test'){
   blockers.push('QA_RENEWAL_SIGNED_LEDGER_CONFLICT');
   return result('conflicting_evidence');
  }
  return result('paid_renewal_recorded_test');
 }
 blockers.push('QA_RENEWAL_SIGNED_EVENT_AND_DISTINCT_LEDGER_REQUIRED');
 return result('paid_renewal_requires_signed_ledger');
}
