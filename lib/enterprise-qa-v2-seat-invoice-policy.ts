/**
 * Enterprise Modular — v2 sequential seat increase invoice evidence (QA ONLY).
 *
 * Pure functions, no I/O. They decide whether a SIGNED Stripe TEST
 * `invoice.paid` event, re-fetched from Stripe together with its real
 * PaymentIntent, is sufficient evidence to append ONE immutable v2 receipt.
 *
 * `invoice.paid` alone is never sufficient: the invoice must be paid in
 * full by an automatic charge (not out of band / marked paid manually),
 * its PaymentIntent must be `succeeded` for exactly the paid amount, and
 * it must be bound to the exact DB reservation and its predecessor.
 */
export const QA_V2_SEAT_CHANGE_TYPE='enterprise_modular_test_seat_amendment_v2';

export type QaV2InvoiceIdentity={
 organizationId:string;quoteId:string;quoteRevision:number;requestId:string;
 subscriptionId:string;sequence:number;oldSeats:number;newSeats:number;
 annualInvoiceId:string;predecessorInvoiceId:string;
};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ref=(v:unknown,prefix:string)=>typeof v==='string'&&
 new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(v);
const int=(n:unknown,min:number,max:number)=>typeof n==='number'&&
 Number.isSafeInteger(n)&&n>=min&&n<=max;

function validIdentity(i:QaV2InvoiceIdentity):boolean{
 return UUID.test(i.organizationId)&&UUID.test(i.quoteId)&&UUID.test(i.requestId)&&
  int(i.quoteRevision,1,1000000)&&ref(i.subscriptionId,'sub_')&&
  int(i.sequence,2,100)&&int(i.oldSeats,6,100000)&&
  int(i.newSeats,7,100000)&&i.newSeats>i.oldSeats&&
  ref(i.annualInvoiceId,'in_')&&ref(i.predecessorInvoiceId,'in_')&&
  i.annualInvoiceId!==i.predecessorInvoiceId;
}

/** Metadata merged into the TEST subscription on the v2 update. */
export function qaV2SeatInvoiceMetadata(i:QaV2InvoiceIdentity):Record<string,string>{
 if(!validIdentity(i))throw Error('QA_V2_INVOICE_METADATA_INVALID');
 return {
  seat_change_type:QA_V2_SEAT_CHANGE_TYPE,
  seat_change_request_id:i.requestId,
  seat_change_sequence:String(i.sequence),
  organization_id:i.organizationId,
  quote_id:i.quoteId,
  quote_revision:String(i.quoteRevision),
  subscription_id:i.subscriptionId,
  previous_seats:String(i.oldSeats),
  requested_seats:String(i.newSeats),
  original_annual_invoice_id:i.annualInvoiceId,
  predecessor_invoice_id:i.predecessorInvoiceId
 };
}

/**
 * Metadata snapshot on an invoice may lag a pending update. When v2 fields
 * are present they MUST match exactly; when absent the DB reservation is
 * authoritative. A v1 snapshot for a v2 reservation is a mismatch.
 */
export function qaV2MetadataConsistent(
 m:Record<string,string>|null|undefined,i:QaV2InvoiceIdentity
):'bound'|'absent'|'mismatch'{
 if(!m||m.type!=='enterprise_modular_test')return 'mismatch';
 if(m.seat_change_type===undefined)return 'absent';
 // Carry-over from the first (v1) amendment on the same subscription is
 // not a v2 binding; the DB reservation stays authoritative.
 if(m.seat_change_type==='enterprise_modular_test_seat_amendment'&&
    m.seat_change_request_id!==i.requestId)return 'absent';
 if(m.seat_change_type!==QA_V2_SEAT_CHANGE_TYPE)return 'mismatch';
 const want=qaV2SeatInvoiceMetadata(i);
 return Object.entries(want).every(([k,v])=>m[k]===v)?'bound':'mismatch';
}

export type QaV2InvoiceEvidence={
 identity:QaV2InvoiceIdentity;
 eventId:string;invoiceId:string;livemode:boolean;currency:string;
 billingReason:string;invoiceStatus:string;collectionMethod:string;
 paidOutOfBand:boolean;amountDueCents:number;amountPaidCents:number;
 amountRemainingCents:number;subtotalCents:number;taxCents:number;
 automaticTaxStatus:string|null;hasDiscounts:boolean;
 paymentIntentId:string|null;paymentIntentStatus:string|null;
 paymentIntentAmountReceivedCents:number|null;
 paymentIntentLivemode:boolean|null;paymentIntentCurrency:string|null;
 eventCreatedEpochSec:number;invoicePaidAtEpochSec:number;
 reservedAtEpochMs:number;ownerReviewedAtEpochMs:number;
 predecessorPaidAtEpochMs:number;paidThroughEpochMs:number;
 expectedProviderCents:number;signatureVerified:boolean;
};
export type QaV2InvoiceReceipt={
 evidenceKind:'seat_increase_v2_paid_test';
 requestId:string;invoiceId:string;sequence:number;paidCents:number;
 createsCharge:false;mutatesSubscription:false;grantsEntitlements:false;
 liveCharge:false;
};

