-- QA-ONLY reconciliation: production already provides this table and RPC.
-- Execute only against project lfbviwinvgcydgcpfezp (garciloga-qa).
-- Never auto-apply this QA fixture as a production migration.
DO $guard$
BEGIN
 IF current_database() <> 'postgres' THEN
   -- Database is named postgres in both hosted environments; project identity
   -- must additionally be verified by the migration operator.
   RAISE EXCEPTION 'UNEXPECTED_DATABASE';
 END IF;
 IF to_regclass('public.practice_review_events') IS NOT NULL THEN
   RAISE EXCEPTION 'QA_PRACTICE_REVIEW_ALREADY_EXISTS';
 END IF;
END $guard$;

CREATE TABLE public.practice_review_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 content_version text NOT NULL CONSTRAINT practice_review_events_content_version_check CHECK (content_version='samples-v1'),
 sample_id text NOT NULL CONSTRAINT practice_review_events_sample_id_check CHECK (
   sample_id IN ('handoff','python-output','python-error','sql-filter','support-note','safe-webhook','api-11','api-12','api-13','api-14','api-15')
 ),
 outcome text NOT NULL CONSTRAINT practice_review_events_outcome_check CHECK (outcome IN ('passed','reviewed')),
 source text NOT NULL DEFAULT 'client_reported' CONSTRAINT practice_review_events_source_check CHECK (source='client_reported'),
 request_id uuid NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT practice_review_events_user_id_request_id_key UNIQUE(user_id,request_id)
);
CREATE INDEX practice_review_events_retention_idx ON public.practice_review_events(occurred_at);
CREATE INDEX practice_review_events_user_idx ON public.practice_review_events(user_id,sample_id,occurred_at DESC);
ALTER TABLE public.practice_review_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.practice_review_events FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.practice_review_events TO authenticated;
GRANT ALL ON public.practice_review_events TO service_role;

CREATE POLICY practice_review_events_own_read ON public.practice_review_events
 FOR SELECT TO authenticated USING (
  user_id=(SELECT auth.uid())
  AND EXISTS(SELECT 1 FROM public.profiles
    WHERE id=(SELECT auth.uid()) AND status='active')
 );

CREATE OR REPLACE FUNCTION public.record_practice_review(p_sample text,p_outcome text,p_request uuid)
RETURNS public.practice_review_events
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $func$
DECLARE actor uuid:=auth.uid(); r public.practice_review_events;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles
   WHERE id=actor AND status='active' AND deleted_at IS NULL) THEN
  RAISE EXCEPTION 'Active user required' USING errcode='42501';
 END IF;
 IF (SELECT count(*) FROM public.practice_review_events
  WHERE user_id=actor AND occurred_at>now()-interval '1 day')>=200 THEN
  RAISE EXCEPTION 'Too many review events' USING errcode='54000';
 END IF;
 INSERT INTO public.practice_review_events(user_id,content_version,sample_id,outcome,request_id)
 VALUES(actor,'samples-v1',p_sample,p_outcome,p_request)
 ON CONFLICT(user_id,request_id) DO NOTHING RETURNING * INTO r;
 IF r.id IS NULL THEN
  SELECT * INTO r FROM public.practice_review_events WHERE user_id=actor AND request_id=p_request;
  IF r.sample_id<>p_sample OR r.outcome<>p_outcome THEN
   RAISE EXCEPTION 'REQUEST_REUSED' USING errcode='23505';
  END IF;
 END IF;
 RETURN r;
END $func$;
REVOKE ALL ON FUNCTION public.record_practice_review(text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_practice_review(text,text,uuid) TO authenticated,service_role;
COMMENT ON TABLE public.practice_review_events IS
 'QA parity for production practice review journaling. Restore original migrations rather than copying QA-only data.';
