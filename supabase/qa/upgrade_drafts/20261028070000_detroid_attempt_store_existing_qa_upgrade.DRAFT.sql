-- Detroid: narrow existing-QA upgrade. MANUAL DBA DRAFT; do not auto-apply.
-- Intentionally outside supabase/migrations/: this is the QA-existing-schema route.
-- This is NOT the initial installation: prior QA migrations already created the
-- Detroid tables/functions. Preserve all existing rows, indexes, grants and RPCs.
-- Do NOT run 'supabase db push': the preceding fresh-install Detroid migrations
-- intentionally block preexisting objects; reconcile baseline/history first.
--
-- Guarded against any drift from the audited QA function body. If the schema
-- differs, migration fails BEFORE CREATE OR REPLACE (and its transaction rolls back).
do $detroid_qa_upgrade$
declare
 v_oid oid;
 v_body text;
 v_ddl text;
 v_old text := $old_command$    if exists(select 1 from jsonb_array_elements(saved.commands) cmd where cmd->>'requestId'=next_commands->-1->>'requestId') then raise exception 'IDEMPOTENCY_CONFLICT'; end if;$old_command$;
 v_insert text := $new_guard$    if jsonb_typeof(next_commands->-1->'requestId') is distinct from 'string'
      or (next_commands->-1->>'requestId' ~ '^[a-zA-Z0-9_-]{1,100}$') is not true
      then raise exception 'INVALID_REQUEST_ID'; end if;
$new_guard$;
 v_new_body_md5 text;
 v_count integer;
 v_attempt_cols_md5 text;
 v_academic_cols_md5 text;
begin
 perform set_config('lock_timeout','3s',true);
 v_oid := to_regprocedure('public.detroid_attempt_store(uuid,text,text,bigint,jsonb)');
 if v_oid is null
    or to_regclass('codezero_private.detroid_attempts') is null
    or to_regclass('codezero_private.detroid_academic_submissions') is null then
  raise exception 'DETROID_QA_UPGRADE_SCHEMA_MISSING' using errcode='55000';
 end if;
 if to_regclass('supabase_migrations.schema_migrations') is null then
  raise exception 'DETROID_QA_UPGRADE_HISTORY_MISSING' using errcode='55000';
 end if;
 -- Require exactly the three historical QA Detroid migrations, not a
 -- superficial match on names. PostgreSQL stores their original SQL statements.
 select count(*) into v_count from supabase_migrations.schema_migrations
 where name ilike '%detroid%';
 if v_count <> 3 then
  raise exception 'DETROID_QA_UPGRADE_HISTORY_DRIFT' using errcode='55000';
 end if;
 select count(*) into v_count from supabase_migrations.schema_migrations
 where (version,name,md5(array_to_string(statements,chr(10)))) in (
  ('20261026204828','detroid_personal_evidence_qa_20261026','f67db521e75bb75e93f0968e7f2c8496'),
  ('20261026212756','detroid_feedback_reader_qa_20261026','792a517a9588919023bb491a3c44ab8b'),
  ('20261026215000','detroid_attempt_index_qa_20261026','b1bdfb3a83add6e8756430b45e8d90b8')
 );
 if v_count <> 3 then
  raise exception 'DETROID_QA_UPGRADE_HISTORY_FINGERPRINT_DRIFT' using errcode='55000';
 end if;
 -- Reject silent QA schema drift before replacing any function:
 -- compare the ordered typed column inventories audited on 27 Oct 2026.
 select md5(jsonb_agg(jsonb_build_object(
   'name',a.attname,'type',format_type(a.atttypid,a.atttypmod),
   'not_null',a.attnotnull) order by a.attnum)::text)
 into v_attempt_cols_md5
 from pg_attribute a
 where a.attrelid=to_regclass('codezero_private.detroid_attempts')
   and a.attnum>0 and not a.attisdropped;
 select md5(jsonb_agg(jsonb_build_object(
   'name',a.attname,'type',format_type(a.atttypid,a.atttypmod),
   'not_null',a.attnotnull) order by a.attnum)::text)
 into v_academic_cols_md5
 from pg_attribute a
 where a.attrelid=to_regclass('codezero_private.detroid_academic_submissions')
   and a.attnum>0 and not a.attisdropped;
 if v_attempt_cols_md5 is distinct from '33ada2e574a26cc2127a807fc54928e7'
    or v_academic_cols_md5 is distinct from '6af45dc8a9b028dee5b7a8a630fc4327' then
  raise exception 'DETROID_QA_UPGRADE_COLUMN_DRIFT' using errcode='55000';
 end if;
 if not exists (select 1 from pg_class
      where oid=to_regclass('codezero_private.detroid_attempts') and relrowsecurity)
    or not exists (select 1 from pg_class
      where oid=to_regclass('codezero_private.detroid_academic_submissions') and relrowsecurity)
    or not exists (select 1 from pg_constraint
      where conrelid=to_regclass('codezero_private.detroid_academic_submissions')
        and contype='u' and pg_get_constraintdef(oid)='UNIQUE (attempt_id)') then
  raise exception 'DETROID_QA_UPGRADE_SECURITY_DRIFT' using errcode='55000';
 end if;
 -- Do not upgrade a schema with expanded browser access or missing service access.
 if has_table_privilege('anon',to_regclass('codezero_private.detroid_attempts'),'SELECT')
    or has_table_privilege('authenticated',to_regclass('codezero_private.detroid_attempts'),'SELECT')
    or not has_table_privilege('service_role',to_regclass('codezero_private.detroid_attempts'),'SELECT')
    or has_function_privilege('anon',v_oid,'EXECUTE')
    or has_function_privilege('authenticated',v_oid,'EXECUTE')
    or not has_function_privilege('service_role',v_oid,'EXECUTE') then
  raise exception 'DETROID_QA_UPGRADE_PRIVILEGE_DRIFT' using errcode='55000';
 end if;
 select prosrc,pg_get_functiondef(oid) into v_body,v_ddl
 from pg_proc where oid=v_oid
   and not prosecdef
   and proconfig && array['search_path=','search_path=""']::text[];
 if v_body is null or md5(v_body) <> '4f2611ad6bd3459f304ed001f7e0c3e3' then
  raise exception 'DETROID_QA_UPGRADE_FUNCTION_DRIFT' using errcode='55000';
 end if;
 if length(v_body)-length(replace(v_body,v_old,'')) <> length(v_old)
    or position('INVALID_REQUEST_ID' in v_body)>0 then
  raise exception 'DETROID_QA_UPGRADE_PATCH_DRIFT' using errcode='55000';
 end if;
 v_new_body_md5 := md5(replace(v_body,v_old,v_insert||v_old));
 if v_new_body_md5 <> 'd84a4900c9e0caa68b070a4221a46db1' then
  raise exception 'DETROID_QA_UPGRADE_UNEXPECTED_DIFF' using errcode='55000';
 end if;
 -- CREATE OR REPLACE preserves the function OID, privileges and dependencies.
 -- No table DDL/DML: all persisted attempts and academic records remain as-is.
 execute replace(v_ddl,v_old,v_insert||v_old);
 select md5(prosrc) into v_new_body_md5 from pg_proc where oid=v_oid;
 if v_new_body_md5 is distinct from 'd84a4900c9e0caa68b070a4221a46db1' then
  raise exception 'DETROID_QA_UPGRADE_VERIFY_FAILED' using errcode='55000';
 end if;
end
$detroid_qa_upgrade$;
