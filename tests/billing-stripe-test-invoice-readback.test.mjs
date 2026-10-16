import test from 'node:test';
import assert from 'node:assert/strict';
import {readbackStripeTestPaidRenewal} from '../lib/billing/stripe-test-invoice-readback.ts';
import {verifyStripeTestRenewalReceipt} from '../lib/billing/verify-renewal-receipt.ts';
const due=Date.parse('2026-10-15T00:00:00Z')/1000;
const end=Date.parse('2026-11-15T00:00:00Z')/1000;
const ids={invoice:'in_paid12345',event:'evt_paid12345',subscription:'sub_paid12345',customer:'cus_paid12345',schedule:'sub_sched_paid12345',payment:'pi_paid12345',price:'price_starter12345'};
const intent={id:'f9320ea2-b35c-42fa-89de-e133ebba6ed6',organizationId:'f9320ea2-b35c-42fa-89de-e133ebba6ed7',subscriptionId:ids.subscription,customerId:ids.customer,scheduleId:ids.schedule,plan:'starter',targetSeats:5,effectiveAt:new Date(due*1000).toISOString(),status:'scheduled'};
const invoice={object:'invoice',livemode:false,id:ids.invoice,status:'paid',billing_reason:'subscription_cycle',collection_method:'charge_automatically',customer:ids.customer,parent:{type:'subscription_details',subscription_details:{subscription:ids.subscription}},currency:'mxn',subtotal:124500,total:144420,amount_paid:144420,amount_remaining:0,amount_paid_off_stripe:0,starting_balance:0,ending_balance:0,discounts:[],total_discount_amounts:[],pre_payment_credit_notes_amount:0,post_payment_credit_notes_amount:0,total_taxes:[{amount:19920}],lines:{has_more:false,total_count:1,data:[{object:'line_item',livemode:false,currency:'mxn',quantity:5,subtotal:124500,amount:124500,parent:{type:'subscription_item_details',subscription_item_details:{subscription:ids.subscription,proration:false}},pricing:{type:'price_details',price_details:{price:ids.price}},period:{start:due,end},discount_amounts:[]}]},payments:{has_more:false,data:[{object:'invoice_payment',livemode:false,status:'paid',invoice:ids.invoice,currency:'mxn',amount_paid:144420,payment:{type:'payment_intent',payment_intent:ids.payment}}]}};
const original={signed:{eventId:ids.event,invoiceId:ids.invoice,eventType:'invoice.paid',testMode:true,requiresFreshInvoiceAndSubscriptionFetch:true,paymentVerified:false,mayWriteDatabase:false,mayMutateStripe:false},verifiedAt:'2026-10-16T12:00:00.000Z',invoice,subscription:{object:'subscription',livemode:false,id:ids.subscription,customer:ids.customer,status:'active',cancel_at_period_end:false,pending_update:null,latest_invoice:ids.invoice,schedule:ids.schedule,items:{has_more:false,total_count:1,data:[{price:{id:ids.price},quantity:5,current_period_start:due,current_period_end:end}]}},schedule:{object:'subscription_schedule',livemode:false,id:ids.schedule,customer:ids.customer,status:'active',subscription:ids.subscription},paymentIntent:{object:'payment_intent',livemode:false,id:ids.payment,customer:ids.customer,status:'succeeded',currency:'mxn',amount_received:144420}};
const run=arg=>readbackStripeTestPaidRenewal(arg??original);
const err=(arg,msg)=>assert.throws(()=>run(arg),{message:msg});
test('realistic Stripe TEST objects map into existing verified renewal receipt gate',()=>{const a=run();assert.equal(a.lines[0].priceId,ids.price);const b=verifyStripeTestRenewalReceipt(intent,a,{starter:ids.price,pro:'price_pro12345'});assert.equal(b.paidBaseCents,124500);assert.equal(b.paidTaxCents,19920);assert.equal(b.applyStripe,false)});
test('invoice parent is required to identify exact subscription',()=>{err({...original,invoice:{...invoice,parent:null}},'STRIPE_READBACK_OWNERSHIP_MISMATCH');err({...original,invoice:{...invoice,parent:{type:'subscription_details',subscription_details:{subscription:'sub_other123'}}}},'STRIPE_READBACK_OWNERSHIP_MISMATCH')});
test('schedule, subscription and customer must match and remain active',()=>{err({...original,schedule:{...original.schedule,subscription:'sub_other123'}},'STRIPE_READBACK_OWNERSHIP_MISMATCH');err({...original,subscription:{...original.subscription,status:'canceled'}},'STRIPE_READBACK_OWNERSHIP_MISMATCH');err({...original,subscription:{...original.subscription,latest_invoice:'in_other123'}},'STRIPE_READBACK_OWNERSHIP_MISMATCH')});
test('mixed live and test provider objects rejected',()=>{for(const key of ['invoice','subscription','schedule','paymentIntent'])err({...original,[key]:{...original[key],livemode:true}},'STRIPE_TEST_READBACK_ONLY')});
test('only subscription-cycle auto-collection fully paid invoice qualifies',()=>{for(const [key,value] of [['billing_reason','subscription_update'],['status','open'],['collection_method','send_invoice'],['amount_paid_off_stripe',144420],['starting_balance',100]])err({...original,invoice:{...invoice,[key]:value}},'INVOICE_PAYMENT_COMPLEX_OR_UNPAID')});
test('discounts credits and incomplete tax records reject payment',()=>{for(const [key,value] of [['discounts',['di_1']],['pre_payment_credit_notes_amount',100],['total_taxes',null]])err({...original,invoice:{...invoice,[key]:value}},'INVOICE_PAYMENT_COMPLEX_OR_UNPAID')});
test('one fully retrieved subscription service line is mandatory',()=>{err({...original,invoice:{...invoice,lines:{...invoice.lines,has_more:true}}},'STRIPE_RENEWAL_LINE_INVALID');err({...original,invoice:{...invoice,lines:{...invoice.lines,total_count:2}}},'STRIPE_RENEWAL_LINE_INVALID');err({...original,invoice:{...invoice,lines:{...invoice.lines,data:[]}}},'STRIPE_RENEWAL_LINE_INVALID')});
test('invoice-item additions or proration cannot masquerade as licensed line',()=>{for(const parent of [{type:'invoice_item_details'}, {type:'subscription_item_details',subscription_item_details:{subscription:ids.subscription,proration:true}}])err({...original,invoice:{...invoice,lines:{...invoice.lines,data:[{...invoice.lines.data[0],parent}]}}},'STRIPE_RENEWAL_LINE_INVALID')});
test('line price and quantity match subscription exactly',()=>{err({...original,invoice:{...invoice,lines:{...invoice.lines,data:[{...invoice.lines.data[0],quantity:7}]}}},'STRIPE_RENEWAL_LINE_INVALID');err({...original,subscription:{...original.subscription,items:{...original.subscription.items,data:[{...original.subscription.items.data[0],price:{id:'price_other12345'}}]} }},'STRIPE_RENEWAL_LINE_INVALID')});
test('payment amount must equal base plus tax, with no credit adjustment',()=>{err({...original,invoice:{...invoice,total:124500}},'INVOICE_PAYMENT_COMPLEX_OR_UNPAID');err({...original,invoice:{...invoice,total_taxes:[{amount:-100}]}},'INVOICE_PAYMENT_COMPLEX_OR_UNPAID')});
test('payment record must match actual successful PaymentIntent',()=>{err({...original,invoice:{...invoice,payments:{...invoice.payments,data:[{...invoice.payments.data[0],status:'open'}]}}},'STRIPE_PAYMENT_INTENT_NOT_VERIFIED');err({...original,paymentIntent:{...original.paymentIntent,status:'requires_action'}},'STRIPE_PAYMENT_INTENT_NOT_VERIFIED');err({...original,paymentIntent:{...original.paymentIntent,amount_received:0}},'STRIPE_PAYMENT_INTENT_NOT_VERIFIED')});
test('incomplete invoice payment list rejected',()=>err({...original,invoice:{...invoice,payments:{...invoice.payments,has_more:true}}},'STRIPE_PAYMENT_INTENT_NOT_VERIFIED'));
test('raw webhook envelope cannot itself prove payment',()=>err({...original,signed:{...original.signed,paymentVerified:true}},'SIGNED_TEST_EVENT_REQUIRED'));
test('line period, not invoice top-level period, drives renewal verifier',()=>{const a=run({...original,invoice:{...invoice,period_start:1,period_end:2}});assert.equal(a.periodStart,intent.effectiveAt)});
test('malformed timestamp is refused',()=>err({...original,verifiedAt:'2026-02-30T00:00:00.000Z'},'STRIPE_READBACK_TIME_INVALID'));
test('stripe invoice payment cannot belong to another organization or intent',()=>{err({...original,paymentIntent:{...original.paymentIntent,customer:'cus_other12345'}},'STRIPE_PAYMENT_INTENT_NOT_VERIFIED');err({...original,invoice:{...invoice,payments:{...invoice.payments,data:[{...invoice.payments.data[0],payment:{type:'payment_intent',payment_intent:'pi_other12345'}}]}}},'STRIPE_PAYMENT_INTENT_NOT_VERIFIED')});
test('incomplete off-Stripe payment field is rejected instead of assuming zero',()=>err({...original,invoice:{...invoice,amount_paid_off_stripe:undefined}},'INVOICE_PAYMENT_COMPLEX_OR_UNPAID'));
test('one invoice payment is mandatory and partial payments are rejected',()=>{err({...original,invoice:{...invoice,payments:{...invoice.payments,data:[]}}},'STRIPE_PAYMENT_INTENT_NOT_VERIFIED');err({...original,invoice:{...invoice,payments:{...invoice.payments,data:[{...invoice.payments.data[0],amount_paid:1000}]}}},'STRIPE_PAYMENT_INTENT_NOT_VERIFIED')});
test('altered tax totals are never rounded into a paid receipt',()=>err({...original,invoice:{...invoice,total_taxes:[{amount:19921}]}},'STRIPE_RENEWAL_TOTAL_INVALID'));
test('invoice line with Live provenance cannot be used in TEST readback',()=>err({...original,invoice:{...invoice,lines:{...invoice.lines,data:[{...invoice.lines.data[0],livemode:true}]}}},'STRIPE_RENEWAL_LINE_INVALID'));


