import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canBindPaidCheckout} from '../lib/stripe-owner-binding.ts';
const userId='00000000-0000-4000-8000-000000000011';
const good={id:userId,status:'active',stripe_customer_id:null,stripe_subscription_id:null};
const ref={userId,referenceId:userId,customerId:'cus_qa',subscriptionId:'sub_qa',profile:good};
test('cycle 17: verified Checkout binds only the signed account and payment customer',()=>{
 assert.equal(canBindPaidCheckout(ref),true);
 assert.equal(canBindPaidCheckout({...ref,referenceId:'another-user'}),false);
 assert.equal(canBindPaidCheckout({...ref,customerId:null}),false);
 assert.equal(canBindPaidCheckout({...ref,subscriptionId:null}),false);
 assert.equal(canBindPaidCheckout({...ref,profile:{...good,status:'suspended'}}),false);
 assert.equal(canBindPaidCheckout({...ref,profile:{...good,stripe_customer_id:'cus_different'}}),false);
 assert.equal(canBindPaidCheckout({...ref,profile:{...good,stripe_subscription_id:'sub_other'}}),false);
 assert.equal(canBindPaidCheckout({...ref,profile:{...good,stripe_customer_id:'cus_qa',stripe_subscription_id:'sub_qa'}}),true);
});
test('cycle 17: webhook verifies account binding before paid-plan update',()=>{
 const source=readFileSync(new URL('../app/api/stripe/webhook/route.ts',import.meta.url),'utf8');
 assert.match(source,/canBindPaidCheckout\(/);
 assert.ok(source.indexOf('canBindPaidCheckout({')<source.indexOf('let guardedWrite=admin.from("profiles").update({'));
});

test('checkout binding update is conditional on the previously read customer and subscription',()=>{
 const src=readFileSync(new URL('../app/api/stripe/webhook/route.ts',import.meta.url),'utf8');
 for(const field of ['stripe_customer_id','stripe_subscription_id']){
  assert.ok(src.includes('.is("'+field+'",null)'));
  assert.ok(src.includes('.eq("'+field+'",boundProfile.'+field+')'));
 }
 assert.match(src,/changed\?\.length!==1/);
 assert.ok(src.includes('STRIPE_CHECKOUT_BINDING_CHANGED'));
});
