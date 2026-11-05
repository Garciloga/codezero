import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';

// Synthetic keys and events ONLY. No network request, live credentials,
// customer records or Stripe API writes occur in this test.
const stripe=new Stripe('sk_test_synthetic_signatures_only');
const secret='whsec_synthetic_signatures_only';
const signedBody=(payload:string)=>stripe.webhooks.generateTestHeaderString({
 payload,secret
});
const fixture=JSON.stringify({
 id:'evt_QATestSignedEvent',object:'event',type:'invoice.paid',livemode:false,
 created:Math.floor(Date.now()/1000),data:{object:{id:'in_QAFakeInvoice'}}
});

test('Stripe SDK validates a correctly signed raw TEST event',()=>{
 const event=stripe.webhooks.constructEvent(fixture,signedBody(fixture),secret);
 assert.equal(event.type,'invoice.paid');
 assert.equal(event.livemode,false);
 assert.equal(event.id,'evt_QATestSignedEvent');
});

test('tampering with the signed raw body invalidates the webhook',()=>{
 const header=signedBody(fixture);
 assert.throws(()=>stripe.webhooks.constructEvent(
  fixture.replace('invoice.paid','invoice.payment_failed'),header,secret));
});

test('a different webhook signing secret cannot validate the same message',()=>{
 assert.throws(()=>stripe.webhooks.constructEvent(
  fixture,signedBody(fixture),'whsec_wrong_test_only'));
});
