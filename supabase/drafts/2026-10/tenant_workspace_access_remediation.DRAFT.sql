-- GARCILOGA / MULTI-TENANT AUTHORIZATION / DRAFT ONLY / 2026-10-13.
-- This is intentionally OUTSIDE supabase/migrations. Never auto-apply, never
-- apply to production or a cloud Supabase project. Review on isolated local DB.
-- Existing workspace_directory leaked every active org member to any active
-- member because the server invoked it with service_role (bypasses RLS).
BEGIN;

DO $guard$
BEGIN
  IF current_setting('garciloga.local_qa_explicit', true)
       IS DISTINCT FROM 'garciloga-codezero-workspace-sandbox'
     OR current_database() <> 'postgres'
     OR to_regclass('public.organizations') IS NULL
     OR to_regclass('public.organization_memberships') IS NULL
     OR to_regclass('codezero_private.organization_access') IS NULL
     OR to_regprocedure('public.workspace_directory(uuid,uuid)') IS NULL
     OR to_regprocedure('public.workspace_current_levels(uuid,uuid)') IS NULL
  THEN RAISE EXCEPTION 'LOCAL_TENANT_SECURITY_GUARD_FAILED'; END IF;
END
$guard$;

-- Identical public return signatures. Both RPCs remain service_role-only and
-- validate the actual member, active organization, active profile, AND target
-- visibility. The Next.js server supplies p_actor from auth.getUser(), never
-- from the request or a user-editable claim.
CREATE OR REPLACE FUNCTION public.workspace_directory(p_org uuid, p_actor uuid)
RETURNS TABLE(user_id uuid, display_name text, role text, reports_to uuid,
              active boolean, job_title text)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $fn$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.organization_memberships actor
    JOIN public.organizations org ON org.id = actor.organization_id
    JOIN public.profiles profile ON profile.id = actor.user_id
    JOIN codezero_private.organization_access visible
      ON visible.organization_id = actor.organization_id
     AND visible.viewer_id = actor.user_id
     AND visible.target_id = actor.user_id
    WHERE actor.organization_id = p_org
      AND actor.user_id = p_actor
      AND actor.active AND org.active AND profile.status = 'active'
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT target.user_id,target.display_name,target.role,target.reports_to,
         target.active,target.job_title
  FROM codezero_private.organization_access visible
  JOIN public.organization_memberships target
    ON target.organization_id = visible.organization_id
   AND target.user_id = visible.target_id
  JOIN public.profiles target_profile ON target_profile.id = target.user_id
  WHERE visible.organization_id = p_org AND visible.viewer_id = p_actor
    AND target.active AND target_profile.status = 'active'
  ORDER BY target.display_name, target.user_id;
END
$fn$;

CREATE OR REPLACE FUNCTION public.workspace_current_levels(p_org uuid, p_actor uuid)
RETURNS TABLE(user_id uuid, current_level integer)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $fn$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.organization_memberships actor
    JOIN public.organizations org ON org.id = actor.organization_id
    JOIN public.profiles profile ON profile.id = actor.user_id
    JOIN codezero_private.organization_access visible
      ON visible.organization_id = actor.organization_id
     AND visible.viewer_id = actor.user_id
     AND visible.target_id = actor.user_id
    WHERE actor.organization_id = p_org
      AND actor.user_id = p_actor
      AND actor.active AND org.active AND profile.status = 'active'
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT target.user_id, COALESCE((
    SELECT min(n)::integer
    FROM generate_series(1,15) AS n
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.exam_attempts exam
      JOIN public.level_exams item ON item.id = exam.exam_id
      JOIN public.levels level ON level.id = item.level_id
      WHERE exam.user_id = target.user_id AND exam.passed
        AND level.level_number = n
    )
  ),15)
  FROM codezero_private.organization_access visible
  JOIN public.organization_memberships target
    ON target.organization_id = visible.organization_id
   AND target.user_id = visible.target_id
  JOIN public.profiles target_profile ON target_profile.id = target.user_id
  WHERE visible.organization_id = p_org AND visible.viewer_id = p_actor
    AND target.active AND target_profile.status = 'active'
  ORDER BY target.user_id;
END
$fn$;

-- Prevent accidental client RPC access. No new RLS policy, table grant,
-- Auth hook, trigger, billing behavior or storage policy is introduced.
REVOKE ALL ON FUNCTION public.workspace_directory(uuid,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.workspace_current_levels(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workspace_directory(uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.workspace_current_levels(uuid,uuid) TO service_role;
COMMIT;
