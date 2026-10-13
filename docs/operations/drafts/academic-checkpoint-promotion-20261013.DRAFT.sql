-- NON-PRODUCTION DRAFT; isolated PostgreSQL17 rehearsal ONLY.
-- Not in supabase/migrations. Review and re-author for eventual promotion.
-- Must be supplied in a transaction by disposable CI; never run against hosted DB.
DO $guard$
BEGIN
 IF current_setting('garciloga.qa_ci_disposable', true) IS DISTINCT FROM 'isolated-postgres17'
 OR current_setting('garciloga.checkpoint_release_rehearsal', true) IS DISTINCT FROM 'disposable-only-confirmed'
 OR current_database() <> 'postgres'
 OR to_regclass('auth.users') IS NULL
 OR to_regclass('public.profiles') IS NULL
 OR to_regclass('public.lesson_progress') IS NULL
 OR to_regclass('public.lessons') IS NULL
 OR to_regrole('service_role') IS NULL
 OR to_regclass('public.academic_lesson_checkpoints') IS NOT NULL
 THEN RAISE EXCEPTION 'CHECKPOINT_PROMOTION_DISPOSABLE_ONLY'; END IF;
END
$guard$;

-- Reading progress is explicitly NON-ACADEMIC: it does not contribute to
-- lesson_progress, exercise_attempts, exam_attempts, certificates or unlocks.
CREATE TABLE public.academic_lesson_checkpoints (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 lesson_id bigint NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
 reading_percent smallint NOT NULL DEFAULT 0 CHECK (reading_percent BETWEEN 0 AND 99),
 first_opened_at timestamptz NOT NULL DEFAULT now(),
 last_opened_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id,lesson_id)
);
CREATE INDEX academic_lesson_checkpoints_lesson_idx ON public.academic_lesson_checkpoints(lesson_id);
ALTER TABLE public.academic_lesson_checkpoints ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.academic_lesson_checkpoints FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.academic_lesson_checkpoints TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.academic_lesson_checkpoints TO service_role;
CREATE POLICY academic_checkpoint_own_read ON public.academic_lesson_checkpoints
 FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
-- Service role is privileged and never exposed to browsers. The explicit
-- service policy also documents the intended trusted internal access path.
CREATE POLICY academic_checkpoint_service_write ON public.academic_lesson_checkpoints
 FOR ALL TO service_role USING (true) WITH CHECK (true);

-- The authenticated user's identity is supplied ONLY by the trusted server.
-- Monotonic reading checkpoints cannot overwrite real graded completion.
CREATE FUNCTION public.record_academic_lesson_checkpoint(
 p_user uuid,p_lesson bigint,p_percent integer
) RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $function$
DECLARE v_saved integer;
BEGIN
 IF p_user IS NULL OR p_lesson IS NULL OR p_percent IS NULL
    OR p_percent NOT BETWEEN 0 AND 99 THEN
   RAISE EXCEPTION 'INVALID_CHECKPOINT';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM public.profiles p
   WHERE p.id=p_user AND p.status='active'
 ) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.lessons l
  JOIN public.levels v ON v.id=l.level_id
  JOIN public.courses c ON c.id=v.course_id
  WHERE l.id=p_lesson AND l.status='published'
  AND v.status='published' AND c.status='published'
 ) THEN RAISE EXCEPTION 'UNPUBLISHED_LESSON'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_lesson::text,71));
 -- Duplicate published sort_order values make learning order ambiguous.
 -- Refuse a write until the course editor repairs the affected level.
 IF EXISTS (
   SELECT 1 FROM public.lessons first
   JOIN public.lessons second
     ON second.level_id=first.level_id
    AND second.id > first.id
    AND second.sort_order=first.sort_order
    AND second.status='published'
   JOIN public.lessons target ON target.level_id=first.level_id
   WHERE target.id=p_lesson AND first.status='published'
 ) THEN RAISE EXCEPTION 'AMBIGUOUS_LESSON_ORDER'; END IF;
 -- Completed historical lessons remain accessible for review even when
 -- older prerequisites are missing; this matches isLessonUnlocked().
 -- For a new/incomplete lesson, verify every earlier published lesson.
 IF NOT EXISTS (
   SELECT 1 FROM public.lesson_progress current_completion
   WHERE current_completion.user_id=p_user AND current_completion.lesson_id=p_lesson
     AND current_completion.status='completed'
 ) AND EXISTS (
   SELECT 1 FROM public.lessons target
   JOIN public.lessons prior ON prior.level_id=target.level_id
   WHERE target.id=p_lesson AND prior.status='published'
     AND prior.sort_order < target.sort_order
     AND NOT EXISTS (
       SELECT 1 FROM public.lesson_progress done
       WHERE done.user_id=p_user AND done.lesson_id=prior.id
         AND done.status='completed'
     )
 ) THEN RAISE EXCEPTION 'LESSON_LOCKED'; END IF;
 INSERT INTO public.academic_lesson_checkpoints(user_id,lesson_id,reading_percent)
 VALUES(p_user,p_lesson,p_percent)
 ON CONFLICT(user_id,lesson_id) DO UPDATE
 SET reading_percent=GREATEST(public.academic_lesson_checkpoints.reading_percent,EXCLUDED.reading_percent),
     last_opened_at=now(),updated_at=now()
 RETURNING reading_percent INTO v_saved;
 RETURN v_saved;
END
$function$;
REVOKE ALL ON FUNCTION public.record_academic_lesson_checkpoint(uuid,bigint,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_academic_lesson_checkpoint(uuid,bigint,integer) TO service_role;
