-- QA-only regression. Must run against project lfbviwinvgcydgcpfezp.
-- All 200 synthetic events are rolled back.
BEGIN;
DO $qa$
DECLARE
 actor uuid; existing_id uuid; request_id uuid:=gen_random_uuid();
 replay public.practice_review_events;
 limit_blocked boolean:=false; tamper_blocked boolean:=false;
 count_today int;
BEGIN
 SELECT id INTO actor FROM public.profiles
 WHERE status='active' AND deleted_at IS NULL ORDER BY id LIMIT 1;
 IF actor IS NULL THEN RAISE EXCEPTION 'NO_ACTIVE_QA_USER'; END IF;
 INSERT INTO public.practice_review_events(user_id,content_version,sample_id,outcome,request_id)
 VALUES(actor,'samples-v1','handoff','passed',request_id)
 RETURNING id INTO existing_id;
 INSERT INTO public.practice_review_events(user_id,content_version,sample_id,outcome,request_id)
 SELECT actor,'samples-v1','handoff','passed',gen_random_uuid()
 FROM generate_series(1,199);
 SELECT count(*) INTO count_today FROM public.practice_review_events
 WHERE user_id=actor AND occurred_at>now()-interval '1 day';
 IF count_today<>200 THEN RAISE EXCEPTION 'BAD_TEST_SETUP %',count_today; END IF;

 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claim.role','authenticated',true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 replay:=public.record_practice_review('handoff','passed',request_id);
 IF replay.id IS DISTINCT FROM existing_id THEN RAISE EXCEPTION 'REPLAY_AT_CAP_FAILED'; END IF;
 BEGIN
   PERFORM public.record_practice_review('handoff','reviewed',request_id);
 EXCEPTION WHEN unique_violation THEN tamper_blocked:=true;
 END;
 IF NOT tamper_blocked THEN RAISE EXCEPTION 'TAMPERED_REPLAY_ACCEPTED'; END IF;
 BEGIN
   PERFORM public.record_practice_review('handoff','passed',gen_random_uuid());
 EXCEPTION WHEN sqlstate '54000' THEN limit_blocked:=true;
 END;
 IF NOT limit_blocked THEN RAISE EXCEPTION 'QUOTA_LIMIT_BYPASSED'; END IF;
 EXECUTE 'RESET ROLE';
 SELECT count(*) INTO count_today FROM public.practice_review_events
 WHERE user_id=actor AND occurred_at>now()-interval '1 day';
 IF count_today<>200 THEN RAISE EXCEPTION 'QUOTA_COUNT_WRONG %',count_today; END IF;
END $qa$;
SELECT 'PASS_REVIEW_CAP_REPLAY_TAMPER_SERIALIZATION' AS result;
ROLLBACK;
