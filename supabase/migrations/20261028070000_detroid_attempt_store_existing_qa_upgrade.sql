-- Detroid: narrow existing-QA upgrade. REVIEW ONLY; do not auto-apply.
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
 select count(distinct name) into v_count
 from supabase_migrations.schema_migrations
 where name in ('detroid_personal_evidence_qa_20261026',
                'detroid_feedback_reader_qa_20261026',
                'detroid_attempt_index_qa_20261026');
 if v_count <> 3 then
  raise exception 'DETROID_QA_UPGRADE_HISTORY_DRIFT' using errcode='55000';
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
