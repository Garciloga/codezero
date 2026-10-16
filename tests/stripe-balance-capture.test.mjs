import test from 'node:test';import assert from 'node:assert/strict';
import {captureStripeBalanceEvidence} from '../lib/stripe-balance-capture.ts';
const good={type:'charge.succeeded',data:{object:{id:'ch_qa123',status:'succeeded',balance_transaction:'txn_qa123'}}};
const tx={id:'txn_qa123',source:'ch_qa123',type:'charge',currency:'mxn',amount:24900,fee:1532,net:23368,status:'pending'};
test('cycle 27: signed balance event is read, validated and recorded once',async()=>{
 let fetched=0,written=0;
 const status=await captureStripeBalanceEvidence(good,async()=>{fetched++;return tx;},async e=>{written++;assert.equal(e.netCents,23368);return {data:true,error:null};});
 assert.equal(status,'recorded');assert.equal(fetched,1);assert.equal(written,1);
});
test('cycle 27: unsigned irrelevant events never trigger a ledger write',async()=>{
 const status=await captureStripeBalanceEvidence({type:'invoice.paid',data:{object:{}}},async()=>{throw Error('READ');},async()=>{throw Error('WRITE');});
 assert.equal(status,'ignored');
});
test('cycle 27: mismatch or RPC failure cannot acknowledge a succeeded balance capture',async()=>{
 await assert.rejects(captureStripeBalanceEvidence(good,async()=>({...tx,source:'ch_wrong'}),async()=>({data:true,error:null})),/STRIPE_BALANCE_SOURCE_MISMATCH/);
 await assert.rejects(captureStripeBalanceEvidence(good,async()=>tx,async()=>({data:null,error:{code:'permission'}})),/STRIPE_BALANCE_LEDGER_UNAVAILABLE/);
});