import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 summarizeOwnerCrm,summarizeOwnerLedger,formatOwnerMxn,
} from '../lib/owner-command.ts';

test('commercial pipeline estimates never become booked cash',()=>{
 const now=new Date('2026-11-01T15:00:00Z');
 const deals=[
  {id:'1',name:'A',stage:'lead',expected_mxn_cents:100000,next_step:null,next_step_at:'2026-10-31T15:00:00Z',updated_at:'2026-10-31'},
  {id:'2',name:'B',stage:'proposal',expected_mxn_cents:200000,next_step:'Llamar',next_step_at:'2026-11-03T15:00:00Z',updated_at:'2026-11-01'},
  {id:'3',name:'C',stage:'won',expected_mxn_cents:500000,next_step:null,next_step_at:null,updated_at:'2026-10-01'},
  {id:'4',name:'D',stage:'lost',expected_mxn_cents:250000,next_step:null,next_step_at:null,updated_at:'2026-10-01'},
 ];
 const result=summarizeOwnerCrm(deals,now);
 assert.equal(result.active,2);
 assert.equal(result.weightedCents,125000);
 assert.equal(result.overdue.length,1);
 assert.equal(result.overdue[0].name,'A');
 assert.equal(result.winRate,0.5);
 assert.equal(result.byStage.won,1);
});
test('confirmed ledger totals reject void entries and leave taxes and cash separate',()=>{
 const summary=summarizeOwnerLedger([
  {kind:'income',status:'confirmed',amount_net:'249.00'},
  {kind:'expense',status:'confirmed',amount_net:'19.99'},
  {kind:'expense',status:'void',amount_net:100},
  {kind:'income',status:'pending',amount_net:25},
 ]);
 assert.deepEqual(summary,{incomeCents:24900,expenseCents:1999,marginCents:22901,entriesCount:2});
 assert.match(formatOwnerMxn(summary.incomeCents),/249/);
});
test('direction route is owner-only, read-only and surfaces partial/unavailable datasets',()=>{
 const page=readFileSync(new URL('../app/admin/direccion/page.tsx',import.meta.url),'utf8');
 const admin=readFileSync(new URL('../app/admin/page.tsx',import.meta.url),'utf8');
 assert.match(page,/role!=='owner'/);
 assert.match(page,/requireAdmin\(user.id\)/);
 assert.match(page,/financialPartial/);
 assert.match(page,/commercialPartial/);
 assert.match(page,/NO es ingreso/);
 assert.match(page,/No equivale a saldo bancario, MRR/);
 assert.doesNotMatch(page,/\.insert\(|\.update\(|\.delete\(/);
 assert.match(admin,/href="\/admin\/direccion"/);
});
test('receipt success requires a readback of the confirmed entry and its attached invoice',()=>{
 const receipt=readFileSync(new URL('../app/api/internal/finance/entries/with-document/route.ts',import.meta.url),'utf8');
 const ledger=readFileSync(new URL('../app/internal/finance/page.tsx',import.meta.url),'utf8');
 assert.match(receipt,/finance_create_receipt_expense_v1/);
 assert.match(receipt,/finance_entries'\)\.select\('id,status,kind'/);
 assert.match(receipt,/finance_documents'\)\.select\('id'/);
 assert.match(receipt,/posted\.data\?\.status!=='confirmed'/);
 assert.match(receipt,/receipt:'verified'/);
 assert.match(receipt,/receipt:'check'/);
 assert.match(ledger,/Ver movimiento registrado/);
 assert.match(ledger,/No lo registres otra vez/);
});
