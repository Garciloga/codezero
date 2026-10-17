import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareStripeTestRenewalReceipt} from '../lib/billing/stripe-test-renewal-pipeline.ts';

const ids={event:'evt_pipeline123',invoice:'in_pipeline123',subscription:'sub_pipeline123',
 customer:'cus_pipeline123',schedule:'sub_sched_pipeline123',payment:'pi_pipeline123',
 price:'price_pipeline123'};
const start=Date.parse('2026-10-15T00:00:00.000Z')/1000;
const end=Date.parse('2026-11-15T00:00:00.000Z')/1000;
const intent={id:'f9320ea2-b35c-42fa-89de-e133ebba6ed6',
 organizationId:'f9320ea2-b35c-42fa-89de-e133ebba6ed7',subscriptionId:ids.subscription,
 customerId:ids.customer,scheduleId:ids.schedule,plan:'starter',targetSeats:5,
 effectiveAt:'2026-10-15T00:00:00.000Z',status:'scheduled'};
const paidInvoice={object:'invoice',livemode:false,id:ids.invoice,status:'paid',
 billing_reason:'subscription_cycle',collection_method:'charge_automatically',
 customer:ids.customer,parent:{type:'subscription_details',subscription_details:{subscription:ids.subscription}},
 currency:'mxn',subtotal:124500,total:144420,amount_paid:144420,amount_remaining:0,
 amount_paid_off_stripe:0,starting_balance:0,ending_balance:0,discounts:[],total_discount_amounts:[],
 pre_payment_credit_notes_amount:0,post_payment_credit_notes_amount:0,total_taxes:[{amount:19920}],
 lines:{has_more:false,total_count:1,data:[{object:'line_item',livemode:false,
  currency:'mxn',quantity:5,subtotal:124500,amount:124500,
  parent:{type:'subscription_item_details',subscription_item_details:{subscription:ids.subscription,proration:false}},
  pricing:{type:'price_details',price_details:{price:ids.price}},
  period:{start,end},discount_amounts:[]}]},
 payments:{has_more:false,data:[{object:'invoice_payment',livemode:false,status:'paid',invoice:ids.invoice,
  currency:'mxn',amount_paid:144420,payment:{type:'payment_intent',payment_intent:ids.payment}}]}};
const subscription={object:'subscription',livemode:false,id:ids.subscription,customer:ids.customer,
 status:'active',cancel_at_period_end:false,pending_update:null,
 latest_invoice:ids.invoice,schedule:ids.schedule,items:{has_more:false,total_count:1,
 data:[{price:{id:ids.price},quantity:5,current_period_start:start,current_period_end:end}]}};
const schedule={object:'subscription_schedule',livemode:false,id:ids.schedule,customer:ids.customer,
 status:'active',subscription:ids.subscription};
const paymentIntent={object:'payment_intent',livemode:false,id:ids.payment,
 customer:ids.customer,status:'succeeded',currency:'mxn',amount_received:144420};
const event={id:ids.event,type:'invoice.paid',livemode:false,
 data:{object:{object:'invoice',id:ids.invoice,livemode:false}}};
const rawBody=JSON.stringify(event),signature='t=1234567890,v1=mock-signed',webhookSecret='whsec_mock_only';
const prices={starter:ids.price,pro:'price_pro_pipeline123'};
const taxPolicy={kind:'mx_standard_iva_16',organizationId:intent.organizationId,
 subscriptionId:ids.subscription,periodStart:intent.effectiveAt,
 currency:'mxn',rateBasisPoints:1600,approvedByBackend:true,
 validFrom:'2026-10-01T00:00:00.000Z',validUntil:'2026-11-01T00:00:00.000Z'};
