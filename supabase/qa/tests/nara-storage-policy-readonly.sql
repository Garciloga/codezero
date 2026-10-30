-- Nara private attachment storage: read-only policy inventory. Safe on QA and PROD.
-- This is a baseline whitelist; update it when intentionally adding Storage READ policies.
WITH bucket AS (
 SELECT public=false AS is_private FROM storage.buckets WHERE id='support-ticket-evidence'
), policies AS (
 SELECT policyname,permissive,cmd,qual FROM pg_policies
 WHERE schemaname='storage' AND tablename='objects'
), suspicious AS (
 SELECT * FROM policies
 WHERE permissive='PERMISSIVE' AND cmd IN ('SELECT','ALL')
 AND NOT (
  policyname='company_brand_read' AND qual LIKE '%bucket_id = ''company-brand''%'
  OR policyname='profile_photos_read' AND qual LIKE '%bucket_id = ''profile-photos''%'
 )
)
SELECT
 (SELECT COALESCE(bool_and(is_private),false) FROM bucket) AS evidence_bucket_private,
 (SELECT relrowsecurity FROM pg_class WHERE oid='storage.objects'::regclass) AS objects_rls,
 (SELECT count(*) FROM suspicious) AS unapproved_permissive_policies,
 (SELECT count(*) FROM policies WHERE policyname='company_brand_departure_cutoff' AND permissive='RESTRICTIVE') AS company_restriction_present,
 (SELECT count(*) FROM policies WHERE policyname='profile_photos_active_account' AND permissive='RESTRICTIVE') AS profile_restriction_present;
