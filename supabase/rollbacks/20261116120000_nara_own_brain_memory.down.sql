-- Rollback of 20261116120000_nara_own_brain_memory.sql (drops only Nara's anonymous memory).
DO $retention$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname='pg_cron') THEN
    EXECUTE $unschedule$SELECT cron.unschedule(jobid) FROM cron.job
      WHERE jobname='nara-learning-retention'$unschedule$;
  END IF;
END;
$retention$;
DROP FUNCTION IF EXISTS public.nara_record_vote(text, boolean);
DROP FUNCTION IF EXISTS public.nara_record_unanswered(text, text);
DROP FUNCTION IF EXISTS public.nara_purge_expired_memory();
DROP TABLE IF EXISTS public.nara_source_votes;
DROP TABLE IF EXISTS public.nara_question_memory;