/**
 * Throws a stable error code for every insufficient evidence case.
 * Callers MUST NOT write a receipt unless this returns.
 */
export function verifyEnterpriseQaV2SeatInvoice(
 e:QaV2InvoiceEvidence,nowEpochMs:number
):QaV2InvoiceReceipt{
 if(!validIdentity(e.identity)||!ref(e.eventId,'evt_')||!ref(e.invoiceId,'in_')||
    e.invoiceId===e.identity.predecessorInvoiceId||
    e.invoiceId===e.identity.annualInvoiceId)
  throw Error('QA_V2_INVOICE_IDENTITY_INVALID');
 if(e.signatureVerified!==true)throw Error('QA_V2_INVOICE_SIGNATURE_REQUIRED');
 if(e.livemode!==false||e.paymentIntentLivemode!==false)
  throw Error('QA_V2_INVOICE_LIVE_FORBIDDEN');
 if(e.currency!=='mxn'||e.billingReason!=='subscription_update'||
    e.collectionMethod!=='charge_automatically'||e.invoiceStatus!=='paid')
  throw Error('QA_V2_INVOICE_PROVIDER_STATUS_INVALID');
 // Marked paid manually / out of band is NOT evidence of a charge.
 if(e.paidOutOfBand!==false)throw Error('QA_V2_INVOICE_PAID_OUT_OF_BAND');
 const cents=[e.amountDueCents,e.amountPaidCents,e.amountRemainingCents,
  e.subtotalCents,e.taxCents];
 if(!cents.every(c=>int(c,0,10000000))||e.amountDueCents===0||
    e.amountRemainingCents!==0||e.amountPaidCents!==e.amountDueCents||
    e.subtotalCents+e.taxCents!==e.amountDueCents||e.hasDiscounts)
  throw Error('QA_V2_INVOICE_PARTIAL_OR_INCONSISTENT');
 if(e.taxCents>0&&e.automaticTaxStatus!=='complete')
  throw Error('QA_V2_INVOICE_TAX_NOT_VERIFIED');
 if(!int(e.expectedProviderCents,1,10000000)||
    e.amountPaidCents>e.expectedProviderCents)
  throw Error('QA_V2_INVOICE_EXCEEDS_RESERVATION');
 if(!ref(e.paymentIntentId,'pi_')||e.paymentIntentStatus!=='succeeded'||
    e.paymentIntentAmountReceivedCents!==e.amountPaidCents||
    e.paymentIntentCurrency!=='mxn')
  throw Error('QA_V2_INVOICE_PAYMENT_NOT_PROVEN');
 const ev=e.eventCreatedEpochSec*1000,paid=e.invoicePaidAtEpochSec*1000;
 if(!int(e.eventCreatedEpochSec,1,4102444800)||
    !int(e.invoicePaidAtEpochSec,1,4102444800)||
    ![e.reservedAtEpochMs,e.ownerReviewedAtEpochMs,e.predecessorPaidAtEpochMs,
      e.paidThroughEpochMs,nowEpochMs].every(n=>int(n,1,4102444800000)))
  throw Error('QA_V2_INVOICE_TIME_INVALID');
 // Strict chronology: predecessor paid < owner review <= reservation
 // <= invoice paid <= event, and inside the paid annual term.
 if(!(e.predecessorPaidAtEpochMs<e.ownerReviewedAtEpochMs)||
    e.ownerReviewedAtEpochMs>e.reservedAtEpochMs||
    paid+3000<e.reservedAtEpochMs||ev<paid||
    ev>nowEpochMs+300000||paid>=e.paidThroughEpochMs)
  throw Error('QA_V2_INVOICE_CHRONOLOGY_INVALID');
 return {
  evidenceKind:'seat_increase_v2_paid_test',requestId:e.identity.requestId,
  invoiceId:e.invoiceId,sequence:e.identity.sequence,paidCents:e.amountPaidCents,
  createsCharge:false,mutatesSubscription:false,grantsEntitlements:false,
  liveCharge:false
 };
}

/**
 * Out-of-order delivery: a v2 invoice for sequence N can only be recorded
 * once sequence N-1 is signed. Until then the webhook answers 503 so that
 * Stripe re-delivers; nothing is written and nothing is granted.
 */
export function qaV2WebhookOrderDecision(args:{
 sequence:number;latestSignedSequence:number;
 alreadyRecordedForRequest:boolean;
}):'record'|'duplicate'|'defer_until_predecessor'|'stale_conflict'{
 if(!int(args.sequence,2,100)||!int(args.latestSignedSequence,1,100))
  return 'stale_conflict';
 if(args.alreadyRecordedForRequest)return 'duplicate';
 if(args.latestSignedSequence===args.sequence-1)return 'record';
 if(args.latestSignedSequence<args.sequence-1)return 'defer_until_predecessor';
 return 'stale_conflict';
}
