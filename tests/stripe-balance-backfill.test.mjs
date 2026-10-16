import test from 'node:test';import assert from 'node:assert/strict';
import {collectStripeBalanceEvidence,replayStripeBalanceEvidence} from '../lib/stripe-balance-backfill.ts';
const charge={id:'txn_qa1',source:'ch_qa1',type:'charge',currency:'mxn',amount:24900,fee:1532,net:23368,status:'pending'};
const refund={id:'txn_qa2',source:'re_qa2',type:'refund',currency:'mxn',amount:-10000,fee:0,net:-10000,status:'pending'};
test('cycle 28: complete pagination before applying any change',async()=>{
 const cursors=[];
 const rows=await collectStripeBalanceEvidence(async cursor=>{cursors.push(cursor);return cursor?{data:[refund],has_more:false}:{data:[charge],has_more:true};});
 assert.equal(rows.length,2);assert.deepEqual(cursors,[undefined,'txn_qa1']);
 let count=0;assert.equal(await replayStripeBalanceEvidence(rows,async()=>{count++;return {data:true,error:null};}),2);assert.equal(count,2);
});
test('cycle 28: fail closed on incomplete cursor, duplicate and invalid movement',async()=>{
 await assert.rejects(collectStripeBalanceEvidence(async()=>({data:[],has_more:true})),/STRIPE_CURSOR_STALLED/);
 let pages=0;
 await assert.rejects(collectStripeBalanceEvidence(async()=>({data:[charge],has_more:pages++===0})),/STRIPE_CURSOR_DUPLICATE/);
 await assert.rejects(collectStripeBalanceEvidence(async()=>({data:[{...charge,net:24900}],has_more:false})),/STRIPE_BALANCE_INVALID/);
 await assert.rejects(collectStripeBalanceEvidence(async()=>({data:[charge,refund],has_more:false}),1),/STRIPE_BALANCE_LIMIT/);
});
test('cycle 28: duplicate replay is rejected before writing and RPC failures abort',async()=>{
 let calls=0;
 const row={transactionId:'txn_qa1',sourceId:'ch_qa1',kind:'charge',amountCents:24900,feeCents:1532,netCents:23368,status:'pending'};
 await assert.rejects(replayStripeBalanceEvidence([row,row],async()=>{calls++;return {data:true,error:null};}),/STRIPE_REPLAY_DUPLICATE/);
 assert.equal(calls,0);
 await assert.rejects(replayStripeBalanceEvidence([row],async()=>({data:null,error:{code:'db'}})),/STRIPE_REPLAY_WRITE_FAILED/);
});