import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
function load(file){
 const source=fs.readFileSync(new URL('../lib/'+file+'.ts',import.meta.url),'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};new Function('module','exports','require',compiled)(mod,mod.exports,createRequire(import.meta.url));return mod.exports;
}
const {proposeFinanceReconciliation}=load('finance-reconciliation');
const a={id:'ob-1',direction:'receivable',currency:'MXN',totalMinor:11600,paidMinor:1000,state:'open'};
const b={source:'stripe',externalId:'in_123456',kind:'collection',amountMinor:10000,currency:'MXN',occurredOn:'2026-10-13',state:'settled',obligationId:'ob-1'};
test('proposes a settled receivable without auto posting or CFDI claims',()=>{
 const r=proposeFinanceReconciliation([b],[a]);
 assert.equal(r.decisions[0].status,'matchable');assert.equal(r.proposedAmountMinor,10000);
 assert.equal(r.automaticallyPosted,false);assert.equal(r.cfdiVerified,false);
});
test('idempotence: identical duplicate and recorded external event are held',()=>{
 let r=proposeFinanceReconciliation([b,b],[a]);
 assert.deepEqual(r.decisions.map(x=>x.status),['matchable','duplicate']);
 r=proposeFinanceReconciliation([b],[a],new Set(['stripe:in_123456']));
 assert.equal(r.decisions[0].reason,'ALREADY_RECORDED');
});
test('conflicting duplicated source IDs raise blocking conflict',()=>{
 const r=proposeFinanceReconciliation([b,{...b,amountMinor:600}],[a]);
 assert.equal(r.decisions[1].status,'conflict');assert.equal(r.readyForReview,false);
});
test('cannot overpay with multiple events even if individually valid',()=>{
 const r=proposeFinanceReconciliation([b,{...b,externalId:'in_876543',amountMinor:601}],[a]);
 assert.equal(r.decisions[1].reason,'EXCEEDS_REMAINING');
});
test('failed/pending, unknown, mismatched currency and wrong direction do not settle',()=>{
 const variations=[{...b,state:'pending'},{...b,obligationId:'other'},
  {...b,currency:'USD'},{...b,kind:'disbursement'},{...b,amountMinor:0}];
 const expected=['NOT_SETTLED','OBLIGATION_NOT_FOUND_OR_UNSCOPED','UNSUPPORTED_CURRENCY','DIRECTION_MISMATCH','INVALID_EVIDENCE'];
 variations.forEach((v,i)=>assert.equal(proposeFinanceReconciliation([v],[a]).decisions[0].reason,expected[i]));
});
test('refunds and Stripe fees always await explicit classification and accounting',()=>{
 for(const kind of ['refund','fee']){
  const r=proposeFinanceReconciliation([{...b,kind}],[a]);
  assert.equal(r.decisions[0].status,'review');
 }
});
test('cancellation, malformed dates, and foreign tenant/unscoped IDs are rejected',()=>{
 assert.equal(proposeFinanceReconciliation([b],[{...a,state:'cancelled'}]).decisions[0].reason,'OBLIGATION_CANCELLED');
 assert.equal(proposeFinanceReconciliation([{...b,occurredOn:'2026-02-30'}],[a]).decisions[0].reason,'INVALID_EVIDENCE');
 assert.equal(proposeFinanceReconciliation([b],[]).decisions[0].status,'review');
});
