import test from 'node:test';
import assert from 'node:assert/strict';
import {stripeBalanceEvidence} from '../lib/stripe-balance-evidence.ts';
const charge={id:'txn_test101',source:'ch_test101',type:'charge',currency:'mxn',amount:24900,fee:1532,net:23368,status:'pending'};
const refund={id:'txn_test102',source:'re_test102',type:'refund',currency:'mxn',amount:-69900,fee:0,net:-69900,status:'pending'};
test('cycle 21: accept real-shaped charge and refund balance transactions as pending',()=>{
 assert.deepEqual(stripeBalanceEvidence(charge),{transactionId:charge.id,sourceId:charge.source,kind:'charge',amountCents:24900,feeCents:1532,netCents:23368,status:'pending'});
 assert.equal(stripeBalanceEvidence(refund)?.netCents,-69900);
});
test('cycle 21: reject fabricated fee, sign, currency, source, and status',()=>{
 for(const patch of [{net:24900},{fee:-1},{fee:NaN},{amount:0},{amount:-24900},{currency:'usd'},{source:'cus_unknown'},{status:'reconciled'},{id:'ch_test'}])
  assert.equal(stripeBalanceEvidence({...charge,...patch}),null,JSON.stringify(patch));
 for(const patch of [{source:'ch_test102'},{amount:100},{net:-69800},{fee:1}])
  assert.equal(stripeBalanceEvidence({...refund,...patch}),null,JSON.stringify(patch));
});
