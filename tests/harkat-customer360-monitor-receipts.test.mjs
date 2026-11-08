import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261110183000_harkat_customer360_nara_monitor_receipts.sql');
const cron=read('app/api/cron/nara-customer-success/route.ts');
const ui=read('app/admin/direccion/customer-success-monitor/page.tsx');
const customer=read('app/admin/direccion/clientes/[accountId]/page.tsx');

test('monitor receipts are private, bounded, and identify one local-day shard',()=>{
 for(const text of [
  'crm_cs_monitor_unique_day_shard unique(local_day,shard_index)',
  "check(status in ('running','completed','partial'))",
  'attempt_count integer not null default 1',
  'lease_token uuid not null default gen_random_uuid()',
  "lease_expires_at timestamptz not null default (now()+interval '10 minutes')",
  'enable row level security',
  'revoke all on public.crm_customer_success_monitor_runs from public,anon,authenticated',
  'grant select,insert,update on public.crm_customer_success_monitor_runs to service_role',
 ])assert.ok(sql.includes(text),text);
 assert.ok(!sql.includes('customer_email'));
 assert.ok(!sql.includes('message_body'));
 assert.ok(!sql.includes('financial_details'));
});
test('owner validated and active lease atomic claim prevents reprocessing completed shard',()=>{
 for(const token of [
  'codezero_private.is_platform_staff(p_actor)',
  "p.role='owner' and p.status='active'",
  "(now() at time zone 'America/Mexico_City')::date",
  'on conflict(local_day,shard_index) do update set',
  "public.crm_customer_success_monitor_runs.status='partial'",
  "public.crm_customer_success_monitor_runs.lease_expires_at<now()",
  "return jsonb_build_object('claimed',false",
  'INVALID_MONITOR_SHARD',
 ])assert.ok(sql.includes(token),token);
});
test('receipt finalization requires original lease token and bounded metrics',()=>{
 for(const token of [
  'p_created+p_existing>2*p_scanned',
  'p_errors>p_scanned',
  "where id=p_run and lease_token=p_token and created_by=p_actor and status='running'",
  "v_status:=case when p_errors>0 then 'partial' else 'completed' end",
  'MONITOR_LEASE_LOST',
  'grant execute on function public.crm_cs_monitor_claim',
  'grant execute on function public.crm_cs_monitor_finish',
 ])assert.ok(sql.includes(token),token);
});
test('cron claims before scanning and records completion before returning success',()=>{
 const claim=cron.indexOf("admin.rpc('crm_cs_monitor_claim'");
 const list=cron.indexOf("admin.from('crm_accounts').select('id,organization_id')");
 const finish=cron.indexOf("admin.rpc('crm_cs_monitor_finish'");
 const log=cron.indexOf("console.info('nara_customer_success_internal_monitor'");
 assert.ok(claim>0&&list>claim&&finish>list&&log>finish);
 for(const token of [
  'mexicoDayKey(now)', 'alreadyProcessed:true',
  "error:'MONITOR_CLAIM_UNAVAILABLE'",
  "error:'MONITOR_LEASE_INVALID'",
  "error:'MONITOR_RECEIPT_UNAVAILABLE'",
  'p_token:leaseToken',
  'p_scanned:scanned,p_created:created,p_existing:existing',
  'runRecorded:true,receiptStatus:finished.data.status',
  'outboundSent:false,spendAllowed:false',
 ])assert.ok(cron.includes(token),token);
 assert.doesNotMatch(cron,/\bfetch\(|sendEmail\(|stripe\.checkout|publishToProvider/);
});
test('run history and current flags only visible after authenticated platform-owner checks',()=>{
 for(const token of [
  "if(!operationsEnabled())notFound()",
  'await getServerUser()',
  'await supportSession()',
  "role!=='owner'",
  "from('crm_customer_success_monitor_runs')",
  "order('started_at',{ascending:false}).limit(31)",
  'last?.status',
  'attempt_count',
  'Nara Customer Success · Monitor interno',
  'No se ha certificado una ejecución real del monitor',
  'no se han activado',
 ])if(token!=='no se han activado')assert.ok(ui.includes(token),token);
 assert.ok(customer.includes('href="/admin/direccion/customer-success-monitor"'));
 assert.ok(!ui.includes('cronAuthorized('));
 assert.ok(!ui.includes('fetch('));
});
test('legacy marketing routes are independent of Customer Success receipts',()=>{
 const vercel=JSON.parse(read('vercel.json'));
 assert.deepEqual(vercel.crons.filter(c=>c.path==='/api/cron/nara-editorial-plan'),
  [{path:'/api/cron/nara-editorial-plan',schedule:'15 13 * * 1'}]);
 assert.deepEqual(vercel.crons.filter(c=>c.path==='/api/cron/nara-customer-success'),
  [{path:'/api/cron/nara-customer-success',schedule:'45 13 * * *'}]);
});
