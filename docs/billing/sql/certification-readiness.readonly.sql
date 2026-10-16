-- GARCILOGA BILLING F4 | READ ONLY PostgreSQL readiness probe
-- SELECT only. No temp table, DDL, DML, locks, migrations, secrets or PII.
-- Run independently in isolated QA and in codezero for *metadata comparison*.
-- A PASS is schema readiness only; it NEVER certifies billing E2E.
with checks(check_id,check_type,identifier) as (
 values
 ('core_organizations','table','public.organizations'),
 ('core_profiles','table','public.profiles'),
 ('core_memberships','table','public.organization_memberships'),
 ('core_contracts','table','public.organization_contracts'),
 ('core_seat_orders','table','public.company_seat_orders'),
 ('core_invites','table','public.organization_invitations'),
 ('existing_seat_usage','function','public.company_seat_usage(uuid)'),
 ('existing_seat_sync','function','public.sync_company_seat_subscription(uuid,text,text,text,integer,timestamptz,boolean,boolean)'),
 ('billing_intents','table','public.billing_seat_reduction_intents'),
 ('billing_receipts','table','public.billing_seat_reduction_receipts'),
 ('billing_enqueue','function','public.billing_enqueue_seat_reduction(uuid,uuid,uuid,text,integer,integer,timestamptz)'),
 ('billing_claim','function','public.billing_claim_seat_reduction(uuid,uuid)'),
 ('billing_finish','function','public.billing_finish_seat_reduction(uuid,uuid,text,boolean)'),
 ('billing_receipt','function','public.billing_record_seat_renewal(uuid,text,text,text,text)'),
 ('billing_future_capacity','function','public.billing_future_seat_capacity(uuid)'),
 ('billing_release','function','public.billing_release_reconciled_seat_reduction(uuid,text,text,text,timestamptz)'),
 ('intents_rls_enabled','rls','public.billing_seat_reduction_intents'),
 ('receipts_rls_enabled','rls','public.billing_seat_reduction_receipts'),
 ('enqueue_service_only','service_function','public.billing_enqueue_seat_reduction(uuid,uuid,uuid,text,integer,integer,timestamptz)'),
 ('future_capacity_service_only','service_function','public.billing_future_seat_capacity(uuid)'),
 ('release_service_only','service_function','public.billing_release_reconciled_seat_reduction(uuid,text,text,text,timestamptz)')
),
state as (
 select check_id,check_type,identifier,
 case check_type
  when 'table' then to_regclass(identifier) is not null
  when 'function' then to_regprocedure(identifier) is not null
  when 'rls' then coalesce((
    select c.relrowsecurity from pg_class c where c.oid=to_regclass(identifier)
  ),false)
  when 'service_function' then
    coalesce((
      to_regprocedure(identifier) is not null
      and has_function_privilege('service_role',to_regprocedure(identifier),'execute')
      and not has_function_privilege('anon',to_regprocedure(identifier),'execute')
      and not has_function_privilege('authenticated',to_regprocedure(identifier),'execute')
    ),false)
  else false
 end as passed
 from checks
)
select check_id,check_type,passed
from state
order by check_id;
