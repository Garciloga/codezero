import test from 'node:test';import assert from 'node:assert/strict';
import {validatedRefundChargeLink} from '../lib/stripe-refund-charge.ts';
const r={id:'re_qa123',charge:'ch_qa123',amount:10000,currency:'mxn',status:'succeeded'};
const c={id:'ch_qa123',amount:24900,currency:'mxn',status:'succeeded',paid:true};
test('verified partial refund points to the original Stripe charge',()=>{
 assert.deepEqual(validatedRefundChargeLink(r,c),{refundId:r.id,chargeId:c.id,amountCents:10000,bankSettled:false});
});
test('wrong charge, excessive amount, or unfinished refund fail closed',()=>{
 assert.equal(validatedRefundChargeLink({...r,charge:'ch_other'},c),null);
 assert.equal(validatedRefundChargeLink({...r,amount:25000},c),null);
 assert.equal(validatedRefundChargeLink({...r,status:'pending'},c),null);
 assert.equal(validatedRefundChargeLink(r,{...c,paid:false}),null);
});