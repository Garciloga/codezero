-- GARCILOGA P0 | QA READ-ONLY SCHEMA PREFLIGHT
-- Run only against the isolated QA database. No application data is read.
-- No DDL/DML, migrations, grants, or Stripe operations.
with expected_tables(name) as (
  values ('profiles'),('organizations'),('organization_memberships'),
         ('support_tickets'),('learning_practice_submissions'),
         ('learning_evidence_history'),('learning_activity_catalog'),
         ('p0_discount_grants'),('p0_discount_grant_events')
), expected_functions(name) as (
  values ('mutate_support_ticket'),('set_training_position'),
         ('submit_position_practice'),('p0_discount_grant_create'),
         ('p0_discount_grant_revoke')
), expected_columns(tbl,col) as (
  values ('profiles','role'),('profiles','status'),('profiles','plan_name'),
         ('organizations','id'),('organizations','active'),
         ('organization_memberships','organization_id'),
         ('organization_memberships','learning_position_key'),
         ('organization_memberships','active'),
         ('support_tickets','user_id'),('support_tickets','created_at'),
         ('support_tickets','plan_at_creation')
)
select jsonb_build_object(
 'protocol','garciloga-p0-schema-preflight-v1',
 'tables',(select jsonb_agg(jsonb_build_object(
    'name',t.name,'exists',to_regclass('public.'||t.name) is not null) order by t.name)
   from expected_tables t),
 'functions',(select jsonb_agg(jsonb_build_object(
    'name',f.name,'exists',exists(
      select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname=f.name
    )) order by f.name) from expected_functions f),
 'columns',(select jsonb_agg(jsonb_build_object(
    'table',c.tbl,'column',c.col,'exists',exists(
       select 1 from information_schema.columns cols
       where cols.table_schema='public' and cols.table_name=c.tbl and cols.column_name=c.col
    )) order by c.tbl,c.col) from expected_columns c),
 'ticket_snapshot_trigger',exists(
    select 1 from pg_trigger tr join pg_class cl on tr.tgrelid=cl.oid
    join pg_namespace n on cl.relnamespace=n.oid
    where n.nspname='public' and cl.relname='support_tickets'
      and tr.tgname='p0_ticket_plan_at_creation' and not tr.tgisinternal
 ),
 'discount_tables_rls',(select jsonb_agg(jsonb_build_object(
    'name',c.relname,'rls_enabled',c.relrowsecurity) order by c.relname)
   from pg_class c join pg_namespace n on c.relnamespace=n.oid
   where n.nspname='public' and c.relname in ('p0_discount_grants','p0_discount_grant_events'))
) as preflight;
