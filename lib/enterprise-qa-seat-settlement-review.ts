/**
 * Enterprise Modular Phase 22A: read-only contract-change settlement review.
 *
 * The immutable annual paid-term is NOT a payment for extra seats. An
 * increase needs a distinct, signed Stripe TEST invoice for a subscription
 * update, verified against the provider and the exact approved request.
 * Evidence is advisory only; no code here grants any paid rights.
 */
export type QaSeatSettlementRequest={
 organizationId:string;
 quoteId:string;
 quoteRevision:number;
 requestId:string;
 subscriptionId:string;
 currentSeats:number;
 requestedSeats:number;
 paidThroughEpochMs:number;
 direction:'increase'|'decrease';
 reviewStatus:'submitted'|'approved_for_qa_review'|'rejected';
};
export type QaSeatAmendmentInvoice={
 organizationId:string;
 quoteId:string;
 quoteRevision:number;
 requestId:string;
 eventId:string;
 invoiceId:string;
 originalAnnualInvoiceId:string;
 subscriptionId:string;
 billingReason:string;
 currency:string;
 livemode:boolean;
 paid:boolean;
 invoiceStatus:string;
 invoiceAmountDueCents:number;
 amountPaidCents:number;
 remainingCents:number;
 invoiceTaxCents:number;
 taxVerified:boolean;
 signedEventVerified:boolean;
 providerInvoiceVerified:boolean;
 updatedSubscriptionSeatCount:number;
};
export type QaSeatSettlementReview={
 status:'not_owner_approved'|'awaiting_distinct_paid_invoice'|
  'paid_amendment_observed_test'|'awaiting_period_end'|'conflicting_evidence';
 blockers:readonly string[];
 invoiceId:string|null;
 proposedEffectiveAt:'after_verified_paid_invoice'|'period_end'|'none';
 readyForManualCommercialReconciliation:boolean;
 createsCharge:false;
 performsStripeUpdate:false;
 grantsEntitlements:false;
 changesLegacyContract:false;
};
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
const providerId=(s:string,prefix:string)=>new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(s);
const money=(x:number)=>Number.isSafeInteger(x)&&x>=0;

