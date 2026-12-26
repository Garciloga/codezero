import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyQaStripeInvoiceCollected}
 from '../lib/enterprise-qa-stripe-invoice-collection-policy.ts';
const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const paid={
 invoiceId:'in_TestRenewal2',invoiceCurrency:'mxn',
 amountPaidCents:890880,offStripeAmountCents:0,
 paymentsHaveMore:false,
 payments:[{
  invoiceId:'in_TestRenewal2',paymentIntentId:'pi_TestPayment2',
  paymentType:'payment_intent',status:'paid',amountPaidCents:890880,
  currency:'mxn',livemode:false
 }],
 intent:{
  id:'pi_TestPayment2',status:'succeeded',livemode:false,
  currency:'mxn',amountReceivedCents:890880
 }
};
const check=change=>verifyQaStripeInvoiceCollected({...paid,...change});
test('actual succeeded Stripe TEST payment may be observed but not grant licenses',()=>{
 const r=check({});
 assert.equal(r.verified,true);
 assert.equal(r.amountCollectedCents,890880);
 assert.equal(r.paymentIntentId,'pi_TestPayment2');
 assert.equal(r.observedOnly,true);
 assert.equal(r.authorizesRealLicenses,false);
});
test('invoice.paid marked outside of Stripe is not payment confirmation',()=>{
 for(const bad of [
  {offStripeAmountCents:890880},{offStripeAmountCents:1},
  {offStripeAmountCents:-1},{offStripeAmountCents:NaN},
  {payments:[]},{paymentsHaveMore:true},
  {payments:[...paid.payments,...paid.payments]},
  {amountPaidCents:0},{invoiceCurrency:'usd'}
 ])assert.throws(()=>check(bad),/QA_INVOICE_STRIPE_COLLECTION_UNVERIFIED/,JSON.stringify(bad));
});
test('missing, unpaid or misallocated PaymentIntent cannot certify renewal',()=>{
 const changes=[
  {intent:null},{intent:{...paid.intent,status:'requires_action'}},
  {intent:{...paid.intent,status:'processing'}},
  {intent:{...paid.intent,livemode:true}},
  {intent:{...paid.intent,amountReceivedCents:890879}},
  {intent:{...paid.intent,id:'pi_SomeoneElse'}},
  {payments:[{...paid.payments[0],status:'open'}]},
  {payments:[{...paid.payments[0],paymentIntentId:null}]},
  {payments:[{...paid.payments[0],paymentType:'out_of_band'}]},
  {payments:[{...paid.payments[0],invoiceId:'in_OtherTenantInvoice'}]},
  {payments:[{...paid.payments[0],livemode:true}]},
  {payments:[{...paid.payments[0],amountPaidCents:1}]},
  {payments:[{...paid.payments[0],currency:'usd'}]}
 ];
 for(const bad of changes)assert.throws(()=>check(bad),
  /QA_INVOICE_STRIPE_COLLECTION_UNVERIFIED/,JSON.stringify(bad));
});
test('server validates allocation, successful PaymentIntent and never creates a charge',()=>{
 const server=source('lib/enterprise-qa-post-amendment-renewal-webhook-server.ts');
 const runner=source('scripts/enterprise-modular-offline-check.mjs');
 assert.match(server,/stripe\.invoices\.retrieve\(notified\.id,\{expand:\['payments'\]\}\)/);
 assert.match(server,/stripe\.paymentIntents\.retrieve\(piId\)/);
 assert.match(server,/verifyQaStripeInvoiceCollected\(/);
 assert.match(server,/amount_paid_off_stripe/);
 assert.match(server,/paymentsHaveMore:verifiedInvoice\.payments\?\.has_more\?\?true/);
 assert.doesNotMatch(server,/stripe\.paymentIntents\.confirm\(|stripe\.paymentIntents\.capture\(|stripe\.invoices\.pay\(|stripe\.subscriptions\.update\(/);
 assert.match(runner,/enterprise-modular-qa-stripe-invoice-collection\.test\.mjs/);
});
