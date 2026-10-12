import test from 'node:test';
import assert from 'node:assert/strict';
import {
  billingEnforcementEnabled, baseSubscriptionPeriodEnd, resolvePersonalBillingAccess
} from '../lib/garciloga-billing-policy.ts';
const base={status:'active',role:'student',plan_name:'pro',billing_status:'active',stripe_subscription_id:'sub_123',paid_access_until:'2026-11-11T00:00:00.000Z'};
const now=Date.parse('2026-10-11T00:00:00Z');
test('active subscriber can continue until paid period end, not one instant later',()=>{
 assert.equal(resolvePersonalBillingAccess(base,now).effectivePlan,'pro');
 assert.equal(resolvePersonalBillingAccess(base,Date.parse(base.paid_access_until)).reason,'paid_period_ended');
});
test('payment failure does not extend the period or erase learning',()=>{
 assert.equal(resolvePersonalBillingAccess({...base,billing_status:'past_due'},now).blocked,false);
 assert.equal(resolvePersonalBillingAccess({...base,billing_status:'past_due'},Date.parse(base.paid_access_until)).blocked,true);
 assert.equal(resolvePersonalBillingAccess({...base,billing_status:'unpaid'},now).effectivePlan,'free');
});
test('missing verified period fails closed; expired subscription is not renewed by status',()=>{
 assert.equal(resolvePersonalBillingAccess({...base,paid_access_until:null},now).reason,'payment_unverified');
 assert.equal(resolvePersonalBillingAccess({...base,billing_status:'active',paid_access_until:'2026-09-01T00:00:00Z'},now).effectivePlan,'free');
});
test('owner, free, admin and manual grants keep intended scope',()=>{
 assert.equal(resolvePersonalBillingAccess({...base,role:'owner'},now+9999999999).effectivePlan,'pro');
 assert.equal(resolvePersonalBillingAccess({...base,plan_name:'free'},now).effectivePlan,'free');
 assert.equal(resolvePersonalBillingAccess({...base,stripe_subscription_id:null,billing_status:null},now).effectivePlan,'pro');
 assert.equal(resolvePersonalBillingAccess({...base,stripe_subscription_id:null,billing_status:'canceled'},now).effectivePlan,'free');
 assert.equal(resolvePersonalBillingAccess({...base,status:'suspended'},now).effectivePlan,'free');
});
test('flag is OFF by default to protect pre-migration accounts',()=>{
 assert.equal(billingEnforcementEnabled({}),false);
 assert.equal(billingEnforcementEnabled({GARCILOGA_BILLING_PERIOD_ENFORCEMENT:'1'}),true);
 assert.equal(resolvePersonalBillingAccess(base,now+9999999999,false).effectivePlan,'pro');
});
test('base period must come from exactly one configured base item, not AI add-on',()=>{
 const items=[{price:{id:'ai'},current_period_end:1999999999},{price:{id:'starter'},current_period_end:1799999999}];
 assert.equal(baseSubscriptionPeriodEnd(items,['starter','pro']),new Date(1799999999*1000).toISOString());
 assert.equal(baseSubscriptionPeriodEnd(items,['unknown']),null);
 assert.equal(baseSubscriptionPeriodEnd([...items,{price:{id:'pro'},current_period_end:1799999999}],['starter','pro']),null);
});
