import type Stripe from 'stripe';

/**
 * Stripe subscription-generated invoices inherit subscription metadata in
 * an immutable invoice subscription-details snapshot. Invoice.metadata is
 * a DIFFERENT field and often empty for an automatic proration invoice.
 * Never accept request identifiers solely from editable invoice.metadata.
 */
type InvoiceWithSnapshot=Stripe.Invoice&{
 parent?:{subscription_details?:{metadata?:Stripe.Metadata|null}|null}|null;
 subscription_details?:{metadata?:Stripe.Metadata|null}|null;
};
export function enterpriseInvoiceSubscriptionSnapshot(
 invoice:Stripe.Invoice
):Stripe.Metadata|null{
 const value=invoice as InvoiceWithSnapshot;
 return value.parent?.subscription_details?.metadata ??
  value.subscription_details?.metadata ??null;
}
export type QaSeatInvoiceIdentity={
 organizationId:string;quoteId:string;quoteRevision:number;
 requestId:string;subscriptionId:string;newSeats:number;annualInvoiceId:string;
};
const uuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
export function qaSeatInvoiceMetadata(args:QaSeatInvoiceIdentity):Record<string,string>{
 if(!uuid(args.organizationId)||!uuid(args.quoteId)||!uuid(args.requestId)||
    !Number.isSafeInteger(args.quoteRevision)||args.quoteRevision<1||
    !Number.isSafeInteger(args.newSeats)||args.newSeats<6||args.newSeats>100000||
    !/^sub_[A-Za-z0-9]+$/.test(args.subscriptionId)||
    !/^in_[A-Za-z0-9]+$/.test(args.annualInvoiceId))
  throw Error('QA_SEAT_INVOICE_METADATA_INVALID');
 // Only added keys; existing test_request_key and base identity are preserved
 // by Stripe subscription metadata merge semantics.
 return {
  seat_change_type:'enterprise_modular_test_seat_amendment',
  seat_change_request_id:args.requestId,
  organization_id:args.organizationId,
  quote_id:args.quoteId,
  quote_revision:String(args.quoteRevision),
  subscription_id:args.subscriptionId,
  requested_seats:String(args.newSeats),
  original_annual_invoice_id:args.annualInvoiceId
 };
}
export function isQaSeatAmendmentInvoice(invoice:Stripe.Invoice):boolean{
 if(invoice.billing_reason!=='subscription_update')return false;
 const metadata=enterpriseInvoiceSubscriptionSnapshot(invoice);
 return metadata?.type==='enterprise_modular_test'&&
  metadata.seat_change_type==='enterprise_modular_test_seat_amendment';
}
