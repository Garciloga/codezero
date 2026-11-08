import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Nara Customer Success drafts are owner-only, RLS protected and idempotent each month',()=>{
 const sql=read('supabase/migrations/20261110175000_harkat_customer360_nara_cs_drafts.sql');
 for(const token of [
  'crm_customer_success_draft_unique unique(account_id,signal_key,month_bucket)',
  'crm_customer_success_drafts enable row level security',
  'revoke all on public.crm_customer_success_drafts from public,anon,authenticated',
  "role='owner'","codezero_private.is_platform_staff(p_actor)",
  "stage='won' and organization_id is not null",
  'on conflict (account_id,signal_key,month_bucket) do nothing',
  "date_trunc('month',now() at time zone 'America/Mexico_City')",
  'grant execute on function public.crm_capture_customer_success_draft',
  'grant execute on function public.crm_archive_customer_success_draft',
  "status='archived',archived_by=p_actor,archived_at=now()",
 ])assert.ok(sql.includes(token),token);
 assert.ok(!sql.includes('stripe_')&&!sql.includes('send_email'));
});
test('draft capture rederives server-side suggestions and does not trust client-entered titles',()=>{
 const route=read('app/api/admin/direccion/crm/route.ts');
 const shared=read('lib/crm-customer-success-server.ts');
 for(const token of [
  "action==='customer_success_draft_capture'",
  "action==='customer_success_draft_archive'",
  "role!=='owner'","isTrustedBrowserRequest(req)",
  'verifiedCustomerSuccessSuggestions(admin,id,account.organization_id)',
  'suggestions.find(s=>s.key===key)',
  'p_title:candidate.title','p_reason:candidate.reason','p_priority:candidate.priority',
  "admin.rpc('crm_archive_customer_success_draft'",
 ])assert.ok(route.includes(token),token);
 for(const token of [
  "admin.rpc('crm_customer_usage_snapshot'",
  "admin.rpc('crm_customer_support_summary'",
  "admin.rpc('crm_customer_pulse_summary'",
  'customerSuccessPriorities({',
 ])assert.ok(shared.includes(token),token);
 assert.ok(!route.includes('p_title:value('));
 assert.ok(!route.includes('p_reason:value('));
});
test('Nara inbox has explicit owner actions; no sending or auto-task execution',()=>{
 const page=read('app/admin/direccion/clientes/[accountId]/page.tsx');
 for(const token of [
  'id="nara-borradores"','crm_customer_success_drafts',
  'capturedThisMonth','customer_success_draft_capture',
  'customer_success_draft_archive','Guardar en bandeja de Nara',
  'No se crea una tarea de cliente ni se envían mensajes',
 ])assert.ok(page.includes(token),token);
 assert.ok(!page.includes('sendEmail('));
});
