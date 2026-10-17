-- GARCILOGA / FRENTE 1 — REVIEW ONLY. DO NOT APPLY IN SHARED QA OR PRODUCTION.
-- Proposed replacement for the existing public.revoke_company_invitation contract.
-- Verify in isolated database, including concurrent accept and revoke calls.
-- Existing signature/privileges are preserved by CREATE OR REPLACE FUNCTION.
-- No SECURITY DEFINER: caller must remain the trusted server-side service role.
-- Lock order is ORGANIZATION first, INVITATION second, matching accept_company_invitation.

CREATE OR REPLACE FUNCTION public.revoke_company_invitation(
  p_org uuid, p_actor uuid, p_invite uuid
)
RETURNS void
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  invitation public.organization_invitations;
  affected uuid;
BEGIN
  -- Serialize with accept_company_invitation and create_company_invitation.
  PERFORM 1 FROM public.organizations
    WHERE id = p_org AND active
    FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORGANIZATION_UNAVAILABLE';
  END IF;

  -- Serialize concurrent revocations for this invitation.
  SELECT * INTO invitation
    FROM public.organization_invitations
    WHERE id = p_invite AND organization_id = p_org
    FOR UPDATE;

  IF invitation.id IS NULL THEN
    RAISE EXCEPTION 'INVITATION_UNAVAILABLE';
  END IF;

  IF NOT public.company_can_invite(p_org, p_actor, invitation.team_id)
     OR (invitation.created_by <> p_actor
       AND NOT EXISTS (
         SELECT 1 FROM public.organization_memberships
          WHERE organization_id = p_org AND user_id = p_actor
            AND active AND role IN ('owner','admin')
       )
       AND NOT EXISTS (
         SELECT 1 FROM public.profiles
          WHERE id = p_actor AND status = 'active'
            AND role IN ('owner','admin')
       )) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  -- State and expiration must be checked under the row lock, not in the HTTP handler.
  -- clock_timestamp() avoids a stale transaction-start time after waiting for a lock.
  IF invitation.accepted_at IS NOT NULL
     OR invitation.accepted_user_id IS NOT NULL
     OR invitation.revoked_at IS NOT NULL
     OR invitation.expires_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'INVITATION_UNAVAILABLE';
  END IF;

  UPDATE public.organization_invitations
    SET revoked_at = clock_timestamp(), revoked_by = p_actor
    WHERE id = p_invite AND organization_id = p_org
      AND accepted_at IS NULL AND accepted_user_id IS NULL
      AND revoked_at IS NULL AND expires_at > clock_timestamp()
    RETURNING id INTO affected;

  IF affected IS NULL THEN
    RAISE EXCEPTION 'INVITATION_UNAVAILABLE';
  END IF;

  INSERT INTO public.organization_audit_log
    (organization_id, actor_id, action, metadata)
    VALUES (p_org, p_actor, 'invitation_revoked',
            jsonb_build_object('invitation', p_invite));
END
$function$;

-- Rollout requirements:
-- (1) isolated Postgres database seeded with two organizations and synthetic users;
-- (2) two concurrent revoke calls: exactly one success / one conflict / one audit record;
-- (3) parallel accept/revoke: exactly one wins, no accepted+revoked state;
-- (4) same-org privileges, delegated team grants, changed membership, expiration;
-- (5) review pg_get_functiondef and EXECUTE privileges after deployment.
-- Do not add GRANT to authenticated or anon, and do not make SECURITY DEFINER.
