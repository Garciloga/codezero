import test from 'node:test';import assert from 'node:assert/strict';
import {validatedStripePayout} from '../lib/stripe-payout-validation.ts';
const p={id:'po_test11',amount:13368,currency:'mxn',status:'paid',livemode:false};
const a={transactionId:'txn_a11',sourceId:'ch_a11',kind:'charge',amountCents:24900,feeCents:1532,netCents:23368,status:'available'};
const b={transactionId:'txn_b11',sourceId:'re_b11',kind:'refund',amountCents:-10000,feeCents:0,netCents:-10000,status:'available'};
test('cycle 31: exact Stripe payout gross/fee/refund composition without bank claim',()=>{
 assert.deepEqual(validatedStripePayout(p,[a,b]),{payoutId:'po_test11',amountCents:13368,
 stripeStatus:'paid',transactionIds:['txn_a11','txn_b11'],memberNetCents:13368,stripeMatched:true,bankConfirmed:false});
});
test('cycle 31: block pending, duplicate, mismatched, and fabricated payouts',()=>{
 assert.equal(validatedStripePayout(p,[a,{...b,status:'pending'}]),null);
 assert.equal(validatedStripePayout(p,[a,a]),null);
 assert.equal(validatedStripePayout({...p,amount:13367},[a,b]),null);
 assert.equal(validatedStripePayout({...p,currency:'usd'},[a,b]),null);
 assert.equal(validatedStripePayout({...p,status:'failed'},[a,b]),null);
 assert.equal(validatedStripePayout(p,[]),null);
 assert.equal(validatedStripePayout(p,[a,{...b,netCents:-9999}]),null);
});
