import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
const source=readFileSync(new URL('../lib/finance-reporting.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};
new Function('module','exports','require',code)(mod,mod.exports,createRequire(import.meta.url));
const {loadCompleteFinanceRows,loadFinanceSnapshot,isFinanceEntrySnapshotRow,isFinanceObligationSnapshotRow,mexicoCityDate}=mod.exports;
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
  assert.match(src,/name="request_key" value=\{randomUUID\(\)\}/,name+' missing request key');
  assert.match(src,/mexicoCityDate\(\)/,name+' must use Mexican local date');
  assert.match(src,/loadFinanceSnapshot/,name+' must aggregate a consistent dataset');
 }
 assert.match(api,/p_request_key:requestKey/,'obligation API must forward request key');
});

test('single-response snapshot rejects missing, malformed and oversized source data',async()=>{
 const rows=fixture(1001), accept=()=>true;
 assert.equal((await loadFinanceSnapshot(async()=>({data:rows,error:null}),accept)).length,1001);
 await assert.rejects(loadFinanceSnapshot(async()=>({data:null,error:null}),accept),/FINANCE_SNAPSHOT_UNAVAILABLE/);
 await assert.rejects(loadFinanceSnapshot(async()=>({data:[null],error:null}),accept),/FINANCE_SNAPSHOT_UNAVAILABLE/);
 await assert.rejects(loadFinanceSnapshot(async()=>({data:[],error:{message:'db unavailable'}}),accept),/FINANCE_SNAPSHOT_UNAVAILABLE/);
 await assert.rejects(loadFinanceSnapshot(async()=>({data:fixture(20001),error:null}),accept),/FINANCE_REPORT_LIMIT_EXCEEDED/);
 await assert.rejects(loadFinanceSnapshot(async()=>({data:[{id:1}],error:null}),()=>false),/FINANCE_SNAPSHOT_INVALID_ROW/);
});
test('both finance pages use authorized one-shot RPC snapshots and preserve retry keys',()=>{
 const entry=readFileSync(new URL('../app/internal/finance/page.tsx',import.meta.url),'utf8');
 const plan=readFileSync(new URL('../app/internal/finance/planning/page.tsx',import.meta.url),'utf8');
 assert.match(entry,/\.rpc\('finance_entries_consistent_snapshot',\{p_month:month\}\)/);
 assert.match(plan,/\.rpc\('finance_obligations_consistent_snapshot'\)/);
 for(const s of [entry,plan]){
   assert.match(s,/loadFinanceSnapshot/);
   assert.match(s,/name="request_key" value=\{randomUUID\(\)\}/);
 }
 const sql=readFileSync(new URL('../supabase/drafts/2026-10/finance-consistent-snapshot.DRAFT.sql',import.meta.url),'utf8');
 for(const fn of ['finance_entries_consistent_snapshot','finance_obligations_consistent_snapshot']){
  assert.match(sql,new RegExp('FUNCTION public\\.'+fn));
  assert.match(sql,new RegExp('GRANT EXECUTE ON FUNCTION public\\.'+fn));
 }
 assert.equal((sql.match(/STABLE SECURITY INVOKER SET search_path = ''/g)||[]).length,2);
 assert.equal((sql.match(/LIMIT 20001/g)||[]).length,2);
});

test('snapshot rows fail closed on nonfinite money, invalid dates and impossible balances',async()=>{
 const id='00000000-0000-4000-8000-000000000001';
 const entry={id,operation_date:'2026-10-15',kind:'income',status:'confirmed',description:'Synthetic QA',amount_net:100,
  iva_rate:0.16,iva_creditable:false,retention_code:'none',iva_amount:16,withheld_isr:0,withheld_iva:0};
 const ob={id,due_date:'2026-10-16',direction:'receivable',state:'open',counterparty:'Client',description:'Invoice',
  amount_total:100,amount_paid:30};
 assert.equal(isFinanceEntrySnapshotRow(entry),true);
 assert.equal(isFinanceObligationSnapshotRow(ob),true);
 for(const v of [NaN,Infinity,-1,1.333]){
  assert.equal(isFinanceEntrySnapshotRow({...entry,amount_net:v}),false);
  assert.equal(isFinanceObligationSnapshotRow({...ob,amount_paid:v}),false);
 }
 assert.equal(isFinanceEntrySnapshotRow({...entry,operation_date:'2026-02-31'}),false);
 assert.equal(isFinanceObligationSnapshotRow({...ob,amount_paid:101}),false);
 assert.equal(isFinanceObligationSnapshotRow({...ob,due_date:'2026-13-01'}),false);
 await assert.rejects(
  loadFinanceSnapshot(async()=>({data:[entry,{...entry,amount_net:Infinity}],error:null}),isFinanceEntrySnapshotRow),
  /FINANCE_SNAPSHOT_INVALID_ROW/);
});
