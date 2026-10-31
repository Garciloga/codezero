-- Nara support: metadata-only, READ-ONLY contract for QA or production.
-- Verified on 2026-10-30. Does not read ticket contents, user IDs or secrets.
-- A PASS here is *not* an authenticated two-user E2E PASS.
WITH targets(name,anon_read_required) AS (
 VALUES ('support_tickets',false),('support_ticket_messages',false),('support_faqs',true)
), inspected AS (
 SELECT t.name,c.oid,c.relrowsecurity AS rls,
 COALESCE(has_table_privilege('anon',c.oid,'SELECT'),false) AS anon_read,
 COALESCE(has_table_privilege('authenticated',c.oid,'SELECT'),false) AS auth_read,
 COALESCE(has_table_privilege('authenticated',c.oid,'INSERT'),false) AS auth_insert,
 COALESCE(has_table_privilege('authenticated',c.oid,'UPDATE'),false) AS auth_update,
 EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND p.polcmd='r'
   AND pg_get_expr(p.polqual,p.polrelid) ILIKE '%auth.uid()%'
   AND ((t.name='support_tickets' AND pg_get_expr(p.polqual,p.polrelid) ILIKE '%user_id%')
     OR (t.name='support_ticket_messages' AND pg_get_expr(p.polqual,p.polrelid) ILIKE '%support_tickets%'))
 ) AS has_owner_select,
 EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND p.polcmd='r'
   AND pg_get_expr(p.polqual,p.polrelid) ILIKE '%published%') AS has_published_select,
 t.anon_read_required
 FROM targets t LEFT JOIN pg_class c ON c.relname=t.name AND c.relnamespace='public'::regnamespace
), fn AS (
 SELECT n.name,p.oid,p.prosecdef
 FROM (VALUES ('mutate_support_ticket'),('stage_private_ticket_evidence')) n(name)
 LEFT JOIN pg_proc p ON p.proname=n.name AND p.pronamespace='public'::regnamespace
)
SELECT 'table:'||name AS check_name,
  (coalesce(rls,false) AND anon_read=anon_read_required AND auth_read
   AND NOT auth_insert AND NOT auth_update
   AND (CASE WHEN name='support_faqs' THEN has_published_select ELSE has_owner_select END)) AS passed
FROM inspected
UNION ALL
SELECT 'rpc:'||name AS check_name,
 (oid IS NOT NULL AND coalesce(NOT prosecdef,false)
   AND coalesce(NOT has_function_privilege('anon',oid,'EXECUTE'),false)
   AND coalesce(NOT has_function_privilege('authenticated',oid,'EXECUTE'),false)
   AND coalesce(has_function_privilege('service_role',oid,'EXECUTE'),false)) AS passed
FROM fn
ORDER BY check_name;
