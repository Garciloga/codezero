-- QA ONLY. Verified 2026-10-30 on garciloga-qa.
-- Demonstrates distinct organization membership + owner-scoped ticket/message RLS.
-- All test records are fictional and always rolled back.
BEGIN;
DO $qa_guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='support_tickets'
   AND policyname='qa_support_tickets_own') THEN RAISE EXCEPTION 'NARA_QA_ONLY'; END IF;
END $qa_guard$;
WITH eligible AS (
SELECT a.user_id AS user_a,a.organization_id AS org_a,b.user_id AS user_b,b.organization_id AS org_b
FROM public.organization_memberships a
JOIN public.organization_memberships b ON a.organization_id<>b.organization_id AND a.user_id<>b.user_id
JOIN public.organizations oa ON oa.id=a.organization_id AND oa.active
JOIN public.organizations ob ON ob.id=b.organization_id AND ob.active
JOIN public.profiles pa ON pa.id=a.user_id AND pa.status='active'
JOIN public.profiles pb ON pb.id=b.user_id AND pb.status='active'
WHERE a.active AND b.active
AND NOT EXISTS (SELECT 1 FROM public.organization_memberships x
 WHERE x.active AND x.user_id=a.user_id AND x.organization_id=b.organization_id)
AND NOT EXISTS (SELECT 1 FROM public.organization_memberships x
 WHERE x.active AND x.user_id=b.user_id AND x.organization_id=a.organization_id)
ORDER BY a.organization_id,b.organization_id,a.user_id,b.user_id LIMIT 1
)
SELECT set_config('nara.qa.user_a',user_a::text,true),set_config('nara.qa.user_b',user_b::text,true),
 set_config('nara.qa.org_a',org_a::text,true),set_config('nara.qa.org_b',org_b::text,true)
FROM eligible;
DO $pair$
BEGIN
 IF current_setting('nara.qa.user_a',true) IS NULL OR current_setting('nara.qa.user_b',true) IS NULL
 OR current_setting('nara.qa.org_a',true)=current_setting('nara.qa.org_b',true)
 THEN RAISE EXCEPTION 'NARA_QA: no isolated organizations with active users'; END IF;
END $pair$;
INSERT INTO public.support_tickets(user_id,subject,description,category)
 VALUES (current_setting('nara.qa.user_a')::uuid,'Nara QA company alpha','Fictional support ticket from organization alpha','tecnico'),
 (current_setting('nara.qa.user_b')::uuid,'Nara QA company beta','Fictional support ticket from organization beta','tecnico');
INSERT INTO public.support_ticket_messages(ticket_id,sender_user_id,sender_role,body)
 SELECT id,user_id,'user','Synthetic company-isolated message'
 FROM public.support_tickets WHERE subject IN ('Nara QA company alpha','Nara QA company beta');
SELECT set_config('request.jwt.claim.sub',current_setting('nara.qa.user_a'),true);
SET LOCAL ROLE authenticated;
DO $a$
BEGIN
 IF (SELECT count(*) FROM public.support_tickets WHERE subject LIKE 'Nara QA company %')<>1
 OR NOT EXISTS(SELECT 1 FROM public.support_tickets WHERE subject='Nara QA company alpha')
 OR EXISTS(SELECT 1 FROM public.support_tickets WHERE subject='Nara QA company beta')
 THEN RAISE EXCEPTION 'NARA_QA: org A ticket cross-access'; END IF;
 IF (SELECT count(*) FROM public.support_ticket_messages
     WHERE body='Synthetic company-isolated message')<>1
 THEN RAISE EXCEPTION 'NARA_QA: org A message cross-access'; END IF;
END $a$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub',current_setting('nara.qa.user_b'),true);
SET LOCAL ROLE authenticated;
DO $b$
BEGIN
 IF (SELECT count(*) FROM public.support_tickets WHERE subject LIKE 'Nara QA company %')<>1
 OR NOT EXISTS(SELECT 1 FROM public.support_tickets WHERE subject='Nara QA company beta')
 OR EXISTS(SELECT 1 FROM public.support_tickets WHERE subject='Nara QA company alpha')
 THEN RAISE EXCEPTION 'NARA_QA: org B ticket cross-access'; END IF;
 IF (SELECT count(*) FROM public.support_ticket_messages
     WHERE body='Synthetic company-isolated message')<>1
 THEN RAISE EXCEPTION 'NARA_QA: org B message cross-access'; END IF;
END $b$;
RESET ROLE;
ROLLBACK;
SELECT 'PASS' AS cross_company_isolation,
 (SELECT count(*) FROM public.support_tickets WHERE subject LIKE 'Nara QA company %') AS residual_tickets,
 (SELECT count(*) FROM public.support_ticket_messages WHERE body='Synthetic company-isolated message') AS residual_messages;
