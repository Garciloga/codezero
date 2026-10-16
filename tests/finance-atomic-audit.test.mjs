import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('finance creation uses atomic RPCs with service role-only execution',()=>{
  const checks=[
    ['app/api/internal/finance/entries/route.ts','supabase/drafts/2026-10/20261011121000_internal_rbac_finance_mx_draft.sql','finance_create_manual_entry'],
    ['app/api/internal/finance/obligations/route.ts','supabase/drafts/2026-10/20261011124500_finance_obligation_tracking_draft.sql','finance_create_manual_obligation']
  ];
  for(const [route,migration,rpc] of checks){
    const api=read(route),sql=read(migration);
    assert.ok(api.includes("admin.rpc('"+rpc+"'"),rpc+' missing from route');
    assert.ok(sql.includes('FUNCTION public.'+rpc+'('),rpc+' missing from migration');
    assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.'+rpc),rpc+' missing service role grant');
    assert.ok(sql.includes('REVOKE ALL ON FUNCTION public.'+rpc),rpc+' missing revoke');
    const func=sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.'+rpc));
    assert.ok(func.includes('INSERT INTO public.admin_audit_log'),rpc+' missing transactional audit');
  }
});


test('manual finance entry form and RPC require an immutable request key',()=>{
  const ui=read('app/internal/finance/page.tsx'),route=read('app/api/internal/finance/entries/route.ts');
  const sql=read('supabase/drafts/2026-10/20261011121000_internal_rbac_finance_mx_draft.sql');
  assert.match(ui,/name="request_key" value=\{randomUUID\(\)\}/);
  assert.match(route,/p_request_key:requestKey/);
  assert.match(route,/financeRpcFailure\(error\)/);
  assert.match(read('lib/finance-rpc-errors.ts'),/IDEMPOTENCY_CONFLICT/);
  assert.match(sql,/request_key uuid NOT NULL UNIQUE/);
  assert.match(sql,/pg_advisory_xact_lock/);
  assert.match(sql,/previous_entry\.status <> 'confirmed'/);
  assert.match(sql,/IS DISTINCT FROM/);
  assert.match(sql,/DROP FUNCTION IF EXISTS public\.finance_create_manual_entry/);
  assert.match(sql,/REVOKE ALL ON FUNCTION public\.finance_create_manual_entry\(date,text,text,numeric,numeric,numeric,boolean,text,numeric,numeric,uuid,uuid\)/);
});


test('obligation creation is idempotent across UI, route and invoker RPC',()=>{
  const ui=read('app/internal/finance/planning/page.tsx');
  const route=read('app/api/internal/finance/obligations/route.ts');
  const sql=read('supabase/drafts/2026-10/20261011124500_finance_obligation_tracking_draft.sql');
  assert.match(ui,/<input type="hidden" name="request_key" value=\{randomUUID\(\)\}\/\>/);
  assert.match(route,/!dateOk\(due\)\|\|!idOk\(requestKey\)/);
  assert.match(route,/p_request_key:requestKey/);
  assert.match(route,/financeRpcFailure\(error\)/);
  assert.match(read('lib/finance-rpc-errors.ts'),/error\.code==='23505'/);
  assert.match(sql,/request_key uuid NOT NULL UNIQUE/);
  assert.match(sql,/DROP FUNCTION IF EXISTS public\.finance_create_manual_obligation\(text,text,text,numeric,date,uuid\)/);
  assert.match(sql,/previous_obligation\.created_by/);
  assert.match(sql,/pg_advisory_xact_lock/);
  assert.match(sql,/IDEMPOTENCY_CONFLICT/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.finance_create_manual_obligation\(text,text,text,numeric,date,uuid,uuid\) TO service_role/);
});
