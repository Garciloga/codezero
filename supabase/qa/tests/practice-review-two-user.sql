-- Run only against Supabase QA project lfbviwinvgcydgcpfezp.
-- All QA writes are rolled back.
BEGIN;
DO $audit$
DECLARE
 a uuid;b uuid;req uuid:=gen_random_uuid();ra uuid;rb uuid;rec public.practice_review_events;
 cnt integer;deny boolean;
BEGIN
 SELECT id INTO a FROM public.profiles WHERE status='active' AND deleted_at IS NULL ORDER BY id LIMIT 1;
 SELECT id INTO b FROM public.profiles WHERE status='active' AND deleted_at IS NULL AND id<>a ORDER BY id LIMIT 1;
 IF a IS NULL OR b IS NULL THEN RAISE EXCEPTION 'QA_PERSONAS_NOT_FOUND'; END IF;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claim.role','authenticated',true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 rec:=public.record_practice_review('handoff','passed',req);ra:=rec.id;
 IF rec.user_id IS DISTINCT FROM a THEN RAISE EXCEPTION 'USER_A_NOT_OWNER'; END IF;
 rec:=public.record_practice_review('handoff','passed',req);
 IF rec.id IS DISTINCT FROM ra THEN RAISE EXCEPTION 'USER_A_NOT_IDEMPOTENT'; END IF;
 deny:=false;
 BEGIN PERFORM public.record_practice_review('handoff','reviewed',req);
 EXCEPTION WHEN unique_violation THEN deny:=true; END;
 IF NOT deny THEN RAISE EXCEPTION 'REPLAY_PAYLOAD_TAMPER_ALLOWED'; END IF;
 deny:=false;
 BEGIN DELETE FROM public.practice_review_events WHERE id=ra;
 EXCEPTION WHEN insufficient_privilege THEN deny:=true; END;
 IF NOT deny THEN RAISE EXCEPTION 'CLIENT_DIRECT_DELETE_ALLOWED'; END IF;
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 SELECT count(*) INTO cnt FROM public.practice_review_events WHERE id=ra;
 IF cnt<>0 THEN RAISE EXCEPTION 'USER_B_CAN_READ_USER_A'; END IF;
 rec:=public.record_practice_review('handoff','passed',req);rb:=rec.id;
 IF rb=ra OR rec.user_id IS DISTINCT FROM b THEN RAISE EXCEPTION 'CROSS_USER_IDEMPOTENCY_BROKEN'; END IF;
 EXECUTE 'RESET ROLE';
END $audit$;
SELECT 'PASS_QA_PRACTICE_REVIEW_TWO_USERS_RLS_IDEMPOTENCY_ROLLBACK' AS result;
ROLLBACK;