test('truncated Stripe subscription item list cannot hide a second paid item',()=>{
 for(const partial of [{has_more:true},{total_count:2}]){
  err({...original,subscription:{...original.subscription,items:{...original.subscription.items,...partial}}},'STRIPE_RENEWAL_LINE_INVALID');
 }
});
test('a pending update or scheduled cancellation cannot approve a new seat entitlement',()=>{
 err({...original,subscription:{...original.subscription,pending_update:{expires_at:due+3600}}},'STRIPE_READBACK_OWNERSHIP_MISMATCH');
 err({...original,subscription:{...original.subscription,cancel_at_period_end:true}},'STRIPE_READBACK_OWNERSHIP_MISMATCH');
});
test('service period on paid subscription item must match invoiced line exactly',()=>{
 const a=original.subscription.items.data[0];
 err({...original,subscription:{...original.subscription,items:{...original.subscription.items,data:[{...a,current_period_start:due+3600}]}}},'STRIPE_RENEWAL_LINE_INVALID');
 err({...original,subscription:{...original.subscription,items:{...original.subscription.items,data:[{...a,current_period_end:end+3600}]}}},'STRIPE_RENEWAL_LINE_INVALID');
});
test('absent pagination and period fields fail closed rather than infer a single item',()=>{
 const items=original.subscription.items;
 err({...original,subscription:{...original.subscription,items:{data:items.data}}},'STRIPE_RENEWAL_LINE_INVALID');
 err({...original,subscription:{...original.subscription,items:{...items,data:[{price:{id:ids.price},quantity:5}]}}},'STRIPE_RENEWAL_LINE_INVALID');
});


