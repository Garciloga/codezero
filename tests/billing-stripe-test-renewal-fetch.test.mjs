import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchStripeTestPaidRenewal} from '../lib/billing/stripe-test-renewal-fetch.ts';
import {verifyStripeTestRenewalReceipt} from '../lib/billing/verify-renewal-receipt.ts';

const ids={event:'evt_stripe12345',invoice:'in_stripe12345',subscription:'sub_stripe12345',
 customer:'cus_stripe12345',schedule:'sub_sched_stripe12345',payment:'pi_stripe12345',
 price:'price_starter12345'};
const start=Date.parse('2026-10-15T00:00:00Z')/1000,end=Date.parse('2026-11-15T00:00:00Z')/1000;
const signed={eventId:ids.event,invoiceId:ids.invoice,eventType:'invoice.paid',testMode:true,
 requiresFreshInvoiceAndSubscriptionFetch:true,paymentVerified:false,mayWriteDatabase:false,mayMutateStripe:false};
const invoice={object:'invoice',livemode:false,id:ids.invoice,status:'paid',billing_reason:'subscription_cycle',
 collection_method:'charge_automatically',customer:ids.customer,
 parent:{type:'subscription_details',subscription_details:{subscription:ids.subscription}},
 currency:'mxn',subtotal:124500,total:144420,amount_paid:144420,amount_remaining:0,
 amount_paid_off_stripe:0,starting_balance:0,ending_balance:0,
 discounts:[],total_discount_amounts:[],pre_payment_credit_notes_amount:0,post_payment_credit_notes_amount:0,
 total_taxes:[{amount:19920}],
 lines:{has_more:false,total_count:1,data:[{object:'line_item',livemode:false,currency:'mxn',
 quantity:5,subtotal:124500,amount:124500,parent:{type:'subscription_item_details',
 subscription_item_details:{subscription:ids.subscription,proration:false}},
 pricing:{type:'price_details',price_details:{price:ids.price}},
 period:{start,end},discount_amounts:[]}]},
 payments:{has_more:false,data:[{object:'invoice_payment',livemode:false,status:'paid',
 invoice:ids.invoice,currency:'mxn',amount_paid:144420,
 payment:{type:'payment_intent',payment_intent:ids.payment}}]}};
const subscription={object:'subscription',livemode:false,id:ids.subscription,customer:ids.customer,status:'active',
 cancel_at_period_end:false,pending_update:null,latest_invoice:ids.invoice,schedule:ids.schedule,
 items:{has_more:false,total_count:1,data:[{price:{id:ids.price},quantity:5,
 current_period_start:start,current_period_end:end}]}};
const schedule={object:'subscription_schedule',livemode:false,id:ids.schedule,
 customer:ids.customer,status:'active',subscription:ids.subscription};
const paymentIntent={object:'payment_intent',livemode:false,id:ids.payment,
 customer:ids.customer,status:'succeeded',currency:'mxn',amount_received:144420};