function harness(overrides={}){
 const calls=[];
 const invoiceValue=overrides.invoice??paidInvoice;
 const subscriptionValue=overrides.subscription??subscription;
 const scheduleValue=overrides.schedule??schedule;
 const paymentValue=overrides.paymentIntent??paymentIntent;
 const verifier={constructEvent:(body,header,secret)=>{
  calls.push('verify');
  assert.equal(body,rawBody);assert.equal(header,signature);assert.equal(secret,webhookSecret);
  if(overrides.badSignature)throw Error('bad hmac');
  return overrides.event??event;
 }};
 const stripe={mode:overrides.mode??'test',
  invoices:{retrieve:async id=>{calls.push('invoice');assert.equal(id,ids.invoice);return invoiceValue}},
  subscriptions:{retrieve:async()=>{calls.push('subscription');return subscriptionValue}},
  subscriptionSchedules:{retrieve:async()=>{calls.push('schedule');return scheduleValue}},
  paymentIntents:{retrieve:async()=>{calls.push('payment');return paymentValue}}};
 const lookup={findScheduledForPaidStripeRenewal:async key=>{
  calls.push('intent');
  assert.deepEqual(key,{subscriptionId:ids.subscription,customerId:ids.customer,scheduleId:ids.schedule});
  if(overrides.lookupError)throw Error('intent-db-unavailable');
  return Object.hasOwn(overrides,'intent')?overrides.intent:intent;
 },findApprovedStandardMxRenewalTax:async key=>{
  calls.push('tax');
  assert.deepEqual(key,{organizationId:intent.organizationId,subscriptionId:ids.subscription,periodStart:intent.effectiveAt});
  if(overrides.taxLookupError)throw Error('tax-db-unavailable');
  return Object.hasOwn(overrides,'taxPolicy')?overrides.taxPolicy:taxPolicy;
 }};
 const input={verifier,stripe,lookup,rawBody,stripeSignature:signature,stripeWebhookSecret:webhookSecret,
  approvedPriceIds:overrides.prices??prices,verifiedClock:overrides.clock??(()=>'2026-10-16T12:00:00.000Z')};
 return {input,calls};
}
test('valid signed Test renewal yields locked DB revalidation evidence, never write permission',async()=>{
 const {input,calls}=harness();
 const result=await prepareStripeTestRenewalReceipt(input);
 assert.deepEqual(calls,['verify','invoice','subscription','schedule','payment','intent','tax']);
 assert.equal(result.kind,'stripe_test_paid_renewal_ready_for_locked_revalidation');
 assert.equal(result.targetSeats,5);assert.equal(result.organizationId,intent.organizationId);
 assert.equal(result.invoiceId,ids.invoice);assert.equal(result.paidBaseCents,124500);
 assert.equal(result.paidTaxCents,19920);assert.equal(result.applyStripe,false);
 assert.equal(result.taxKind,'mx_standard_iva_16');assert.equal(result.taxRateBasisPoints,1600);
 assert.equal(result.expectedIvaCents,19920);assert.equal(result.requiresCfdiVerification,true);
 assert.equal(result.mayIssueCfdi,false);
 assert.equal(result.mayWriteDatabase,false);assert.equal(result.mayMutateStripe,false);
 assert.equal(result.requiresLockedOrderOrgIntentRevalidation,true);
 assert.equal(result.requiresCurrentSeatAndReservationCheck,true);
 assert.equal(result.requiresGlobalInvoiceAndEventDeduplication,true);
 assert.equal(Object.isFrozen(result),true);
});
test('bad signature never reaches Stripe or DB',async()=>{
 const {input,calls}=harness({badSignature:true});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'STRIPE_WEBHOOK_SIGNATURE_INVALID'});
 assert.deepEqual(calls,['verify']);
});
test('Live webhook rejected before readbacks',async()=>{
 const {input,calls}=harness({event:{...event,livemode:true}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'STRIPE_TEST_EVENT_REQUIRED'});
 assert.deepEqual(calls,['verify']);
});
test('wrong invoice is rejected before intent lookup',async()=>{
 const {input,calls}=harness({invoice:{...paidInvoice,id:'in_another12345'}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'TEST_INVOICE_RETRIEVAL_MISMATCH'});
 assert.deepEqual(calls,['verify','invoice']);
});
test('unpaid provider invoice never gets an intent approved',async()=>{
 const {input,calls}=harness({invoice:{...paidInvoice,status:'open'}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'INVOICE_PAYMENT_COMPLEX_OR_UNPAID'});
 assert.equal(calls.includes('intent'),false);
});
test('provider object owned by a different customer is rejected before DB read',async()=>{
 const {input,calls}=harness({subscription:{...subscription,customer:'cus_another12345'}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'STRIPE_READBACK_OWNERSHIP_MISMATCH'});
 assert.equal(calls.includes('intent'),false);
});
test('rejected or missing scheduled intent fails closed',async()=>{
 const {input}=harness({intent:null});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'BILLING_SCHEDULED_INTENT_NOT_FOUND'});
});
test('intent with missing/forged organization identity is rejected',async()=>{
 const {input}=harness({intent:{...intent,organizationId:'not-a-uuid'}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'BILLING_SCHEDULED_INTENT_NOT_FOUND'});
});
test('provider customer mismatch to DB intent is rejected',async()=>{
 const {input}=harness({intent:{...intent,customerId:'cus_wrong12345'}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'RENEWAL_OWNER_MISMATCH'});
});
test('a pending rather than scheduled reduction is rejected',async()=>{
 const {input}=harness({intent:{...intent,status:'processing'}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'INTENT_NOT_SCHEDULED'});
});
test('invalid plan price list cannot approve invoice',async()=>{
 const {input}=harness({prices:{starter:'price_other12345',pro:prices.pro}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'RENEWAL_LINE_MISMATCH'});
});
test('renewal invoice from next month cannot settle this intent',async()=>{
 const {input}=harness({intent:{...intent,effectiveAt:'2026-11-15T00:00:00.000Z'}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'RENEWAL_PERIOD_NOT_DUE'});
});
test('clock before the first paid service period cannot grant a renewal receipt',async()=>{
 const {input}=harness({clock:()=>'2026-10-14T12:00:00.000Z'});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'RENEWAL_PERIOD_NOT_DUE'});
});
test('DB lookup failure propagates instead of ACK or default authorization',async()=>{
 const {input}=harness({lookupError:true});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'intent-db-unavailable'});
});
test('missing trusted backend lookup and approved prices block even signature check',async()=>{
 for(const edit of [{lookup:null},{approvedPriceIds:null},{lookup:{findScheduledForPaidStripeRenewal:input=>intent}}]){
  const {input,calls}=harness();
  await assert.rejects(prepareStripeTestRenewalReceipt({...input,...edit}),{message:'BILLING_TRUSTED_DEPENDENCIES_REQUIRED'});
  assert.equal(calls.length,0);
 }
});
test('test marker is necessary, never allow a live gateway',async()=>{
 const {input,calls}=harness({mode:'live'});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'SIGNED_TEST_RENEWAL_REQUIRED'});
 assert.deepEqual(calls,['verify']);
});


