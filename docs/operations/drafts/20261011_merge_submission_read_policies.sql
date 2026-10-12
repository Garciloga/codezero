-- SUG: submission_read. DRAFT ONLY: retain outside supabase/migrations until isolated DB review.
-- Production 2026-10-11 verified two permissive SELECT policies on public.learning_practice_submissions.
-- Compose their OR predicates into a single SELECT policy; leave restrictive account archive and
-- support write/delete policies, grants and RLS mode entirely unchanged.
-- Release gate: fresh pg_policies snapshot + isolated positive/negative role tests + rollback plan.
BEGIN;

DO $guard$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public'
      AND tablename='learning_practice_submissions'
      AND policyname='training_submission_read'
      AND cmd='SELECT' AND permissive='PERMISSIVE'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public'
      AND tablename='learning_practice_submissions'
      AND policyname='project_delegated_submission_read'
      AND cmd='SELECT' AND permissive='PERMISSIVE'
  ) OR EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public'
      AND tablename='learning_practice_submissions'
      AND policyname='submission_read'
  ) THEN
    RAISE EXCEPTION 'SUBMISSION_READ_POLICY_DRIFT';
  END IF;
END
$guard$;

CREATE POLICY submission_read ON public.learning_practice_submissions
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM codezero_private.organization_access a
      WHERE a.organization_id = learning_practice_submissions.organization_id
        AND a.target_id = learning_practice_submissions.user_id
        AND a.viewer_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.learning_project_review_participants p
      WHERE p.submission_id = learning_practice_submissions.id
        AND p.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY project_delegated_submission_read ON public.learning_practice_submissions;
DROP POLICY training_submission_read ON public.learning_practice_submissions;
COMMIT;
