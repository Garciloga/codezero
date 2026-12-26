/**
 * Stripe API >= Basil: invoice.paid can also mean an out-of-band payment.
 * Do not mistake that event for an actual Stripe TEST card charge.
 * For the QA annual cycle require ONE successful, linked PaymentIntent
 * allocating the ENTIRE invoice, without credits or out-of-band funds.
 * This stricter restriction is deliberately not a general billing engine.
 * https://docs.stripe.com/changelog/basil/2025-03-31/add-support-for-multiple-partial-payments-on-invoices
 */
export type QaInvoicePaymentAllocation={
 invoiceId:string;paymentIntentId:string|null;paymentType:string;
 status:string;amountPaidCents:number;currency:string;livemode:boolean;
};
export type QaInvoiceCollectedOnStripe={
 invoiceId:string;invoiceCurrency:string;amountPaidCents:number;
 offStripeAmountCents:number|null;paymentsHaveMore:boolean;
 payments:readonly QaInvoicePaymentAllocation[];
 intent:{id:string;status:string;livemode:boolean;
  currency:string;amountReceivedCents:number}|null;
};
export type QaStripeCollectionReview={
 verified:true;paymentIntentId:string;amountCollectedCents:number;
 observedOnly:true;authorizesRealLicenses:false;
};
const validId=(x:string,prefix:string)=>
 new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(x);
const cents=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function verifyQaStripeInvoiceCollected(
 x:QaInvoiceCollectedOnStripe
):QaStripeCollectionReview{
 if(!validId(x.invoiceId,'in_')||x.invoiceCurrency!=='mxn'||
    !cents(x.amountPaidCents)||x.amountPaidCents<=0||
    x.offStripeAmountCents!==null&&
      (!cents(x.offStripeAmountCents)||x.offStripeAmountCents!==0)||
    x.paymentsHaveMore!==false||x.payments.length!==1)
  throw Error('QA_INVOICE_STRIPE_COLLECTION_UNVERIFIED');
 const p=x.payments[0],pi=x.intent;
 if(p.invoiceId!==x.invoiceId||p.paymentType!=='payment_intent'||
    p.status!=='paid'||p.currency!=='mxn'||p.livemode!==false||
    !p.paymentIntentId||!validId(p.paymentIntentId,'pi_')||
    !cents(p.amountPaidCents)||p.amountPaidCents!==x.amountPaidCents||
    !pi||pi.id!==p.paymentIntentId||pi.status!=='succeeded'||
    pi.livemode!==false||pi.currency!=='mxn'||
    !cents(pi.amountReceivedCents)||pi.amountReceivedCents<p.amountPaidCents)
  throw Error('QA_INVOICE_STRIPE_COLLECTION_UNVERIFIED');
 return {
  verified:true,paymentIntentId:pi.id,
  amountCollectedCents:p.amountPaidCents,
  observedOnly:true,authorizesRealLicenses:false
 };
}
