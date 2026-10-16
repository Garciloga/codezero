import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectSignedStripeTestInvoiceEvent} from '../lib/billing/stripe-test-signed-event.ts';
const event={id:'evt_test12345',type:'invoice.paid',livemode:false,data:{object:{id:'in_test12345',object:'invoice',livemode:false,status:'paid'}}};
const body=JSON.stringify(event);
const header='t=1234567890,v1=validmock';
const secret='whsec_test_only_not_real';
const check=(e=event,verify=(b,s,w)=>e)=>inspectSignedStripeTestInvoiceEvent({constructEvent:verify},body,header,secret);
test('signed Stripe TEST envelope produces a non-authorizing fresh-fetch request',()=>{
 let captured;const r=check(event,(b,s,w)=>{captured=[b,s,w];return event;});
 assert.deepEqual(captured,[body,header,secret]);assert.equal(r.invoiceId,event.data.object.id);
 assert.equal(r.eventId,event.id);assert.equal(r.requiresFreshInvoiceAndSubscriptionFetch,true);
 assert.equal(r.paymentVerified,false);assert.equal(r.mayWriteDatabase,false);assert.equal(r.mayMutateStripe,false);
});
test('SDK rejection denies the event without continuing',()=>assert.throws(()=>check(event,()=>{throw Error('bad HMAC')}),{message:'STRIPE_WEBHOOK_SIGNATURE_INVALID'}));
test('Live events and a live invoice are both rejected',()=>{
 for(const e of [{...event,livemode:true},{...event,data:{object:{...event.data.object,livemode:true}}}])
  assert.throws(()=>check(e),{message:'STRIPE_TEST_EVENT_REQUIRED'});
});
test('only invoice.paid events may be admitted',()=>{
 for(const type of ['invoice.created','invoice.payment_failed','customer.subscription.deleted'])
  assert.throws(()=>check({...event,type}),{message:'BILLING_EVENT_TYPE_UNSUPPORTED'});
});
test('object must be an invoice, not another Stripe record',()=>assert.throws(()=>check({...event,data:{object:{...event.data.object,object:'subscription'}}}),{message:'BILLING_EVENT_TYPE_UNSUPPORTED'}));
test('event and invoice references cannot be empty or malformed',()=>{
 assert.throws(()=>check({...event,id:'oops'}),{message:'STRIPE_WEBHOOK_REFERENCE_INVALID'});
 assert.throws(()=>check({...event,data:{object:{...event.data.object,id:'evt_notinvoice'}}}),{message:'STRIPE_WEBHOOK_REFERENCE_INVALID'});
});
test('missing signature, malformed secret, empty raw payload and oversized payload fail closed',()=>{
 const good={constructEvent:()=>event};
 for(const args of [['','goodmock12345',secret],[body,'tiny',secret],[body,header,'sk_test_fake'],['a'.repeat(2000001),header,secret]])
  assert.throws(()=>inspectSignedStripeTestInvoiceEvent(good,...args),{message:'STRIPE_WEBHOOK_INPUT_INVALID'});
});
test('absence of a verified event is denied',()=>assert.throws(()=>check(event,()=>null),{message:'STRIPE_TEST_EVENT_REQUIRED'}));
