-- Manual rollback draft for existing-QA Detroid attempt RPC ONLY.
-- NEVER deploy automatically. This file intentionally lives outside migrations/.
-- Does not change tables, rows, grants, indexes or academic review functions.
-- Requires DBA approval and a reviewed rollback window.
do $detroid_qa_rollback$
declare
 v_oid oid;
 v_body text;
 v_ddl text;
 v_guard text := $guard_contents$    if jsonb_typeof(next_commands->-1->'requestId') is distinct from 'string'
      or (next_commands->-1->>'requestId' ~ '^[a-zA-Z0-9_-]{1,100}$') is not true
      then raise exception 'INVALID_REQUEST_ID'; end if;
$guard_contents$;
 v_legacy_md5 text;
begin
 perform set_config('lock_timeout','3s',true);
 v_oid := to_regprocedure('public.detroid_attempt_store(uuid,text,text,bigint,jsonb)');
 if v_oid is null or to_regclass('codezero_private.detroid_attempts') is null then
  raise exception 'DETROID_QA_ROLLBACK_SCHEMA_MISSING' using errcode='55000';
 end if;
 select prosrc,pg_get_functiondef(oid) into v_body,v_ddl
 from pg_proc where oid=v_oid and not prosecdef
   and proconfig && array['search_path=','search_path=""']::text[];
 if v_body is null or md5(v_body) <> 'd84a4900c9e0caa68b070a4221a46db1' then
  raise exception 'DETROID_QA_ROLLBACK_VERSION_DRIFT' using errcode='55000';
 end if;
 if length(v_body)-length(replace(v_body,v_guard,'')) <> length(v_guard) then
  raise exception 'DETROID_QA_ROLLBACK_GUARD_DRIFT' using errcode='55000';
 end if;
 v_legacy_md5 := md5(replace(v_body,v_guard,''));
 if v_legacy_md5 <> '4f2611ad6bd3459f304ed001f7e0c3e3' then
  raise exception 'DETROID_QA_ROLLBACK_UNEXPECTED_DIFF' using errcode='55000';
 end if;
 execute replace(v_ddl,v_guard,'');
 if (select md5(prosrc) from pg_proc where oid=v_oid)
      is distinct from '4f2611ad6bd3459f304ed001f7e0c3e3' then
  raise exception 'DETROID_QA_ROLLBACK_VERIFY_FAILED' using errcode='55000';
 end if;
end
$detroid_qa_rollback$;
