-- Detroid: post-upgrade QA certification query. SELECT ONLY; never changes data.
-- History version is the real Supabase apply_migration result; do not re-run the upgrade.
WITH history AS (
 SELECT
  count(*)::int AS detroid_versions,
  count(*) FILTER (WHERE (version,name,md5(array_to_string(statements,chr(10)))) IN (
   ('20261026204828','detroid_personal_evidence_qa_20261026','f67db521e75bb75e93f0968e7f2c8496'),
   ('20261026212756','detroid_feedback_reader_qa_20261026','792a517a9588919023bb491a3c44ab8b'),
   ('20261026215000','detroid_attempt_index_qa_20261026','b1bdfb3a83add6e8756430b45e8d90b8')
  ))::int AS prior_versions_match,
  count(*) FILTER (WHERE version='20261028063750'
   AND name='detroid_existing_qa_request_id_guard_20261028'
   AND md5(array_to_string(statements,chr(10)))='52c01299c7c54c1c77adf4585b28a7a4')::int AS upgrade_record_matches
 FROM supabase_migrations.schema_migrations WHERE name ILIKE '%detroid%'
), fn AS (
 SELECT oid::text AS function_oid,md5(prosrc) AS body_md5,
 not prosecdef AND proconfig && ARRAY['search_path=','search_path=""']::text[] AS restricted_invoker
 FROM pg_proc WHERE oid=to_regprocedure('public.detroid_attempt_store(uuid,text,text,bigint,jsonb)')
), controls AS (
 SELECT
 (SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('codezero_private.detroid_attempts')) AS attempt_rls,
 (SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('codezero_private.detroid_academic_submissions')) AS evidence_rls,
 NOT has_function_privilege('anon','public.detroid_attempt_store(uuid,text,text,bigint,jsonb)','EXECUTE') AS anon_rpc_denied,
 NOT has_function_privilege('authenticated','public.detroid_attempt_store(uuid,text,text,bigint,jsonb)','EXECUTE') AS authenticated_rpc_denied,
 has_function_privilege('service_role','public.detroid_attempt_store(uuid,text,text,bigint,jsonb)','EXECUTE') AS service_rpc_granted,
 NOT has_table_privilege('anon','codezero_private.detroid_attempts','SELECT') AS anon_table_denied,
 NOT has_table_privilege('authenticated','codezero_private.detroid_attempts','SELECT') AS authenticated_table_denied
)
SELECT h.detroid_versions,h.prior_versions_match,h.upgrade_record_matches,
 f.function_oid,f.body_md5,f.restricted_invoker,c.*,
 (SELECT count(*) FROM codezero_private.detroid_attempts) AS total_attempts,
 (SELECT count(*) FROM codezero_private.detroid_academic_submissions) AS total_evidence,
 (SELECT count(*) FROM codezero_private.detroid_attempts WHERE id='detroid_qa_post_upgrade_20261028') AS smoke_residual,
 (h.detroid_versions=4 AND h.prior_versions_match=3 AND h.upgrade_record_matches=1
  AND f.body_md5='d84a4900c9e0caa68b070a4221a46db1' AND f.function_oid='26439'
  AND f.restricted_invoker AND c.attempt_rls AND c.evidence_rls
  AND c.anon_rpc_denied AND c.authenticated_rpc_denied AND c.service_rpc_granted
  AND c.anon_table_denied AND c.authenticated_table_denied
  AND (SELECT count(*) FROM codezero_private.detroid_attempts WHERE id='detroid_qa_post_upgrade_20261028')=0
 ) AS qa_incremental_upgrade_verified
FROM history h CROSS JOIN fn f CROSS JOIN controls c;
