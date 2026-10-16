import type {VerifiedRenewalInvoice} from './verify-renewal-receipt.ts';

/**
 * Strict Stripe TEST object projection. Pass objects fetched separately from
 * Stripe by an authenticated backend AFTER verifying the original webhook.
 * Does not call Stripe, persist anything or approve a billing mutation.
 * No frontend input, cached webhook payload or self-declared payment flags.
 * API mapping: Invoice.parent.subscription_details, line.period/pricing,
 * InvoicePayment.payment.payment_intent and succeeded PaymentIntent.
 */
export type Ref=string|{id:string}|null;
export type Readback={
 signed:{eventId:string;invoiceId:string;eventType:'invoice.paid';testMode:true;
   requiresFreshInvoiceAndSubscriptionFetch:true;paymentVerified:false;mayWriteDatabase:false;mayMutateStripe:false};
 verifiedAt:string;
 invoice:{object:string;livemode:boolean;id:string;status:string;billing_reason:string;collection_method:string;
   customer:Ref;parent:{type:string;subscription_details?:{subscription:Ref}}|null;
   currency:string;subtotal:number;total:number;amount_paid:number;amount_remaining:number;
   amount_paid_off_stripe:number;starting_balance:number;ending_balance:number;
   discounts:readonly unknown[];total_discount_amounts:readonly unknown[];
   pre_payment_credit_notes_amount:number;post_payment_credit_notes_amount:number;
   total_taxes:readonly {amount:number}[];
   lines:{has_more:boolean;total_count:number;data:readonly {
     object:string;livemode:boolean;currency:string;quantity:number;subtotal:number;amount:number;
     parent:{type:string;subscription_item_details?:{subscription:Ref;proration:boolean}}|null;
     pricing:{type:string;price_details?:{price:Ref}}|null;
     period:{start:number;end:number};discount_amounts:readonly unknown[];
   }[]};
   payments:{has_more:boolean;data:readonly {object:string;livemode:boolean;status:string;
     invoice:Ref;currency:string;amount_paid:number;payment:{type:string;payment_intent:Ref}}[]};
 };
 subscription:{object:string;livemode:boolean;id:string;customer:Ref;status:string;
   cancel_at_period_end:boolean;pending_update:unknown|null;
   latest_invoice:Ref;schedule:Ref;items:{has_more:boolean;total_count:number;
     data:readonly {price:{id:string};quantity:number;current_period_start:number;current_period_end:number}[]}};
 schedule:{object:string;livemode:boolean;id:string;customer:Ref;status:string;subscription:Ref};
 paymentIntent:{object:string;livemode:boolean;id:string;customer:Ref;status:string;
   currency:string;amount_received:number};
};
const ref=(value:Ref):string|null=>typeof value==='string'?value:value?.id??null;
const providerId=(value:string|null,prefix:string)=>
 typeof value==='string'&&new RegExp('^'+prefix+'[A-Za-z0-9_]{5,}$').test(value);
