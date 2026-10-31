-- Nara QA ONLY: test actual service RPC, idempotency, ownership and user replies.
-- All writes are wrapped in BEGIN/ROLLBACK; do not execute in production.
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
DO $nara_rpc$
DECLARE
 actor_a uuid; actor_b uuid; ticket_a bigint; ticket_b bigint; repeated_id bigint;
 payload_a jsonb; payload_b jsonb; actual bigint;
BEGIN
 SELECT id INTO actor_a FROM public.profiles WHERE status='active' ORDER BY id LIMIT 1;
 SELECT id INTO actor_b FROM public.profiles WHERE status='active' ORDER BY id OFFSET 1 LIMIT 1;
 IF actor_a IS NULL OR actor_b IS NULL OR actor_a=actor_b THEN RAISE EXCEPTION 'NARA_QA: two distinct actors required'; END IF;
 payload_a:=jsonb_build_object('subject','Nara QA rollback ticket A',
  'description','Synthetic support case A; full ticket lifecycle, transaction rollback.',
  'category','tecnico','affected_module','web',
  'request_id','11111111-1111-4111-8111-111111111111',
  'request_fingerprint',repeat('a',64));
 payload_b:=jsonb_build_object('subject','Nara QA rollback ticket B',
  'description','Synthetic support case B; full ticket lifecycle, transaction rollback.',
  'category','tecnico','affected_module','android',
  'request_id','22222222-2222-4222-8222-222222222222',
  'request_fingerprint',repeat('b',64));
 ticket_a:=public.mutate_support_ticket(actor_a,'create',NULL,payload_a);
 ticket_b:=public.mutate_support_ticket(actor_b,'create',NULL,payload_b);
 IF ticket_a IS NULL OR ticket_b IS NULL OR ticket_a=ticket_b
 THEN RAISE EXCEPTION 'NARA_QA: creation invalid'; END IF;
 repeated_id:=public.mutate_support_ticket(actor_a,'create',NULL,payload_a);
 IF repeated_id IS DISTINCT FROM ticket_a THEN RAISE EXCEPTION 'NARA_QA: idempotent retry created duplicate'; END IF;
 IF (SELECT count(*) FROM public.support_tickets WHERE id IN (ticket_a,ticket_b))<>2
 THEN RAISE EXCEPTION 'NARA_QA: unexpected ticket count'; END IF;
 IF (SELECT count(*) FROM public.support_ticket_messages WHERE ticket_id IN (ticket_a,ticket_b))<>2
 THEN RAISE EXCEPTION 'NARA_QA: initial messages not created'; END IF;
 BEGIN
  PERFORM public.mutate_support_ticket(actor_b,'reply',ticket_a,
    jsonb_build_object('body','Fictional foreign-account reply'));
  RAISE EXCEPTION 'NARA_QA: foreign reply accepted';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'TICKET_NOT_FOUND' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.mutate_support_ticket(actor_a,'create',NULL,
   jsonb_set(jsonb_set(payload_a,'{description}',
    to_jsonb('A different synthetic request for the same key'::text)),
    '{request_fingerprint}',to_jsonb(repeat('c',64))));
  RAISE EXCEPTION 'NARA_QA: inconsistent request fingerprint accepted';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'REQUEST_CONFLICT' THEN RAISE; END IF;
 END;
 actual:=public.mutate_support_ticket(actor_a,'reply',ticket_a,
  jsonb_build_object('body','Fictional owner A follow-up'));
 IF actual IS DISTINCT FROM ticket_a THEN RAISE EXCEPTION 'NARA_QA: own reply A failed'; END IF;
 actual:=public.mutate_support_ticket(actor_b,'reply',ticket_b,
  jsonb_build_object('body','Fictional owner B follow-up'));
 IF actual IS DISTINCT FROM ticket_b THEN RAISE EXCEPTION 'NARA_QA: own reply B failed'; END IF;
 IF (SELECT count(*) FROM public.support_ticket_messages WHERE ticket_id IN (ticket_a,ticket_b))<>4
 THEN RAISE EXCEPTION 'NARA_QA: reply count unexpected'; END IF;
END $nara_rpc$;
ROLLBACK;
SELECT 'nara-qa-rpc-rollback' AS test_name,
 (SELECT count(*) FROM public.support_tickets WHERE subject LIKE 'Nara QA rollback ticket %') AS residual_tickets,
 (SELECT count(*) FROM public.support_ticket_messages m JOIN public.support_tickets t ON t.id=m.ticket_id
   WHERE t.subject LIKE 'Nara QA rollback ticket %') AS residual_messages;
