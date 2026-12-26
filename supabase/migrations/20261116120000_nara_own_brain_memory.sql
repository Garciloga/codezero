-- Nara's own brain, Layer 1: anonymous question memory and answer votes.
-- NOT applied remotely by the PR that adds it: the owner applies it after merge.
--
-- Principle: this is Garciloga-only knowledge. There is NO user_id, NO organization/tenant,
-- NO raw question and NO timestamp finer than a day in either table. The application redacts
-- names, e-mails, numbers, links and identifiers BEFORE calling these functions, and the
-- constraints below refuse anything that is not plain lowercase letters and spaces.

-- 1) Questions Nara could not answer (or answered with low confidence), redacted.
CREATE TABLE IF NOT EXISTS public.nara_question_memory (
  question_text text NOT NULL,
  reason text NOT NULL,
  times_asked integer NOT NULL DEFAULT 1,
  first_seen_on date NOT NULL DEFAULT ((now() AT TIME ZONE 'utc')::date),
  last_seen_on date NOT NULL DEFAULT ((now() AT TIME ZONE 'utc')::date),
  PRIMARY KEY (question_text, reason),
  CONSTRAINT nara_question_memory_reason
    CHECK (reason IN ('sin_respuesta', 'baja_confianza')),
  CONSTRAINT nara_question_memory_text
    CHECK (question_text ~ '^[a-z]+( [a-z]+){2,}$' AND char_length(question_text) <= 140),
  CONSTRAINT nara_question_memory_counter
    CHECK (times_asked BETWEEN 1 AND 1000000),
  CONSTRAINT nara_question_memory_dates
    CHECK (last_seen_on >= first_seen_on)
);

-- 2) Votes «Me sirvió / No me sirvió»: only the source shown and a daily counter.
CREATE TABLE IF NOT EXISTS public.nara_source_votes (
  source_url text NOT NULL,
  vote_day date NOT NULL DEFAULT ((now() AT TIME ZONE 'utc')::date),
  helpful_count integer NOT NULL DEFAULT 0,
  not_helpful_count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (source_url, vote_day),
  CONSTRAINT nara_source_votes_source
    CHECK (source_url = 'none' OR source_url ~ '^https://garciloga[.]com(/[^?#]*)?$'),
  CONSTRAINT nara_source_votes_counts
    CHECK (helpful_count BETWEEN 0 AND 1000000 AND not_helpful_count BETWEEN 0 AND 1000000)
);

ALTER TABLE public.nara_question_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nara_source_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.nara_question_memory FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.nara_source_votes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.nara_question_memory TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.nara_source_votes TO service_role;

CREATE INDEX IF NOT EXISTS nara_question_memory_last_seen_idx
  ON public.nara_question_memory (last_seen_on);

-- 3) Retention: questions expire from their FIRST observation; repetitions never extend it.
--    All learning records, including votes, expire after 90 days.
--    Activation requires a daily scheduled call to this function, including on idle days.
CREATE OR REPLACE FUNCTION public.nara_purge_expired_memory()
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE removed integer;
BEGIN
  DELETE FROM public.nara_question_memory
  WHERE first_seen_on <= ((now() AT TIME ZONE 'utc')::date - 90);
  GET DIAGNOSTICS removed = ROW_COUNT;
  DELETE FROM public.nara_source_votes
  WHERE vote_day <= ((now() AT TIME ZONE 'utc')::date - 90);
  RETURN removed;
END;
$$;

-- 4) Writes. The table is capped so a flood of distinct questions cannot grow it without bound.
CREATE OR REPLACE FUNCTION public.nara_record_unanswered(p_text text, p_reason text)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF p_text IS NULL OR p_reason IS NULL
     OR p_reason NOT IN ('sin_respuesta', 'baja_confianza')
     OR p_text !~ '^[a-z]+( [a-z]+){2,}$' OR char_length(p_text) > 140 THEN
    RETURN;
  END IF;
  -- Opportunistic retention, so the 90-day limit holds even without a scheduled job.
  PERFORM public.nara_purge_expired_memory();
  IF NOT EXISTS (SELECT 1 FROM public.nara_question_memory
                 WHERE question_text = p_text AND reason = p_reason)
     AND (SELECT count(*) FROM public.nara_question_memory) >= 20000 THEN
    RETURN;
  END IF;
  INSERT INTO public.nara_question_memory AS m (question_text, reason)
  VALUES (p_text, p_reason)
  ON CONFLICT (question_text, reason) DO UPDATE
    SET times_asked = LEAST(m.times_asked + 1, 1000000),
        last_seen_on = (now() AT TIME ZONE 'utc')::date;
END;
$$;

CREATE OR REPLACE FUNCTION public.nara_record_vote(p_source_url text, p_helpful boolean)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF p_source_url IS NULL OR p_helpful IS NULL
     OR NOT (p_source_url = 'none' OR p_source_url ~ '^https://garciloga[.]com(/[^?#]*)?$') THEN
    RETURN;
  END IF;
  PERFORM public.nara_purge_expired_memory();
  INSERT INTO public.nara_source_votes AS v (source_url, helpful_count, not_helpful_count)
  VALUES (p_source_url, CASE WHEN p_helpful THEN 1 ELSE 0 END, CASE WHEN p_helpful THEN 0 ELSE 1 END)
  ON CONFLICT (source_url, vote_day) DO UPDATE
    SET helpful_count = LEAST(v.helpful_count + CASE WHEN p_helpful THEN 1 ELSE 0 END, 1000000),
        not_helpful_count = LEAST(v.not_helpful_count + CASE WHEN p_helpful THEN 0 ELSE 1 END, 1000000);
END;
$$;

REVOKE ALL ON FUNCTION public.nara_purge_expired_memory() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.nara_record_unanswered(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.nara_record_vote(text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nara_purge_expired_memory() TO service_role;
GRANT EXECUTE ON FUNCTION public.nara_record_unanswered(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.nara_record_vote(text, boolean) TO service_role;

COMMENT ON TABLE public.nara_question_memory IS
  'Redacted, anonymous questions Nara could not answer. No user, tenant or raw text. Expires 90 days after first_seen_on; daily purge required.';
COMMENT ON TABLE public.nara_source_votes IS
  'Anonymous daily «Me sirvió / No me sirvió» counters per shown source. No user, tenant or question text.';

-- Prepare autonomous retention when pg_cron is already available. Do not install
-- extensions implicitly. Without pg_cron, the owner must configure an equivalent
-- daily job BEFORE enabling the brain; idle databases otherwise cannot self-purge.
DO $retention$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname='pg_cron') THEN
    EXECUTE $schedule$SELECT cron.schedule(
      'nara-learning-retention', '0 0 * * *',
      'SELECT public.nara_purge_expired_memory();'
    )$schedule$;
  ELSE
    RAISE NOTICE 'Nara activation blocked until a daily retention job is configured (pg_cron unavailable).';
  END IF;
END;
$retention$;
