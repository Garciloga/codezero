-- Garciloga Detroid: READ-ONLY DBA preflight for existing Supabase QA.
-- Never applies migrations or modifies user data. Run before any schema reconciliation.
with refs as (
 select
  to_regclass('codezero_private.detroid_attempts') as attempts,
  to_regclass('codezero_private.detroid_academic_submissions') as academic,
  to_regclass('codezero_private.detroid_attempts_owner_created') as attempts_list_index,
  to_regprocedure('public.detroid_attempt_store(uuid,text,text,bigint,jsonb)') as store_rpc,
  to_regprocedure('public.submit_detroid_case_evidence(uuid,text,bigint,uuid,text,text)') as academic_rpc
), existing_store as (
 select p.prosecdef,p.proconfig from pg_proc p join refs r on p.oid=r.store_rpc
), shapes as (
 select c.relname AS name, md5(jsonb_agg(jsonb_build_object(
  'name',a.attname,'type',format_type(a.atttypid,a.atttypmod),
  'not_null',a.attnotnull) order by a.attnum)::text) AS columns_md5
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 join pg_attribute a on a.attrelid=c.oid
 where n.nspname='codezero_private'
  and c.relname in ('detroid_attempts','detroid_academic_submissions')
  and a.attnum>0 and not a.attisdropped
 group by c.relname
), history as (
 select count(*)::integer as entries,coalesce(jsonb_agg(name order by version),'[]'::jsonb) as names
 from supabase_migrations.schema_migrations where name ilike '%detroid%'
)
select jsonb_pretty(jsonb_build_object(
 'postgres',current_setting('server_version'),
 'attempts_exist',r.attempts is not null,
 'academic_exists',r.academic is not null,
 'list_index_exists',r.attempts_list_index is not null,
 'attempt_rpc_exists',r.store_rpc is not null,
 'academic_rpc_exists',r.academic_rpc is not null,
 'attempt_security_invoker',(select not prosecdef from existing_store),
 'attempt_restricted_search_path',(select proconfig && array['search_path=','search_path=""']::text[] from existing_store),
 'anon_rpc_execute',has_function_privilege('anon',r.store_rpc,'EXECUTE'),
 'authenticated_rpc_execute',has_function_privilege('authenticated',r.store_rpc,'EXECUTE'),
 'service_rpc_execute',has_function_privilege('service_role',r.store_rpc,'EXECUTE'),
 'anon_table_select',has_table_privilege('anon',r.attempts,'SELECT'),
 'authenticated_table_select',has_table_privilege('authenticated',r.attempts,'SELECT'),
 'attempt_rls_enabled',(select relrowsecurity from pg_class where oid=r.attempts),
 'detroid_history_names',(select names from history),
 'detroid_history_entries',(select entries from history),
 'qa_upgrade_function_matches',
  (select md5(prosrc)='4f2611ad6bd3459f304ed001f7e0c3e3'
   from pg_proc where oid=r.store_rpc),
 'qa_upgrade_attempt_columns_match',
  (select columns_md5='33ada2e574a26cc2127a807fc54928e7'
   from shapes where name='detroid_attempts'),
 'qa_upgrade_academic_columns_match',
  (select columns_md5='6af45dc8a9b028dee5b7a8a630fc4327'
   from shapes where name='detroid_academic_submissions'),
 'qa_upgrade_academic_attempt_unique',
  exists(select 1 from pg_constraint where conrelid=r.academic
   and contype='u' and pg_get_constraintdef(oid)='UNIQUE (attempt_id)'),
 'qa_upgrade_academic_rls',
  (select relrowsecurity from pg_class where oid=r.academic),
 'qa_upgrade_already_registered',
  exists(select 1 from supabase_migrations.schema_migrations
   where version='20261028070000'),
 'fresh_migrations_must_stop_for_reconciliation',
   r.attempts is not null or r.academic is not null or r.store_rpc is not null or r.academic_rpc is not null
)) as dba_report from refs r;
