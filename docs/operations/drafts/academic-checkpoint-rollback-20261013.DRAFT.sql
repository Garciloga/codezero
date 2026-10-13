-- NON-PRODUCTION DRAFT. Only reversible on EMPTY disposable test data.
-- Requires TWO independent transaction-local flags from isolated CI.
-- No CASCADE, no deletes from other tables, and no forced loss of checkpoints.
DO $guard$
BEGIN
 IF current_setting('garciloga.qa_ci_disposable', true) IS DISTINCT FROM 'isolated-postgres17'
 OR current_setting('garciloga.checkpoint_release_rehearsal', true) IS DISTINCT FROM 'disposable-only-confirmed'
 OR current_database() <> 'postgres'
 OR to_regclass('public.academic_lesson_checkpoints') IS NULL
 OR to_regprocedure('public.record_academic_lesson_checkpoint(uuid,bigint,integer)') IS NULL
 THEN RAISE EXCEPTION 'CHECKPOINT_ROLLBACK_DISPOSABLE_ONLY'; END IF;
 IF EXISTS (SELECT 1 FROM public.academic_lesson_checkpoints LIMIT 1) THEN
   RAISE EXCEPTION 'CHECKPOINT_ROLLBACK_REJECTS_EXISTING_DATA';
 END IF;
END
$guard$;

DROP FUNCTION public.record_academic_lesson_checkpoint(uuid,bigint,integer);
DROP TABLE public.academic_lesson_checkpoints RESTRICT;
