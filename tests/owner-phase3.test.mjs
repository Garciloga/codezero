import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,statSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {budgetAmountCents,summarizeVendorBudgets} from '../lib/owner-vendor-budget.ts';

const read=(file)=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
test('MXN vendor budgets parse exact cents and reject unsafe values',()=>{
 assert.equal(budgetAmountCents('249'),24900);
 assert.equal(budgetAmountCents('249.05'),24905);
 assert.equal(budgetAmountCents('0'),0);
 for(const s of ['-1','1.001','1e6','1000000000','1,000','1.'])assert.equal(budgetAmountCents(s),null);
});
test('budget versus paid vendor invoices never counts unlinked Stripe cash',()=>{
 const summary=summarizeVendorBudgets([
  {contract_id:'a',budget_cents:25000,version:1},
  {contract_id:'b',budget_cents:12000,version:1},
 ],[
  {contract_id:'a',base_cents:7000,currency:'MXN',fx_mxn:1},
  {contract_id:'a',base_cents:1500,currency:'USD',fx_mxn:20},
  {contract_id:'b',base_cents:500,currency:'USD',fx_mxn:null},
 ]);
 assert.equal(summary.totalBudgetCents,37000);
 assert.equal(summary.totalPaidCents,37000);
 assert.equal(summary.unknownFx,1);
 assert.equal(summary.rows.find(r=>r.contract_id==='a').varianceCents,-12000);
});
test('CRM update endpoint requires owner, origin, support isolation and checks allowed transitions',()=>{
 const route=read('app/api/admin/direccion/crm/route.ts');
 assert.match(route,/isTrustedBrowserRequest\(req\)/);
 assert.match(route,/await supportSession\(\)/);
 assert.match(route,/role!=='owner'/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/crmCanMove/);
 assert.match(route,/crm_add_note/);
 assert.match(route,/crm_move_stage/);
 const detail=read('app/admin/direccion/clientes/[accountId]/page.tsx');
 assert.match(detail,/action="\/api\/admin\/direccion\/crm"/);
 assert.match(detail,/Sin vínculo comercial verificado/);
 assert.match(detail,/no confirma una factura o suscripción cobrada/);
});
test('budgets are versioned owner-only and protected by service role + RLS',()=>{
 const sql=read('supabase/migrations/20261104120000_owner_vendor_budgets.sql');
 assert.match(sql,/owner_vendor_budgets/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on table.*anon,authenticated/);
 assert.match(sql,/grant execute[\s\S]*to service_role/);
 assert.match(sql,/role='owner'/);
 assert.match(sql,/BUDGET_VERSION_CONFLICT/);
 assert.match(sql,/IDEMPOTENCY_CONFLICT/);
 assert.match(sql,/admin_audit_log/);
 const api=read('app/api/admin/direccion/budgets/route.ts');
 assert.match(api,/await supportSession\(\)/);
 assert.match(api,/role!=='owner'/);
 assert.match(api,/isTrustedBrowserRequest/);
 assert.match(api,/owner_set_vendor_budget_v1/);
 assert.match(api,/owner_vendor_budgets/);
 assert.match(api,/verify\.error/);
 assert.match(api,/'check':'verified'/);
 const page=read('app/admin/direccion/finanzas/presupuestos/page.tsx');
 assert.match(page,/finops_payments/);
 assert.match(page,/finops_invoices/);
 assert.match(page,/finance_entries/);
 assert.match(page,/partial/);
 assert.match(page,/migrationReady/);
 assert.doesNotMatch(page,/stripe\.charges|stripe\.paymentIntents/);
});
test('all phase 3 source imports resolve',()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 for(const file of [
  'app/api/admin/direccion/crm/route.ts',
  'app/api/admin/direccion/budgets/route.ts',
  'app/admin/direccion/finanzas/presupuestos/page.tsx',
 ]){
  const source=read(file);
  for(const line of source.split('\n')){
   const match=line.match(/from ['"]([^'"]+)['"]/);
   if(!match||!match[1].startsWith('.'))continue;
   const location=resolve(root,dirname(file),match[1]);
   assert.ok((existsSync(location)&&statSync(location).isFile())||
    ['.ts','.tsx','.mjs','.js','/index.ts'].some(e=>existsSync(location+e)),
    file+' cannot resolve '+match[1]);
  }
 }
});
