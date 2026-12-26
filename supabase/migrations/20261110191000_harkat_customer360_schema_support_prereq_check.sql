-- Customer 360 final readiness: check three Stripe tables and two support metrics.
-- Existing 19 checks remain intact; 22 checks are needed for complete structure.
-- This checks platform prerequisites, NOT real-client flows or real Stripe settlement.
begin;

create or replace function public.crm_customer360_schema_readiness()
returns jsonb language sql stable security invoker set search_path='' as $$
with private_tables(name) as (
 values
  ('crm_customer_support_links'),
  ('crm_customer_pulse_responses'),
  ('crm_customer_success_drafts'),
  ('crm_customer_success_monitor_runs'),
  ('stripe_invoice_finance_snapshots'),
  ('stripe_invoice_charge_links'),
  ('stripe_refund_charge_links')
), table_checks as (
 select 'private_table:'||t.name as key,
  (c.oid is not null and c.relrowsecurity=true
   and coalesce(pg_catalog.has_table_privilege('service_role',c.oid,'SELECT'),false)
   and not coalesce(pg_catalog.has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE'),false)
   and not coalesce(pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE'),false)
  ) as passed
 from private_tables t
 left join pg_catalog.pg_class c
  on c.oid=pg_catalog.to_regclass('public.'||t.name)
), private_functions(signature) as (
 values
  ('public.crm_customer_usage_snapshot(uuid)'),
  ('public.crm_customer_support_summary(uuid)'),
  ('public.crm_customer_pulse_summary(uuid)'),
  ('public.crm_customer_payment_reconciliation(uuid)'),
  ('public.crm_capture_customer_success_draft(uuid,uuid,text,text,text,text)'),
  ('public.crm_capture_customer_success_autodraft(uuid,uuid,text,text,text,text)'),
  ('public.crm_archive_customer_success_draft(uuid,uuid,uuid)'),
  ('public.crm_cs_monitor_claim(uuid,date,integer,integer,integer)'),
  ('public.crm_cs_monitor_finish(uuid,uuid,uuid,integer,integer,integer,integer,integer)'),
  ('public.crm_submit_customer_pulse(uuid,uuid,integer,integer,text)'),
  ('public.crm_withdraw_customer_pulse(uuid,uuid)'),
  ('public.crm_link_customer_support_ticket(uuid,bigint,uuid)')
), function_checks as (
 select 'service_rpc:'||f.signature as key,
  (v.oid is not null
   and coalesce(pg_catalog.has_function_privilege('service_role',v.oid,'EXECUTE'),false)
   and not coalesce(pg_catalog.has_function_privilege('anon',v.oid,'EXECUTE'),false)
   and not coalesce(pg_catalog.has_function_privilege('authenticated',v.oid,'EXECUTE'),false)
  ) as passed
 from private_functions f
 left join pg_catalog.pg_proc v
  on v.oid=pg_catalog.to_regprocedure(f.signature)
), column_checks as (
 select 'onboarding_milestone_column' as key,exists(
  select 1 from pg_catalog.pg_attribute a
  where a.attrelid=pg_catalog.to_regclass('public.crm_customer_tasks')
   and a.attname='milestone_key' and a.attnum>0 and not a.attisdropped
 ) as passed
 union all
 select 'autodraft_source_column',exists(
  select 1 from pg_catalog.pg_attribute a
  where a.attrelid=pg_catalog.to_regclass('public.crm_customer_success_drafts')
   and a.attname='created_source' and a.attnum>0 and not a.attisdropped
 )
 union all
 select 'support_first_response_column',exists(
  select 1 from pg_catalog.pg_attribute a
  where a.attrelid=pg_catalog.to_regclass('public.support_tickets')
   and a.attname='first_response_at' and a.attnum>0 and not a.attisdropped
 )
 union all
 select 'support_reopened_count_column',exists(
  select 1 from pg_catalog.pg_attribute a
  where a.attrelid=pg_catalog.to_regclass('public.support_tickets')
   and a.attname='reopened_count' and a.attnum>0 and not a.attisdropped
 )
 union all
 select 'invoice_allocation_guard',exists(
  select 1 from pg_catalog.pg_proc p
  where p.oid=pg_catalog.to_regprocedure('public.crm_customer_payment_reconciliation(uuid)')
  and pg_catalog.pg_get_functiondef(p.oid) like '%refund_allocation_needs_review%'
   and pg_catalog.pg_get_functiondef(p.oid) like '%charge_allocation_needs_review%'
 )
), checks as (
 select key,passed from table_checks
 union all select key,passed from function_checks
 union all select key,passed from column_checks
), summary as (
 select count(*)::integer total_checks,
  count(*) filter(where passed)::integer passed_checks,
  coalesce(pg_catalog.jsonb_agg(key order by key) filter(where not passed),
    '[]'::jsonb) missing
 from checks
)
select pg_catalog.jsonb_build_object(
 'schema_ready',s.total_checks=s.passed_checks,
 'checks_total',s.total_checks,
 'checks_passed',s.passed_checks,
 'unmet',s.missing,
 'scope','SCHEMA_AND_PERMISSIONS_ONLY',
 'real_customer_certified',false,
 'live_payment_certified',false,
 'cron_execution_certified',false
) from summary s
$$;
revoke all on function public.crm_customer360_schema_readiness()
 from public,anon,authenticated;
grant execute on function public.crm_customer360_schema_readiness()
 to service_role;

commit;
