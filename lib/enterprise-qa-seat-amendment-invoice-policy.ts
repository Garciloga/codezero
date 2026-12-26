/**
 * QA-only invoice.paid evidence for a seat-increase amendment.
 * A provider estimate, annual renewal receipt or owner acknowledgement
 * must NEVER be promoted to a charge, an invoice or a paid entitlement.
 */
export type QaSeatInvoiceEvidence={
 organizationId:string;quoteId:string;quoteRevision:number;requestId:string;
 subscriptionId:string;originalAnnualInvoiceId:string;invoiceId:string;
 eventId:string;oldSeats:number;newSeats:number;
 billingReason:string;currency:string;livemode:boolean;
 invoiceStatus:string;collectionMethod:string;paidOutOfBand:boolean;
 amountDueCents:number;amountPaidCents:number;amountRemainingCents:number;
 subtotalCents:number;taxCents:number;automaticTaxStatus:string|null;
 hasDiscounts:boolean;signedEventVerified:boolean;providerInvoiceVerified:boolean;
 eventCreatedEpochSec:number;invoicePaidAtEpochSec:number;
 ownerReviewedAtEpochSec:number;currentPaidThroughEpochMs:number;
};
export type QaSeatInvoiceEvidenceReview={
 evidenceKind:'seat_increase_paid_test';
 invoiceId:string;requestId:string;taxCents:number;paidCents:number;
 createsCharge:false;mutatesSubscription:false;grantsEntitlements:false;
 changesLegacyContract:false;
};
const uuid=(s:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s);
const provider=(s:string,prefix:string)=>new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(s);
const cents=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function verifyEnterpriseQaSeatAmendmentInvoice(args:{
 evidence:QaSeatInvoiceEvidence;nowEpochMs:number;
 tenantSubscriptionVerified:boolean;annualTermVerified:boolean;
 ownerApprovalVerified:boolean;
}):QaSeatInvoiceEvidenceReview{
 const e=args.evidence;
 if(!uuid(e.organizationId)||!uuid(e.quoteId)||!uuid(e.requestId)||
    !Number.isSafeInteger(e.quoteRevision)||e.quoteRevision<1||
    !provider(e.subscriptionId,'sub_')||
    !provider(e.originalAnnualInvoiceId,'in_')||
    !provider(e.invoiceId,'in_')||!provider(e.eventId,'evt_')||
    e.originalAnnualInvoiceId===e.invoiceId||
    !Number.isSafeInteger(e.oldSeats)||e.oldSeats<5||e.oldSeats>=e.newSeats||
    !Number.isSafeInteger(e.newSeats)||e.newSeats>100000)
  throw Error('QA_SEAT_INVOICE_IDENTITY_INVALID');
 if(!Number.isSafeInteger(args.nowEpochMs)||args.nowEpochMs<=0||
    !Number.isSafeInteger(e.currentPaidThroughEpochMs)||
    e.currentPaidThroughEpochMs<=args.nowEpochMs)
  throw Error('QA_SEAT_INVOICE_TERM_EXPIRED');
 if(!args.tenantSubscriptionVerified||!args.annualTermVerified||
    !args.ownerApprovalVerified||!e.signedEventVerified||
    !e.providerInvoiceVerified)
  throw Error('QA_SEAT_INVOICE_INDEPENDENT_EVIDENCE_REQUIRED');
 if(e.livemode!==false||e.currency!=='mxn'||
    e.billingReason!=='subscription_update'||
    e.collectionMethod!=='charge_automatically'||
    e.paidOutOfBand!==false||e.invoiceStatus!=='paid')
  throw Error('QA_SEAT_INVOICE_PROVIDER_STATUS_INVALID');
 if(![e.amountDueCents,e.amountPaidCents,e.amountRemainingCents,
      e.subtotalCents,e.taxCents].every(cents)||
    e.amountDueCents===0||e.amountRemainingCents!==0||
    e.amountPaidCents!==e.amountDueCents||
    e.subtotalCents+e.taxCents!==e.amountDueCents||
    e.taxCents>e.amountDueCents||e.hasDiscounts)
  throw Error('QA_SEAT_INVOICE_AMOUNT_NOT_CERTIFIED');
 if(e.taxCents>0&&e.automaticTaxStatus!=='complete')
  throw Error('QA_SEAT_INVOICE_TAX_NOT_VERIFIED');
 if(!Number.isSafeInteger(e.eventCreatedEpochSec)||e.eventCreatedEpochSec<=0||
    !Number.isSafeInteger(e.invoicePaidAtEpochSec)||e.invoicePaidAtEpochSec<=0||
    !Number.isSafeInteger(e.ownerReviewedAtEpochSec)||e.ownerReviewedAtEpochSec<=0||
    e.invoicePaidAtEpochSec<e.ownerReviewedAtEpochSec||
    e.eventCreatedEpochSec<e.ownerReviewedAtEpochSec||
    e.eventCreatedEpochSec<e.invoicePaidAtEpochSec||
    e.eventCreatedEpochSec*1000>args.nowEpochMs+300000||
    e.invoicePaidAtEpochSec*1000>args.nowEpochMs+300000)
  throw Error('QA_SEAT_INVOICE_PAID_BEFORE_OWNER_REVIEW');
 return {
  evidenceKind:'seat_increase_paid_test',invoiceId:e.invoiceId,
  requestId:e.requestId,taxCents:e.taxCents,paidCents:e.amountPaidCents,
  createsCharge:false,mutatesSubscription:false,
  grantsEntitlements:false,changesLegacyContract:false
 };
}