function gateway(overrides={}){
 const calls=[];
 const data={invoice,subscription,schedule,paymentIntent,...overrides};
 const client={mode:'test',
 invoices:{retrieve:async (...a)=>{calls.push(['invoice',...a]);return data.invoice}},
 subscriptions:{retrieve:async (...a)=>{calls.push(['subscription',...a]);return data.subscription}},
 subscriptionSchedules:{retrieve:async (...a)=>{calls.push(['schedule',...a]);return data.schedule}},
 paymentIntents:{retrieve:async (...a)=>{calls.push(['payment',...a]);return data.paymentIntent}}};
 return {client,calls};
}
const clock=()=>'2026-10-16T12:00:00.000Z';
const run=(overrides={},token=signed)=>fetchStripeTestPaidRenewal(gateway(overrides).client,token,clock);
async function blocked(overrides,code,token=signed){await assert.rejects(run(overrides,token),{message:code})}
test('read-only retrieval order, required API expansions and exact Stripe TEST IDs',async()=>{
 const {client,calls}=gateway();const r=await fetchStripeTestPaidRenewal(client,signed,clock);
 assert.deepEqual(calls,[['invoice',ids.invoice,{expand:['payments','amount_paid_off_stripe']}],
  ['subscription',ids.subscription],['schedule',ids.schedule],['payment',ids.payment]]);
 assert.equal(r.paymentSourceVerified,true);assert.equal(r.periodStart,'2026-10-15T00:00:00.000Z');
 const intent={id:'f9320ea2-b35c-42fa-89de-e133ebba6ed6',
  organizationId:'f9320ea2-b35c-42fa-89de-e133ebba6ed7',
  subscriptionId:ids.subscription,customerId:ids.customer,scheduleId:ids.schedule,
  plan:'starter',targetSeats:5,effectiveAt:'2026-10-15T00:00:00.000Z',status:'scheduled'};
 const verified=verifyStripeTestRenewalReceipt(intent,r,{starter:ids.price,pro:'price_pro12345'});
 assert.equal(verified.paidBaseCents,124500);assert.equal(verified.applyStripe,false);
});
test('live or forged signed envelope blocks all retrievals',async()=>{
 for(const event of [{...signed,testMode:false},{...signed,paymentVerified:true},{...signed,invoiceId:'bad'}]){
  const {client,calls}=gateway();
  await assert.rejects(fetchStripeTestPaidRenewal(client,event,clock),{message:'SIGNED_TEST_RENEWAL_REQUIRED'});
  assert.equal(calls.length,0);
 }
});
test('a gateway not marked TEST fails closed',async()=>{
 const {client,calls}=gateway();await assert.rejects(fetchStripeTestPaidRenewal({...client,mode:'live'},signed,clock),{message:'SIGNED_TEST_RENEWAL_REQUIRED'});
 assert.equal(calls.length,0);
});
test('live invoice or another invoice ID aborts before any other fetch',async()=>{
 await blocked({invoice:{...invoice,livemode:true}},'TEST_INVOICE_RETRIEVAL_MISMATCH');
 await blocked({invoice:{...invoice,id:'in_other12345'}},'TEST_INVOICE_RETRIEVAL_MISMATCH');
});
test('missing Stripe subscription lineage aborts before fetching schedule',async()=>{
 await blocked({invoice:{...invoice,parent:null}},'INVOICE_SUBSCRIPTION_MISSING');
 await blocked({subscription:{...subscription,latest_invoice:'in_other12345'}},'TEST_SUBSCRIPTION_RETRIEVAL_MISMATCH');
});
test('mismatched schedule rejects without consulting payments',async()=>{
 await blocked({subscription:{...subscription,schedule:null}},'TEST_SCHEDULE_RETRIEVAL_MISSING');
 await blocked({schedule:{...schedule,subscription:'sub_other12345'}},'TEST_SCHEDULE_RETRIEVAL_MISMATCH');
});
test('incomplete payment list cannot be mistaken for a successful invoice',async()=>{
 await blocked({invoice:{...invoice,payments:{has_more:true,data:invoice.payments.data}}},'PAID_INVOICE_PAYMENT_MISSING');
 await blocked({invoice:{...invoice,payments:{has_more:false,data:[]}}},'PAID_INVOICE_PAYMENT_MISSING');
});
test('other payment type or missing provider PaymentIntent rejects',async()=>{
 await blocked({invoice:{...invoice,payments:{...invoice.payments,data:[{
  ...invoice.payments.data[0],payment:{type:'charge',payment_intent:ids.payment}
 }]}}},'PAID_PAYMENT_INTENT_MISSING');
 await blocked({paymentIntent:{...paymentIntent,id:'pi_wrong12345'}},'TEST_PAYMENT_INTENT_RETRIEVAL_MISMATCH');
});
test('outstanding cancellation and truncated subscription items fail at final gate',async()=>{
 await blocked({subscription:{...subscription,cancel_at_period_end:true}},'STRIPE_READBACK_OWNERSHIP_MISMATCH');
 await blocked({subscription:{...subscription,items:{...subscription.items,has_more:true}}},'STRIPE_RENEWAL_LINE_INVALID');
});
test('real provider retrieval failures propagate; never convert to webhook ACK',async()=>{
 const {client}=gateway();
 client.invoices.retrieve=async()=>{throw Error('provider-unavailable')};
 await assert.rejects(fetchStripeTestPaidRenewal(client,signed,clock),{message:'provider-unavailable'});
});
test('missing includable paid-off-Stripe field always fails closed',async()=>{
 await blocked({invoice:{...invoice,amount_paid_off_stripe:undefined}},'INVOICE_PAYMENT_COMPLEX_OR_UNPAID');
});