export function reviewEnterpriseQaSeatSettlement(args:{
 request:QaSeatSettlementRequest;
 nowEpochMs:number;
 currentAnnualPaidTermVerified:boolean;
 verifiedAnnualInvoiceId:string|null;
 tenantSubscriptionVerified:boolean;
 legacyContractsReconciled:boolean;
 amendmentInvoice:QaSeatAmendmentInvoice|null;
}):QaSeatSettlementReview{
 const r=args.request;
 if(!uuid(r.organizationId)||!uuid(r.quoteId)||!uuid(r.requestId)||
    !providerId(r.subscriptionId,'sub_')||
    !Number.isSafeInteger(r.quoteRevision)||r.quoteRevision<1||
    !Number.isSafeInteger(r.currentSeats)||r.currentSeats<5||r.currentSeats>100000||
    !Number.isSafeInteger(r.requestedSeats)||r.requestedSeats<5||r.requestedSeats>100000||
    !Number.isSafeInteger(r.paidThroughEpochMs)||r.paidThroughEpochMs<=0||
    !Number.isSafeInteger(args.nowEpochMs)||args.nowEpochMs<=0||
    (r.direction==='increase'&&r.requestedSeats<=r.currentSeats)||
    (r.direction==='decrease'&&r.requestedSeats>=r.currentSeats)||
    !['increase','decrease'].includes(r.direction)||
    !['submitted','approved_for_qa_review','rejected'].includes(r.reviewStatus))
  throw Error('SEAT_SETTLEMENT_INVALID_REQUEST');

 const blockers:string[]=[];
 if(r.reviewStatus!=='approved_for_qa_review')
  blockers.push('OWNER_QA_APPROVAL_MISSING');
 if(r.paidThroughEpochMs<=args.nowEpochMs)
  blockers.push('PAID_ANNUAL_TERM_EXPIRED');
 if(!args.currentAnnualPaidTermVerified||
    !args.verifiedAnnualInvoiceId||
    !providerId(args.verifiedAnnualInvoiceId,'in_'))
  blockers.push('CURRENT_ANNUAL_INVOICE_NOT_VERIFIED');
 if(!args.tenantSubscriptionVerified)
  blockers.push('TENANT_PROVIDER_SUBSCRIPTION_NOT_VERIFIED');
 if(!args.legacyContractsReconciled)
  blockers.push('LEGACY_CONTRACT_RECONCILIATION_REQUIRED');

 const invoice=args.amendmentInvoice;
 if(r.direction==='decrease'&&invoice!==null)
  blockers.push('UNEXPECTED_INVOICE_FOR_FUTURE_REDUCTION');
 if(r.direction==='increase'){
  if(!invoice){
   blockers.push('SEPARATE_AMENDMENT_INVOICE_REQUIRED');
  }else{
   if(!providerId(invoice.invoiceId,'in_')||
      !providerId(invoice.originalAnnualInvoiceId,'in_')||
      !providerId(invoice.eventId,'evt_')||
      invoice.invoiceId===args.verifiedAnnualInvoiceId||
      invoice.originalAnnualInvoiceId!==args.verifiedAnnualInvoiceId)
    blockers.push('DISTINCT_AMENDMENT_INVOICE_REQUIRED');
   if(invoice.organizationId!==r.organizationId||
      invoice.quoteId!==r.quoteId||
      invoice.quoteRevision!==r.quoteRevision||
      invoice.requestId!==r.requestId)
    blockers.push('AMENDMENT_TENANT_OR_REQUEST_MISMATCH');
   if(invoice.subscriptionId!==r.subscriptionId||
      invoice.updatedSubscriptionSeatCount!==r.requestedSeats)
    blockers.push('AMENDMENT_SUBSCRIPTION_OR_SEATS_MISMATCH');
   if(invoice.billingReason!=='subscription_update')
    blockers.push('ANNUAL_RENEWAL_CANNOT_PAY_SEAT_AMENDMENT');
   if(invoice.livemode!==false||invoice.currency!=='mxn')
    blockers.push('LIVE_OR_FOREIGN_INVOICE_NOT_ALLOWED');
   if(!invoice.signedEventVerified||!invoice.providerInvoiceVerified)
    blockers.push('PROVIDER_SIGNED_INVOICE_REQUIRED');
   if(invoice.invoiceStatus!=='paid'||invoice.paid!==true||
      ![invoice.invoiceAmountDueCents,invoice.amountPaidCents,
        invoice.remainingCents,invoice.invoiceTaxCents].every(money)||
      invoice.invoiceAmountDueCents<=0||
      invoice.amountPaidCents!==invoice.invoiceAmountDueCents||
      invoice.remainingCents!==0||invoice.invoiceTaxCents>invoice.invoiceAmountDueCents)
    blockers.push('AMENDMENT_INVOICE_NOT_FULLY_PAID');
   if(invoice.invoiceTaxCents>0&&!invoice.taxVerified)
    blockers.push('AMENDMENT_TAX_REVIEW_REQUIRED');
  }
 }
 const status:QaSeatSettlementReview['status']=
  blockers.some(x=>!['SEPARATE_AMENDMENT_INVOICE_REQUIRED',
    'OWNER_QA_APPROVAL_MISSING'].includes(x))?
   'conflicting_evidence':
  r.reviewStatus!=='approved_for_qa_review'?
   'not_owner_approved':
  r.direction==='decrease'?'awaiting_period_end':
  invoice?'paid_amendment_observed_test':'awaiting_distinct_paid_invoice';
 return {
  status,blockers,invoiceId:invoice?.invoiceId??null,
  proposedEffectiveAt:r.reviewStatus!=='approved_for_qa_review'?'none':
   r.direction==='decrease'?'period_end':'after_verified_paid_invoice',
  readyForManualCommercialReconciliation:
    blockers.length===0&&r.direction==='increase'&&invoice!==null,
  createsCharge:false,performsStripeUpdate:false,
  grantsEntitlements:false,changesLegacyContract:false
 };
}
