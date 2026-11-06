-- READ-ONLY diagnostic, suitable for QA and production schema comparison.
-- It does not query customer records, issue grants, or change database state.
WITH required(object_kind,object_name) AS (
  VALUES
   ('table','organizations'),
   ('table','organization_memberships'),
   ('table','profiles'),
   ('table','platform_internal_organizations'),
   ('table','enterprise_modular_quotes'),
   ('table','enterprise_modular_quote_revisions'),
   ('function','enterprise_quote_commit')
)
SELECT
  current_database() AS database_name,
  r.object_kind,
  r.object_name,
  CASE WHEN r.object_kind='table'
     THEN to_regclass('public.'||r.object_name) IS NOT NULL
     ELSE EXISTS(
       SELECT 1 FROM pg_catalog.pg_proc p
        JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
        WHERE n.nspname='public' AND p.proname=r.object_name)
  END AS present,
  CASE WHEN r.object_kind='table'
     THEN (SELECT c.relrowsecurity FROM pg_catalog.pg_class c
           WHERE c.oid=to_regclass('public.'||r.object_name))
     ELSE NULL::boolean
  END AS rls_enabled
FROM required r ORDER BY r.object_kind,r.object_name;

-- Optional second check, once the quote tables exist.
-- For both quote tables: direct anon/authenticated data access should be
-- absent regardless of any RLS policy. Does not assert service-role identity.
SELECT
 n.nspname AS schema_name,
 c.relname AS table_name,
 c.relrowsecurity AS rls_enabled,
 has_table_privilege('anon',c.oid,'SELECT') AS anon_can_select,
 has_table_privilege('authenticated',c.oid,'SELECT') AS user_can_select,
 has_table_privilege('anon',c.oid,'INSERT') AS anon_can_insert,
 has_table_privilege('authenticated',c.oid,'INSERT') AS user_can_insert
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public'
  AND c.relkind IN ('r','p')
  AND c.relname IN ('enterprise_modular_quotes','enterprise_modular_quote_revisions')
ORDER BY c.relname;
