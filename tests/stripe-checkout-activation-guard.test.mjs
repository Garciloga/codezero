import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertPaidCheckoutActivation} from '../lib/stripe-checkout-verification.ts';

const user='11111111-1111-4111-8111-111111111111';
const sub='sub_qa_audit';
const paid={id:user,plan_name:'pro',billing_status:'active',stripe_subscription_id:sub};
test('a verified paid checkout must have a persisted matching active entitlement',()=>{
 assert.doesNotThrow(()=>assertPaidCheckoutActivation(paid,user,'pro',sub));
 for(const invalid of [
  null,
  {...paid,id:'22222222-2222-4222-8222-222222222222'},
  {...paid,plan_name:'starter'},
  {...paid,billing_status:'past_due'},
  {...paid,stripe_subscription_id:'sub_other'},
  {...paid,stripe_subscription_id:null},
 ]){
  assert.throws(()=>assertPaidCheckoutActivation(invalid,user,'pro',sub),/CHECKOUT_ACTIVATION_NOT_PERSISTED/);
 }
});
test('webhook readback blocks acknowledgement and discount capture if no row was updated',()=>{
 const route=readFileSync('app/api/stripe/webhook/route.ts','utf8');
 const checkpoint=route.indexOf('assertPaidCheckoutActivation(activated,userId,verifiedPlan,subId)');
 const capture=route.indexOf("p0_discount_capture_checkout",checkpoint);
 const acknowledgement=route.lastIndexOf('await finishStripeEvent(admin,event.id,lease.token,true);');
 assert.ok(route.includes(".select('id,plan_name,billing_status,stripe_subscription_id').maybeSingle()"));
 assert.ok(checkpoint>0&&capture>checkpoint&&acknowledgement>checkpoint);
 assert.ok(route.includes("await finishStripeEvent(admin,event.id,lease.token,false)"));
});
