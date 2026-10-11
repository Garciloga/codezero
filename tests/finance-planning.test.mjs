import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
const code=ts.transpileModule(fs.readFileSync(new URL('../lib/finance-planning.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const m={exports:{}};new Function('module','exports','require',code)(m,m.exports,createRequire(import.meta.url));
const {cashPlanning,outstanding,daysUntil}=m.exports;
const entry=(overrides={})=>({id:'abc',direction:'receivable',counterparty:'test',description:'demo',amount_total:1000,amount_paid:200,due_date:'2026-10-25',state:'open',...overrides});
test('partial receipts and outstanding values are not double-counted',()=>{
 const s=cashPlanning([entry(),entry({id:'pay',direction:'payable',amount_total:500,amount_paid:250})],'2026-10-11');
 assert.equal(s.outstandingReceivable,800);assert.equal(s.outstandingPayable,250);
 assert.equal(s.paidReceivables,200);assert.equal(s.paidPayables,250);
 assert.deepEqual(s.projections[0],{days:30,predictedIn:800,committedOut:250,optimistic:550,prudent:390,stressed:230});
});
test('future dates are transparent, overdue amounts prioritized',()=>{
 const s=cashPlanning([entry({due_date:'2026-10-09'}),entry({direction:'payable',due_date:'2026-10-17',amount_paid:0})],'2026-10-11');
 assert.equal(s.overdueReceivable,800);assert.equal(s.dueSoonCount,1);
 assert.equal(s.recommendation.type,'collection');assert.equal(s.nextReview,'2026-11-01');
});
test('cancelled or settled items never inflate open obligations',()=>{
 const s=cashPlanning([entry({state:'cancelled'}),entry({amount_paid:1000})],'2026-10-11');
 assert.equal(s.openCount,0);assert.equal(s.outstandingReceivable,0);
 assert.equal(outstanding(entry({state:'cancelled'})),0);
});
test('date horizon is UTC calendar date based',()=>{
 assert.equal(daysUntil('2026-11-01','2026-10-31'),1);
 assert.equal(daysUntil('2026-10-10','2026-10-11'),-1);
});
test('insufficient history never triggers artificial price rise forecast',()=>{
 const s=cashPlanning([],'2026-10-11');
 assert.equal(s.recommendation.type,'monitor');
 assert.equal(s.projections[2].prudent,0);
});
