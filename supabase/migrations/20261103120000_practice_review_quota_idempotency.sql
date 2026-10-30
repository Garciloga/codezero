-- Authenticated practice-review RPC: preserve idempotent retries after daily quota.
-- Lock per actor before checking existing request or quota, so concurrent valid
-- requests cannot exceed the limit through a read-then-write race.
CREATE OR REPLACE FUNCTION public.record_practice_review(
 p_sample text, p_outcome text, p_request uuid
)
RETURNS public.practice_review_events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
 actor uuid := auth.uid();
 r public.practice_review_events;
BEGIN
 IF actor IS NULL OR NOT EXISTS (
   SELECT 1 FROM public.profiles
   WHERE id=actor AND status='active' AND deleted_at IS NULL
 ) THEN
   RAISE EXCEPTION 'Active user required' USING errcode='42501';
 END IF;
 IF p_request IS NULL THEN
   RAISE EXCEPTION 'Request identifier required' USING errcode='22023';
 END IF;

 -- Lock by user; lock remains until this transaction commits or rolls back.
 PERFORM pg_catalog.pg_advisory_xact_lock(
   pg_catalog.hashtextextended('garciloga:practice-review:'||actor::text,0::bigint)
 );

 -- A duplicate request does not consume a second quota unit. Reject modified
 -- retries even if the caller has reached the 200-events-per-day cap.
 SELECT * INTO r FROM public.practice_review_events
 WHERE user_id=actor AND request_id=p_request;
 IF FOUND THEN
   IF r.sample_id IS DISTINCT FROM p_sample OR r.outcome IS DISTINCT FROM p_outcome THEN
     RAISE EXCEPTION 'REQUEST_REUSED' USING errcode='23505';
   END IF;
   RETURN r;
 END IF;

 IF (SELECT count(*) FROM public.practice_review_events
     WHERE user_id=actor AND occurred_at>now()-interval '1 day')>=200 THEN
   RAISE EXCEPTION 'Too many review events' USING errcode='54000';
 END IF;

 INSERT INTO public.practice_review_events(user_id,content_version,sample_id,outcome,request_id)
 VALUES(actor,'samples-v1',p_sample,p_outcome,p_request)
 RETURNING * INTO r;
 RETURN r;
END $function$;

-- No broadening of the original API surface or privileges.
REVOKE ALL ON FUNCTION public.record_practice_review(text,text,uuid)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_practice_review(text,text,uuid)
 TO authenticated,service_role;
