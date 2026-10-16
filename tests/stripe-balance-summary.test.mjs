import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const load=(name,requireFn)=>{const source=readFileSync(new URL('../lib/'+name+'.ts',import.meta.url),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};new Function('module','exports','require',js)(mod,mod.exports,requireFn);return mod.exports;};
const evidence=load('stripe-balance-evidence',()=>{throw Error('no import');});
const {stripeBalanceSummary}=load('stripe-balance-summary',()=>evidence);
const charge={transactionId:'txn_t1',sourceId:'ch_t1',kind:'charge',amountCents:24900,feeCents:1532,netCents:23368,status:'pending'};
const refund={transactionId:'txn_t2',sourceId:'re_t2',kind:'refund',amountCents:-69900,feeCents:0,netCents:-69900,status:'available'};
test('cycle 23: fees and refunds stay separate from bank settlements',()=>{
 assert.deepEqual(stripeBalanceSummary([charge,refund]),{charges:24900,refunds:69900,fees:1532,net:-46532,pending:23368,available:-69900,bankSettled:false});
});
test('cycle 23: duplicate or inconsistent money fails closed',()=>{
 assert.throws(()=>stripeBalanceSummary([charge,charge]),/BALANCE_INVALID/);
 assert.throws(()=>stripeBalanceSummary([{...charge,netCents:24900}]),/BALANCE_INVALID/);
 assert.throws(()=>stripeBalanceSummary(Array(20001).fill(charge)),/BALANCE_LIMIT/);
});
