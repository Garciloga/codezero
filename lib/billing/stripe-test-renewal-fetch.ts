import {readbackStripeTestPaidRenewal,type Readback,type Ref} from './stripe-test-invoice-readback.ts';
import type {VerifiedRenewalInvoice} from './verify-renewal-receipt.ts';

/**
 * Server-only, READ-ONLY Stripe TEST retrieval orchestration.
 * The injected gateway must be an authenticated TEST Stripe client; its
 * public shape deliberately permits retrieve ONLY, not update/create/cancel.
 * The caller MUST use inspectSignedStripeTestInvoiceEvent on the raw request
 * with stripe.webhooks.constructEvent BEFORE calling this function.
 *
 * This does NOT authorize applying a receipt; the caller must separately
 * bind the verified invoice to the Billing intent via DB locks and checks.
 */
export type SignedTestInvoiceEvent=Readback['signed'];
export type StripeTestReadOnlyGateway={
 mode:'test';
 invoices:{retrieve:(id:string,opts:{expand:readonly string[]})=>Promise<Readback['invoice']>};
 subscriptions:{retrieve:(id:string)=>Promise<Readback['subscription']>};
 subscriptionSchedules:{retrieve:(id:string)=>Promise<Readback['schedule']>};
 paymentIntents:{retrieve:(id:string)=>Promise<Readback['paymentIntent']>};
};
const ref=(v:Ref):string|null=>typeof v==='string'?v:v?.id??null;
const id=(s:string,prefix:string)=>typeof s==='string'&&new RegExp('^'+prefix+'[A-Za-z0-9_]{5,}$').test(s);
export async function fetchStripeTestPaidRenewal(
 gateway:StripeTestReadOnlyGateway,
 signed:SignedTestInvoiceEvent,
 clock:()=>string=()=>new Date().toISOString()
):Promise<VerifiedRenewalInvoice>{
 if(gateway?.mode!=='test'||signed?.testMode!==true||
    signed.eventType!=='invoice.paid'||signed.paymentVerified!==false||
    signed.mayWriteDatabase!==false||signed.mayMutateStripe!==false||
    signed.requiresFreshInvoiceAndSubscriptionFetch!==true||
    !id(signed.eventId,'evt_')||!id(signed.invoiceId,'in_'))
  throw Error('SIGNED_TEST_RENEWAL_REQUIRED');

 // Expansions are required for fields otherwise omitted by default. If the
 // Stripe API version cannot return them the downstream validator FAILS closed.
 const invoice=await gateway.invoices.retrieve(signed.invoiceId,{
  expand:['payments','amount_paid_off_stripe']
 });
 if(invoice?.livemode!==false||invoice.id!==signed.invoiceId||
    invoice.object!=='invoice')
  throw Error('TEST_INVOICE_RETRIEVAL_MISMATCH');
 const subscriptionId=ref(invoice.parent?.subscription_details?.subscription??null);
 if(!id(subscriptionId!,'sub_')||invoice.parent?.type!=='subscription_details')
  throw Error('INVOICE_SUBSCRIPTION_MISSING');

 const subscription=await gateway.subscriptions.retrieve(subscriptionId!);
 if(subscription?.livemode!==false||subscription.id!==subscriptionId||
    ref(subscription.latest_invoice)!==invoice.id)
  throw Error('TEST_SUBSCRIPTION_RETRIEVAL_MISMATCH');
 const scheduleId=ref(subscription.schedule);
 if(!id(scheduleId!,'sub_sched_'))throw Error('TEST_SCHEDULE_RETRIEVAL_MISSING');
 const schedule=await gateway.subscriptionSchedules.retrieve(scheduleId!);
 if(schedule?.livemode!==false||schedule.id!==scheduleId||
    ref(schedule.subscription)!==subscriptionId)
  throw Error('TEST_SCHEDULE_RETRIEVAL_MISMATCH');

 const payments=invoice.payments;
 if(payments?.has_more!==false||payments.data?.length!==1||
    payments.data[0]?.status!=='paid'||ref(payments.data[0].invoice)!==invoice.id)
  throw Error('PAID_INVOICE_PAYMENT_MISSING');
 const paymentIntentId=ref(payments.data[0].payment?.payment_intent??null);
 if(payments.data[0].payment?.type!=='payment_intent'||!id(paymentIntentId!,'pi_'))
  throw Error('PAID_PAYMENT_INTENT_MISSING');
 const paymentIntent=await gateway.paymentIntents.retrieve(paymentIntentId!);
 if(paymentIntent?.livemode!==false||paymentIntent.id!==paymentIntentId)
  throw Error('TEST_PAYMENT_INTENT_RETRIEVAL_MISMATCH');

 // Keep final authoritative checks in one place. No write-capable method is
 // invoked and no transient/incomplete error is converted to a 2xx ACK.
 return readbackStripeTestPaidRenewal({
  signed,invoice,subscription,schedule,paymentIntent,verifiedAt:clock()
 });
}
