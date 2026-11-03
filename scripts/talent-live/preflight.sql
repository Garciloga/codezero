-- Read-only approval preflight. Run on the intended project before adopting any Talent SQL.
select current_database() database_name,current_setting('server_version') postgres_version,
 to_regclass('public.talent_clients') talent_clients,
 to_regclass('public.talent_live_accounts') live_accounts,
 to_regclass('public.crm_accounts') crm_accounts,
 to_regclass('public.learning_job_profiles') learning_job_profiles;
select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relname in('crm_accounts','crm_contacts','crm_activities');
select table_name,column_name,udt_name from information_schema.columns where table_schema='public'
 and table_name in('profiles','organizations','organization_memberships','crm_accounts','crm_contacts','learning_job_profiles')
 order by table_name,ordinal_position;
-- Full adoption must abort if Talent or its storage bucket already exists; never overlay an unknown schema.
-- No DDL is executed by this preflight, and it is not a substitute for an approved production recovery plan.
