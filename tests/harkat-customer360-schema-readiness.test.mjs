import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261110185000_harkat_customer360_schema_readiness.sql');
const page=read('app/admin/direccion/customer-success-monitor/page.tsx');

test('readiness is purely read-only and includes all four Customer 360 private tables',()=>{
 for(const table of [
  'crm_customer_support_links','crm_customer_pulse_responses',
  'crm_customer_success_drafts','crm_customer_success_monitor_runs'
 ])assert.ok(sql.includes("('"+table+"')"),table);
 assert.ok(sql.includes('language sql stable security invoker'));
 assert.doesNotMatch(sql,/\b(?:insert into|update|delete from|truncate)\s+public\./i);
});
test('readiness checks RLS and denies direct anon/authenticated table access',()=>{
 for(const token of [
  'c.relrowsecurity=true',
  "pg_catalog.has_table_privilege('service_role',c.oid,'SELECT')",
  "pg_catalog.has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')",
  "pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')",
 ])assert.ok(sql.includes(token),token);
});
test('service-only financial, tenant and customer success RPCs are explicitly checked',()=>{
 for(const fn of [
  'crm_customer_usage_snapshot(uuid)',
  'crm_customer_support_summary(uuid)',
  'crm_customer_pulse_summary(uuid)',
  'crm_customer_payment_reconciliation(uuid)',
  'crm_capture_customer_success_draft(uuid,uuid,text,text,text,text)',
  'crm_capture_customer_success_autodraft(uuid,uuid,text,text,text,text)',
  'crm_archive_customer_success_draft(uuid,uuid,uuid)',
  'crm_cs_monitor_claim(uuid,date,integer,integer,integer)',
  'crm_cs_monitor_finish(uuid,uuid,uuid,integer,integer,integer,integer,integer)',
  'crm_submit_customer_pulse(uuid,uuid,integer,integer,text)',
  'crm_withdraw_customer_pulse(uuid,uuid)',
  'crm_link_customer_support_ticket(uuid,bigint,uuid)',
 ])assert.ok(sql.includes('public.'+fn),fn);
 for(const token of [
  "has_function_privilege('service_role',v.oid,'EXECUTE')",
  "has_function_privilege('anon',v.oid,'EXECUTE')",
  "has_function_privilege('authenticated',v.oid,'EXECUTE')",
  'revoke all on function public.crm_customer360_schema_readiness()',
  'grant execute on function public.crm_customer360_schema_readiness()',
 ])assert.ok(sql.includes(token),token);
});
test('readiness requires onboarding, draft provenance and payment-allocation guards',()=>{
 for(const token of [
  'onboarding_milestone_column',
  "a.attname='milestone_key'",
  'autodraft_source_column',
  "a.attname='created_source'",
  'invoice_allocation_guard',
  'refund_allocation_needs_review',
  'charge_allocation_needs_review',
  "schema_ready",
  "checks_total",
  "checks_passed",
  "unmet",
 ])assert.ok(sql.includes(token),token);
});
test('a green schema deliberately never claims actual clients, cron or paid Stripe are certified',()=>{
 for(const token of [
  "'scope','SCHEMA_AND_PERMISSIONS_ONLY'",
  "'real_customer_certified',false",
  "'live_payment_certified',false",
  "'cron_execution_certified',false",
 ])assert.ok(sql.includes(token),token);
});
test('owner dashboard shows check results and fails closed when RPC or history tables are missing',()=>{
 for(const token of [
  "role!=='owner'",
  "admin.rpc('crm_customer360_schema_readiness')",
  'historyUnavailable=Boolean(error)',
  "schema?.schema_ready===true?'Conforme':schema?'Incompleto':'Sin verificación'",
  'schema.unmet.map',
  'no debe considerarse listo para publicar',
  'No se pudo consultar el historial de ejecuciones',
  'no la primera ejecución del cron, clientes reales ni pagos auténticos',
 ])assert.ok(page.includes(token),token);
 assert.ok(page.includes('if(await supportSession())notFound()'));
});
