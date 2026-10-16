/**
 * First, non-mutating trust boundary for a Stripe TEST renewal webhook.
 * The caller MUST pass the original raw request body and Stripe's official
 * stripe.webhooks.constructEvent bound to an authenticated backend client.
 * This gate does NOT verify an invoice payment, authorize a seat mutation,
 * or substitute for the Stripe SDK's cryptographic signature check.
 */
export type InvoiceWebhookEvent={
 id:string;type:string;livemode:boolean;
 data:{object:{id?:string;object?:string;livemode?:boolean}};
};
export type StripeWebhookVerifier={
 constructEvent:(rawBody:string,signature:string,secret:string)=>InvoiceWebhookEvent;
};
export function inspectSignedStripeTestInvoiceEvent(
 verifier:StripeWebhookVerifier,rawBody:string,signature:string,webhookSecret:string
){
 if(typeof rawBody!=='string'||rawBody.length===0||rawBody.length>2000000||
    typeof signature!=='string'||signature.length<12||
    typeof webhookSecret!=='string'||!webhookSecret.startsWith('whsec_'))
  throw Error('STRIPE_WEBHOOK_INPUT_INVALID');
 let event:InvoiceWebhookEvent;
 try { event=verifier.constructEvent(rawBody,signature,webhookSecret); }
 catch { throw Error('STRIPE_WEBHOOK_SIGNATURE_INVALID'); }
 if(!event||typeof event!=='object'||event.livemode!==false||
    event.data?.object?.livemode!==false)throw Error('STRIPE_TEST_EVENT_REQUIRED');
 if(event.type!=='invoice.paid'||event.data?.object?.object!=='invoice')
  throw Error('BILLING_EVENT_TYPE_UNSUPPORTED');
 if(typeof event.id!=='string'||!/^evt_[A-Za-z0-9_]{5,}$/.test(event.id)||
    typeof event.data.object.id!=='string'||!/^in_[A-Za-z0-9_]{5,}$/.test(event.data.object.id))
  throw Error('STRIPE_WEBHOOK_REFERENCE_INVALID');
 return {
  eventId:event.id,invoiceId:event.data.object.id,eventType:'invoice.paid' as const,
  testMode:true as const,requiresFreshInvoiceAndSubscriptionFetch:true as const,
  paymentVerified:false as const,mayWriteDatabase:false as const,
  mayMutateStripe:false as const
 };
}
