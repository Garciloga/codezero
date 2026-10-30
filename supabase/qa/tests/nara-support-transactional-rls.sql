-- Nara QA ONLY: exercise real Postgres RLS with two authenticated roles.
-- ALL test data is created inside a transaction and rolled back.
BEGIN;
-- Fail closed unless this is the isolated QA schema, never run against production.
DO $qa_guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
   AND tablename='support_tickets' AND policyname='qa_support_tickets_own') THEN
    RAISE EXCEPTION 'NARA_QA_ONLY: expected QA-only owner policy not present';
 END IF;
 IF (SELECT count(*) FROM public.profiles WHERE status='active')<2 THEN
    RAISE EXCEPTION 'NARA_QA_ONLY: two active test identities required';
 END IF;
END $qa_guard$;
SELECT set_config('nara.qa.owner_a',id::text,true)
 FROM (SELECT id FROM public.profiles WHERE status='active' ORDER BY id LIMIT 1) q;
SELECT set_config('nara.qa.owner_b',id::text,true)
 FROM (SELECT id FROM public.profiles WHERE status='active' ORDER BY id OFFSET 1 LIMIT 1) q;
INSERT INTO public.support_tickets(user_id,subject,description,category)
VALUES
 (current_setting('nara.qa.owner_a')::uuid,'Nara QA rollback account A','Fictional temporary support issue for owner A','tecnico'),
 (current_setting('nara.qa.owner_b')::uuid,'Nara QA rollback account B','Fictional temporary support issue for owner B','tecnico');
INSERT INTO public.support_ticket_messages(ticket_id,sender_user_id,sender_role,body)
SELECT id,user_id,'user','Fictional support reply for transactional RLS test'
 FROM public.support_tickets WHERE subject IN ('Nara QA rollback account A','Nara QA rollback account B');
INSERT INTO public.support_faqs(slug,question,answer,category,status)
VALUES ('nara-qa-draft-rollback','QA synthetic draft question?','Not public','QA','draft'),
 ('nara-qa-public-rollback','QA published help question?','Synthetic public answer','QA','published');
SELECT set_config('request.jwt.claim.sub',current_setting('nara.qa.owner_a'),true);
SET LOCAL ROLE authenticated;
DO $owner_a$
BEGIN
 IF (SELECT count(*) FROM public.support_tickets WHERE subject LIKE 'Nara QA rollback account %')<>1
 THEN RAISE EXCEPTION 'NARA_QA: owner A ticket isolation failed'; END IF;
 IF (SELECT count(*) FROM public.support_ticket_messages m JOIN public.support_tickets t ON t.id=m.ticket_id
     WHERE t.subject LIKE 'Nara QA rollback account %')<>1
 THEN RAISE EXCEPTION 'NARA_QA: owner A message isolation failed'; END IF;
 IF EXISTS(SELECT 1 FROM public.support_tickets WHERE subject='Nara QA rollback account B')
 THEN RAISE EXCEPTION 'NARA_QA: owner A sees B'; END IF;
 IF EXISTS(SELECT 1 FROM public.support_faqs WHERE slug='nara-qa-draft-rollback')
 THEN RAISE EXCEPTION 'NARA_QA: draft FAQ leaked'; END IF;
 BEGIN
   INSERT INTO public.support_tickets(user_id,subject,description,category)
    VALUES (current_setting('request.jwt.claim.sub')::uuid,'Nara direct bypass','Should not be writable directly','tecnico');
   RAISE EXCEPTION 'NARA_QA: direct ticket INSERT was allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $owner_a$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub',current_setting('nara.qa.owner_b'),true);
SET LOCAL ROLE authenticated;
DO $owner_b$
BEGIN
 IF (SELECT count(*) FROM public.support_tickets WHERE subject LIKE 'Nara QA rollback account %')<>1
 THEN RAISE EXCEPTION 'NARA_QA: owner B ticket isolation failed'; END IF;
 IF (SELECT count(*) FROM public.support_ticket_messages m JOIN public.support_tickets t ON t.id=m.ticket_id
     WHERE t.subject LIKE 'Nara QA rollback account %')<>1
 THEN RAISE EXCEPTION 'NARA_QA: owner B message isolation failed'; END IF;
 IF EXISTS(SELECT 1 FROM public.support_tickets WHERE subject='Nara QA rollback account A')
 THEN RAISE EXCEPTION 'NARA_QA: owner B sees A'; END IF;
 IF EXISTS(SELECT 1 FROM public.support_faqs WHERE slug='nara-qa-draft-rollback')
 THEN RAISE EXCEPTION 'NARA_QA: draft FAQ leaked to owner B'; END IF;
 BEGIN
   INSERT INTO public.support_ticket_messages(ticket_id,sender_user_id,sender_role,body)
    SELECT id,current_setting('request.jwt.claim.sub')::uuid,'user','Direct unauthorized QA reply'
    FROM public.support_tickets LIMIT 1;
   RAISE EXCEPTION 'NARA_QA: direct message INSERT was allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $owner_b$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $anon$
BEGIN
 IF EXISTS(SELECT 1 FROM public.support_faqs WHERE slug='nara-qa-draft-rollback')
 THEN RAISE EXCEPTION 'NARA_QA: anon sees draft FAQ'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.support_faqs WHERE slug='nara-qa-public-rollback')
 THEN RAISE EXCEPTION 'NARA_QA: anon cannot see published FAQ'; END IF;
 BEGIN
  PERFORM id FROM public.support_tickets LIMIT 1;
  RAISE EXCEPTION 'NARA_QA: anon ticket SELECT allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $anon$;
RESET ROLE;
ROLLBACK;
SELECT 'nara-qa-rls-rollback' AS test_name,
 (SELECT count(*) FROM public.support_tickets WHERE subject LIKE 'Nara QA rollback account %') AS residual_tickets,
 (SELECT count(*) FROM public.support_faqs WHERE slug IN ('nara-qa-draft-rollback','nara-qa-public-rollback')) AS residual_faqs;
