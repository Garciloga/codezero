-- Detroid QA history reconciliation. READ ONLY; safe on the already running QA database.
-- No INSERT/UPDATE/DELETE, no migration repair and no automatic db push.
WITH expected(version,name,sql_md5) AS (
 VALUES
 ('20261026204828','detroid_personal_evidence_qa_20261026','f67db521e75bb75e93f0968e7f2c8496'),
 ('20261026212756','detroid_feedback_reader_qa_20261026','792a517a9588919023bb491a3c44ab8b'),
 ('20261026215000','detroid_attempt_index_qa_20261026','b1bdfb3a83add6e8756430b45e8d90b8')
), actual AS (
 SELECT version,name,md5(array_to_string(statements,chr(10))) AS sql_md5
 FROM supabase_migrations.schema_migrations
 WHERE name ILIKE '%detroid%'
), verdict AS (
 SELECT
 (SELECT count(*) FROM actual)=3 AS exact_count,
 (SELECT count(*) FROM actual a JOIN expected e
   ON a.version=e.version AND a.name=e.name AND a.sql_md5=e.sql_md5)=3 AS hashes_match,
 (SELECT md5(prosrc) FROM pg_proc
  WHERE oid=to_regprocedure('public.detroid_attempt_store(uuid,text,text,bigint,jsonb)'))
  = '4f2611ad6bd3459f304ed001f7e0c3e3' AS original_function_matches,
 to_regclass('codezero_private.detroid_attempts') IS NOT NULL AS attempts_present,
 to_regclass('codezero_private.detroid_academic_submissions') IS NOT NULL AS evidence_present,
 (SELECT count(*) FROM supabase_migrations.schema_migrations
  WHERE version='20261028070000')=0 AS upgrade_not_yet_registered
)
SELECT exact_count,hashes_match,original_function_matches,
       attempts_present,evidence_present,upgrade_not_yet_registered,
       exact_count AND hashes_match AND original_function_matches AND
       attempts_present AND evidence_present AND upgrade_not_yet_registered AS qa_reconciled_for_incremental_draft,
       CASE
        WHEN exact_count AND hashes_match AND original_function_matches AND
             attempts_present AND evidence_present AND upgrade_not_yet_registered
          THEN 'QA_EXISTING_INCREMENTAL_DRAFT_ONLY'
        ELSE 'BLOCK_ALL_DB_WRITES_AND_INVESTIGATE'
       END AS permitted_route
FROM verdict;
