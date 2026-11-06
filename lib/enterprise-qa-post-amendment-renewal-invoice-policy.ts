/**
 * Independent QA-only annual invoice.paid receipt AFTER a signed TEST seat
 * increase. This cannot be used as the original Checkout invoice or as an
 * entitlement. Only a signature-verified server should supply evidence.
 */
export type QaPostAmendmentRenewalPaidEvidence={
 organizationId:string;quoteId:string;quoteRevision:number;
 amendmentRequestId:string;subscriptionId:string;priceId:string;
 originalAnnualInvoiceId:string;amendmentInvoiceId:string;
 renewalInvoiceId:string;stripeEventId:string;
 originalPaidThroughEpochSec:number;amendmentPaidAtEpochSec:number;
 periodStartEpochSec:number;periodEndEpochSec:number;
 invoicePaidAtEpochSec:number;eventCreatedEpochSec:number;
 seatCount:number;unitAmountCents:number;
 subtotalCents:number;taxCents:number;totalCents:number;
 amountPaidCents:number;amountRemainingCents:number;
 invoiceReason:string;invoiceStatus:string;currency:string;
 livemode:boolean;collectionMethod:string;paidOutOfBand:boolean;
 automaticTaxStatus:string|null;hasDiscounts:boolean;
 signedWebhookVerified:boolean;providerInvoiceVerified:boolean;
 providerSubscriptionVerified:boolean;tenantLedgerVerified:boolean;
};
export type QaPostAmendmentRenewalPaidReview={
 evidenceKind:'renewal_after_amendment_paid_test';
 invoiceId:string;eventId:string;seats:number;
 subtotalCents:number;taxCents:number;totalCents:number;
 periodStartEpochSec:number;periodEndEpochSec:number;
 mayAppendQaEvidence:true;createsCharge:false;updatesSubscription:false;
 grantsEntitlements:false;changesLegacyContracts:false;
};
const uuid=(s:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s);
const id=(x:string,p:string)=>new RegExp('^'+p+'[A-Za-z0-9]+$').test(x);
const cents=(x:number)=>Number.isSafeInteger(x)&&x>=0;
const positive=(x:number)=>Number.isSafeInteger(x)&&x>0;
export function reviewQaPostAmendmentRenewalPaidEvidence(args:{
 evidence:QaPostAmendmentRenewalPaidEvidence;nowEpochSec:number;
}):QaPostAmendmentRenewalPaidReview{
 const e=args.evidence;
 if(!uuid(e.organizationId)||!uuid(e.quoteId)||!uuid(e.amendmentRequestId)||
    !positive(e.quoteRevision)||!id(e.subscriptionId,'sub_')||
    !id(e.priceId,'price_')||!id(e.originalAnnualInvoiceId,'in_')||
    !id(e.amendmentInvoiceId,'in_')||!id(e.renewalInvoiceId,'in_')||
    !id(e.stripeEventId,'evt_')||
    new Set([e.originalAnnualInvoiceId,e.amendmentInvoiceId,e.renewalInvoiceId]).size!==3||
    !Number.isSafeInteger(e.seatCount)||e.seatCount<6||e.seatCount>100000)
  throw Error('QA_POST_RENEWAL_IDENTITY_INVALID');
 if(e.livemode!==false||e.invoiceReason!=='subscription_cycle'||
    e.invoiceStatus!=='paid'||e.currency!=='mxn'||
    e.collectionMethod!=='charge_automatically'||e.paidOutOfBand)
  throw Error('QA_POST_RENEWAL_STRIPE_STATUS_INVALID');
 if(!e.signedWebhookVerified||!e.providerInvoiceVerified||
    !e.providerSubscriptionVerified||!e.tenantLedgerVerified)
  throw Error('QA_POST_RENEWAL_VERIFIED_EVIDENCE_MISSING');
 if(!positive(args.nowEpochSec)||!positive(e.originalPaidThroughEpochSec)||
    !positive(e.amendmentPaidAtEpochSec)||!positive(e.periodStartEpochSec)||
    !positive(e.periodEndEpochSec)||!positive(e.invoicePaidAtEpochSec)||
    !positive(e.eventCreatedEpochSec)||
    e.amendmentPaidAtEpochSec>e.originalPaidThroughEpochSec||
    e.periodStartEpochSec<e.originalPaidThroughEpochSec||
    e.periodStartEpochSec<e.amendmentPaidAtEpochSec||
    e.periodEndEpochSec<=e.periodStartEpochSec||
    e.periodEndEpochSec-e.periodStartEpochSec<300*86400||
    e.periodEndEpochSec-e.periodStartEpochSec>380*86400||
    e.invoicePaidAtEpochSec<e.periodStartEpochSec||
    e.eventCreatedEpochSec<e.invoicePaidAtEpochSec||
    e.invoicePaidAtEpochSec>args.nowEpochSec+300||
    e.eventCreatedEpochSec>args.nowEpochSec+300)
  throw Error('QA_POST_RENEWAL_PERIOD_OR_ORDER_INVALID');
 if(!positive(e.unitAmountCents)||!positive(e.subtotalCents)||
    !cents(e.taxCents)||!positive(e.totalCents)||
    !positive(e.amountPaidCents)||!cents(e.amountRemainingCents)||
    e.unitAmountCents*e.seatCount!==e.subtotalCents||
    !Number.isSafeInteger(e.unitAmountCents*e.seatCount)||
    e.subtotalCents+e.taxCents!==e.totalCents||
    e.amountPaidCents!==e.totalCents||e.amountRemainingCents!==0||
    e.hasDiscounts)
  throw Error('QA_POST_RENEWAL_AMOUNT_INVALID');
 if(e.taxCents>0&&e.automaticTaxStatus!=='complete')
  throw Error('QA_POST_RENEWAL_TAX_NOT_CERTIFIED');
 return {
  evidenceKind:'renewal_after_amendment_paid_test',
  invoiceId:e.renewalInvoiceId,eventId:e.stripeEventId,
  seats:e.seatCount,subtotalCents:e.subtotalCents,
  taxCents:e.taxCents,totalCents:e.totalCents,
  periodStartEpochSec:e.periodStartEpochSec,
  periodEndEpochSec:e.periodEndEpochSec,
  mayAppendQaEvidence:true,createsCharge:false,updatesSubscription:false,
  grantsEntitlements:false,changesLegacyContracts:false
 };
}
