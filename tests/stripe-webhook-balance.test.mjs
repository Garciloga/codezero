import test from 'node:test';import assert from 'node:assert/strict';
import {stripeBalanceEventPointer,stripeBalanceEventEvidence} from '../lib/stripe-webhook-balance.ts';
const evt=(type,object)=>({type,data:{object}});
test('cycle 26: only successful charge and refund signed events become balance pointers',()=>{
 assert.deepEqual(stripeBalanceEventPointer(evt('charge.succeeded',{id:'ch_test1',status:'succeeded',balance_transaction:'txn_test1'})),
  {kind:'charge',sourceId:'ch_test1',transactionId:'txn_test1'});
 assert.deepEqual(stripeBalanceEventPointer(evt('refund.updated',{id:'re_test2',status:'succeeded',balance_transaction:{id:'txn_test2'}})),
  {kind:'refund',sourceId:'re_test2',transactionId:'txn_test2'});
 assert.equal(stripeBalanceEventPointer(evt('charge.failed',{id:'ch_test1'})),null);
 assert.equal(stripeBalanceEventPointer(evt('refund.created',{id:'re_test2',status:'pending'})),null);
 assert.throws(()=>stripeBalanceEventPointer(evt('refund.updated',{id:'re_test2',status:'succeeded',balance_transaction:null})),/BALANCE_TRANSACTION_NOT_READY/);
});
test('cycle 26: remote balance must belong to exactly the signed source',()=>{
 const ptr={kind:'charge',sourceId:'ch_test1',transactionId:'txn_test1'};
 const tx={id:'txn_test1',source:'ch_test1',type:'charge',currency:'mxn',amount:24900,fee:1532,net:23368,status:'pending'};
 assert.equal(stripeBalanceEventEvidence(ptr,tx).feeCents,1532);
 assert.throws(()=>stripeBalanceEventEvidence(ptr,{...tx,source:'ch_other'}),/STRIPE_BALANCE_SOURCE_MISMATCH/);
 assert.throws(()=>stripeBalanceEventEvidence(ptr,{...tx,id:'txn_other'}),/BALANCE_TRANSACTION_CHANGED/);
 assert.throws(()=>stripeBalanceEventEvidence(ptr,{...tx,net:24900}),/STRIPE_BALANCE_SOURCE_MISMATCH/);
});
