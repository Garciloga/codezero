import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
const source=readFileSync(new URL('../lib/finance-reporting.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};
new Function('module','exports','require',code)(mod,mod.exports,createRequire(import.meta.url));
const {loadCompleteFinanceRows,mexicoCityDate}=mod.exports;
const fixture=(length)=>Array.from({length},(_,id)=>({id,amount_net:100}));
const paged=(entries)=>async(from,to)=>({data:entries.slice(from,to+1),error:null});
test('500 rows returned exactly: follow-on empty page confirms complete collection',async()=>{
 let calls=0;
 const rows=await loadCompleteFinanceRows(async(from,to)=>{calls++;return paged(fixture(500))(from,to)});
 assert.equal(rows.length,500);assert.equal(calls,2);
});
test('1001 movements: every row is included exactly once and can be summarized',async()=>{
 const rows=await loadCompleteFinanceRows(paged(fixture(1001)));
 assert.equal(rows.length,1001);assert.equal(new Set(rows.map(r=>r.id)).size,1001);
 assert.equal(rows.reduce((sum,r)=>sum+r.amount_net,0),100100);
});
test('a transient page error never yields a misleading partial financial report',async()=>{
 await assert.rejects(loadCompleteFinanceRows(async(from,to)=>from===500?{data:null,error:{message:'down'}}:paged(fixture(600))(from,to)),/FINANCE_REPORT_UNAVAILABLE/);
});
test('null, oversized and excessive source pages fail closed',async()=>{
 await assert.rejects(loadCompleteFinanceRows(async()=>({data:null,error:null})),/FINANCE_REPORT_UNAVAILABLE/);
 await assert.rejects(loadCompleteFinanceRows(async()=>({data:fixture(501),error:null})),/FINANCE_REPORT_UNAVAILABLE/);
 await assert.rejects(loadCompleteFinanceRows(paged(fixture(20001))),/FINANCE_REPORT_LIMIT_EXCEEDED/);
});
test('Mexican dates preserve current local day at 18:30 CDMX and calendar rollover',()=>{
 assert.equal(mexicoCityDate(new Date('2026-10-16T00:30:00Z')),'2026-10-15');
 assert.equal(mexicoCityDate(new Date('2026-11-01T05:59:00Z')),'2026-10-31');
 assert.equal(mexicoCityDate(new Date('2026-11-01T06:00:00Z')),'2026-11-01');
});
test('invalid clock input is rejected rather than displaying a bogus date',()=>{
 assert.throws(()=>mexicoCityDate(new Date('invalid')),/FINANCE_INVALID_DATE/);
});

// Integration guards: never regress the idempotent financial forms when bringing in full-ledger reporting.
test('integrated finance entry and obligation forms retain immutable idempotency keys',()=>{
 const entry=readFileSync(new URL('../app/internal/finance/page.tsx',import.meta.url),'utf8');
 const plan=readFileSync(new URL('../app/internal/finance/planning/page.tsx',import.meta.url),'utf8');
 const api=readFileSync(new URL('../app/api/internal/finance/obligations/route.ts',import.meta.url),'utf8');
 for(const [name,src] of [['entry',entry],['obligation',plan]]){
  assert.match(src,/name="request_key" value=\\{randomUUID\\(\\)\\}/,name+' missing request key');
  assert.match(src,/mexicoCityDate\\(\\)/,name+' must use Mexican local date');
  assert.match(src,/loadCompleteFinanceRows\\(/,name+' must aggregate complete paged dataset');
 }
 assert.match(api,/p_request_key:requestKey/,'obligation API must forward request key');
});
