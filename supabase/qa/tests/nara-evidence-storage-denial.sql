-- Nara QA ONLY. Inserts metadata only (not Storage file bytes) and rolls it back.
-- A foreign authenticated user must NOT see the synthetic evidence object row.
BEGIN;
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
 AND tablename='support_tickets' AND policyname='qa_support_tickets_own')
 THEN RAISE EXCEPTION 'NARA_QA_ONLY'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='support-ticket-evidence' AND public=false)
 THEN RAISE EXCEPTION 'NARA_QA: expected private evidence bucket'; END IF;
END $guard$;
SELECT set_config('nara.qa.owner_b',id::text,true)
FROM (SELECT id FROM public.profiles WHERE status='active' ORDER BY id OFFSET 1 LIMIT 1) b;
SELECT set_config('request.jwt.claim.sub',id::text,true)
FROM (SELECT id FROM public.profiles WHERE status='active' ORDER BY id LIMIT 1) a;
DO $distinct$
BEGIN
 IF current_setting('nara.qa.owner_b',true) IS NULL
 OR current_setting('request.jwt.claim.sub',true) IS NULL
 OR current_setting('nara.qa.owner_b')=current_setting('request.jwt.claim.sub')
 THEN RAISE EXCEPTION 'NARA_QA: need two distinct active users'; END IF;
END $distinct$;
INSERT INTO storage.objects(bucket_id,name,owner,owner_id)
VALUES('support-ticket-evidence',
 current_setting('nara.qa.owner_b')||'/nara-qa-storage-read-probe.webp',
 current_setting('nara.qa.owner_b')::uuid,current_setting('nara.qa.owner_b'));
SET LOCAL ROLE authenticated;
DO $access$
BEGIN
 IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='support-ticket-evidence'
 AND name LIKE '%/nara-qa-storage-read-probe.webp')
 THEN RAISE EXCEPTION 'NARA_QA: foreign authenticated user can read private evidence metadata'; END IF;
END $access$;
RESET ROLE;
ROLLBACK;
SELECT 'PASS' AS denied_cross_user_storage_read,
 (SELECT count(*) FROM storage.objects WHERE bucket_id='support-ticket-evidence'
 AND name LIKE '%nara-qa-storage-read-probe.webp') AS residual_probe_objects;