const goodAmount=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const unix=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=253402300799;
const utc=(n:number)=>new Date(n*1000).toISOString();
export function readbackStripeTestPaidRenewal(input:Readback):VerifiedRenewalInvoice{
 const {signed,invoice:i,subscription:s,schedule:h,paymentIntent:pi,verifiedAt}=input;
 if(signed?.testMode!==true||signed.eventType!=='invoice.paid'||signed.paymentVerified!==false||
    signed.mayWriteDatabase!==false||signed.mayMutateStripe!==false||
    signed.requiresFreshInvoiceAndSubscriptionFetch!==true)throw Error('SIGNED_TEST_EVENT_REQUIRED');
 if(i?.object!=='invoice'||s?.object!=='subscription'||h?.object!=='subscription_schedule'||
    pi?.object!=='payment_intent'||[i.livemode,s.livemode,h.livemode,pi.livemode].some(x=>x!==false))
   throw Error('STRIPE_TEST_READBACK_ONLY');
 if(i.id!==signed.invoiceId||!providerId(signed.eventId,'evt_')||
    !providerId(i.id,'in_')||!providerId(s.id,'sub_')||
    !providerId(ref(s.customer),'cus_')||!providerId(h.id,'sub_sched_')||
    !providerId(pi.id,'pi_')||i.parent?.type!=='subscription_details'||
    ref(i.parent.subscription_details?.subscription??null)!==s.id||
    ref(i.customer)!==ref(s.customer)||ref(s.latest_invoice)!==i.id||
    h.subscription===null||ref(h.subscription)!==s.id||ref(h.customer)!==ref(s.customer)||
    ref(s.schedule)!==h.id||h.status!=='active'||s.status!=='active'||
    s.cancel_at_period_end!==false||s.pending_update!==null)
   throw Error('STRIPE_READBACK_OWNERSHIP_MISMATCH');
 if(i.status!=='paid'||i.billing_reason!=='subscription_cycle'||i.collection_method!=='charge_automatically'||
    i.currency!=='mxn'||!goodAmount(i.subtotal)||i.subtotal===0||
    i.amount_paid!==i.total||i.amount_remaining!==0||i.amount_paid_off_stripe!==0||
    i.starting_balance!==0||i.ending_balance!==0||
    i.pre_payment_credit_notes_amount!==0||i.post_payment_credit_notes_amount!==0||
    i.discounts?.length!==0||i.total_discount_amounts?.length!==0||
    !Array.isArray(i.total_taxes)||!i.total_taxes.every(x=>goodAmount(x.amount)))
   throw Error('INVOICE_PAYMENT_COMPLEX_OR_UNPAID');
 const line=i.lines?.data?.[0];
 if(i.lines?.has_more!==false||i.lines.total_count!==1||i.lines.data.length!==1||
    !line||line.object!=='line_item'||line.livemode!==false||
    line.parent?.type!=='subscription_item_details'||
    line.parent.subscription_item_details?.proration!==false||
    ref(line.parent.subscription_item_details.subscription)!==s.id||
    line.pricing?.type!=='price_details'||line.currency!=='mxn'||
    !Number.isSafeInteger(line.quantity)||line.quantity<5||
    !goodAmount(line.subtotal)||line.subtotal!==line.amount||
    line.discount_amounts?.length!==0||!unix(line.period?.start)||!unix(line.period?.end)||
    line.period.start>=line.period.end||s.items?.has_more!==false||
    s.items?.total_count!==1||s.items?.data.length!==1||
    s.items.data[0].quantity!==line.quantity||
    s.items.data[0].current_period_start!==line.period.start||
    s.items.data[0].current_period_end!==line.period.end||
    s.items.data[0].price.id!==ref(line.pricing.price_details?.price??null)||
    !providerId(ref(line.pricing.price_details?.price??null),'price_')||
    line.subtotal!==i.subtotal)
   throw Error('STRIPE_RENEWAL_LINE_INVALID');
 const tax=i.total_taxes.reduce((sum,x)=>sum+x.amount,0);
 if(!goodAmount(tax)||i.total!==i.subtotal+tax||!goodAmount(i.amount_paid))
   throw Error('STRIPE_RENEWAL_TOTAL_INVALID');
 const pay=i.payments?.data?.[0];
 if(i.payments?.has_more!==false||i.payments.data.length!==1||
    pay?.object!=='invoice_payment'||pay.livemode!==false||pay.status!=='paid'||
    ref(pay.invoice)!==i.id||pay.currency!=='mxn'||pay.amount_paid!==i.amount_paid||
    pay.payment?.type!=='payment_intent'||ref(pay.payment.payment_intent)!==pi.id||
    pi.status!=='succeeded'||ref(pi.customer)!==ref(s.customer)||pi.currency!=='mxn'||
    pi.amount_received!==i.amount_paid)
   throw Error('STRIPE_PAYMENT_INTENT_NOT_VERIFIED');
 if(typeof verifiedAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(verifiedAt)||
    !Number.isFinite(Date.parse(verifiedAt))||new Date(verifiedAt).toISOString()!==verifiedAt)
   throw Error('STRIPE_READBACK_TIME_INVALID');
 return {livemode:false,webhookSignatureValid:true,invoiceRetrieved:true,paymentSourceVerified:true,
  eventId:signed.eventId,invoiceId:i.id,status:i.status,paidOutOfBand:false,
  customerId:ref(s.customer)!,subscriptionId:s.id,scheduleId:h.id,
  periodStart:utc(line.period.start),periodEnd:utc(line.period.end),verifiedAt,
  currency:i.currency,subtotalCents:i.subtotal,amountPaidCents:i.amount_paid,taxCents:tax,
  lines:[{priceId:ref(line.pricing.price_details!.price)!,quantity:line.quantity,subtotalCents:line.subtotal}]};
}