test('nullable or malformed customer and provider references never become verified evidence',()=>{
 err({...original,invoice:{...invoice,customer:null},subscription:{...original.subscription,customer:null},schedule:{...original.schedule,customer:null},paymentIntent:{...original.paymentIntent,customer:null}},'STRIPE_READBACK_OWNERSHIP_MISMATCH');
 err({...original,subscription:{...original.subscription,id:'not_a_subscription'}},'STRIPE_READBACK_OWNERSHIP_MISMATCH');
 err({...original,invoice:{...invoice,parent:{type:'subscription_details',subscription_details:{subscription:'sub_' }}},subscription:{...original.subscription,id:'sub_'},schedule:{...original.schedule,subscription:'sub_'}},'STRIPE_READBACK_OWNERSHIP_MISMATCH');
 err({...original,paymentIntent:{...original.paymentIntent,id:'not_payment_intent'}},'STRIPE_READBACK_OWNERSHIP_MISMATCH');
});
test('invoice lines must have provider-shaped price IDs, even when subscription agrees',()=>{
 const invalid='manually_made_price';
 const item=original.subscription.items.data[0];
 const l=invoice.lines.data[0];
 err({...original,subscription:{...original.subscription,items:{...original.subscription.items,data:[{...item,price:{id:invalid}}]}},invoice:{...invoice,lines:{...invoice.lines,data:[{...l,pricing:{type:'price_details',price_details:{price:invalid}}}]}}},'STRIPE_RENEWAL_LINE_INVALID');
});