test('zero tax invoice with the correct paid total is rejected under approved 16% policy',async()=>{
 const zero={...paidInvoice,total:124500,amount_paid:124500,total_taxes:[],
  payments:{...paidInvoice.payments,data:[{...paidInvoice.payments.data[0],amount_paid:124500}]}};
 const {input}=harness({invoice:zero,paymentIntent:{...paymentIntent,amount_received:124500}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'BILLING_PAID_IVA_MISMATCH'});
});
test('wrong tax percent, missing approval or missing policy never validates receipt',async()=>{
 for(const invalid of [null,{...taxPolicy,rateBasisPoints:0},
  {...taxPolicy,approvedByBackend:false},{...taxPolicy,kind:'mx_exempt'}]){
  const {input}=harness({taxPolicy:invalid});
  await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'BILLING_TAX_POLICY_REVIEW_REQUIRED'});
 }
});
test('tax policy from another organization, subscription or cycle fails closed',async()=>{
 for(const mismatch of [{organizationId:'a9320ea2-b35c-42fa-89de-e133ebba6ed7'},
  {subscriptionId:'sub_wrong12345'},
  {periodStart:'2026-11-15T00:00:00.000Z'}]){
  const {input}=harness({taxPolicy:{...taxPolicy,...mismatch}});
  await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'BILLING_TAX_POLICY_OWNER_MISMATCH'});
 }
});
test('tax resolver errors propagate without releasing entitlements',async()=>{
 const {input,calls}=harness({taxLookupError:true});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'tax-db-unavailable'});
 assert.equal(calls.at(-1),'tax');
});
test('a wrong Stripe price is rejected before fetching fiscal approval',async()=>{
 const {input,calls}=harness({prices:{starter:'price_wrong12345',pro:prices.pro}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'RENEWAL_LINE_MISMATCH'});
 assert.equal(calls.includes('tax'),false);
});


test('expired tax approval blocks provider-paid receipt even with correct IVA',async()=>{
 const {input,calls}=harness({taxPolicy:{...taxPolicy,validUntil:'2026-10-16T11:59:59.000Z'}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'BILLING_TAX_POLICY_EXPIRED_OR_NOT_EFFECTIVE'});
 assert.equal(calls.at(-1),'tax');
});
test('approval not effective at invoiced service start cannot be used',async()=>{
 const {input}=harness({taxPolicy:{...taxPolicy,validFrom:'2026-10-15T00:00:00.001Z'}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'BILLING_TAX_POLICY_EXPIRED_OR_NOT_EFFECTIVE'});
});
test('exact expiration boundary fails closed, still no DB-write permission',async()=>{
 const {input}=harness({taxPolicy:{...taxPolicy,validUntil:'2026-10-16T12:00:00.000Z'}});
 await assert.rejects(prepareStripeTestRenewalReceipt(input),{message:'BILLING_TAX_POLICY_EXPIRED_OR_NOT_EFFECTIVE'});
});
