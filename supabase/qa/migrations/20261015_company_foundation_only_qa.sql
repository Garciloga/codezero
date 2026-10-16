-- QA ONLY. Additive company foundation adapted from canonical 20261008062034.
-- Deliberately does NOT replace rebuild_organization_access, Auth, Stripe, or production policies.
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version='20261014021855')
 OR to_regclass('public.finance_entries') IS NULL
 OR to_regclass('codezero_private.organization_access') IS NULL
 OR to_regclass('public.organization_memberships') IS NULL
 THEN RAISE EXCEPTION 'GARCILOGA_QA_ONLY_FOUNDATION_REQUIRED' USING ERRCODE='42501'; END IF;
 IF to_regclass('public.organization_contracts') IS NOT NULL
 OR to_regclass('public.organization_teams') IS NOT NULL
 OR to_regclass('public.organization_team_members') IS NOT NULL
 OR to_regclass('public.organization_team_grants') IS NOT NULL
 THEN RAISE EXCEPTION 'COMPANY_FOUNDATION_ALREADY_EXISTS' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM public.organizations LIMIT 1)
 OR EXISTS(SELECT 1 FROM public.organization_invitations LIMIT 1)
 THEN RAISE EXCEPTION 'COMPANY_QA_DATA_EXISTS_RECONCILE_FIRST' USING ERRCODE='22023'; END IF;
END $guard$;
CREATE TABLE public.organization_contracts (
 organization_id uuid PRIMARY KEY REFERENCES public.organizations(id),
 reference text NOT NULL UNIQUE CHECK(length(reference) BETWEEN 3 AND 200),
 seat_limit integer NOT NULL CHECK(seat_limit BETWEEN 1 AND 100000),
 plan_name text NOT NULL CHECK(plan_name IN ('starter','pro','enterprise')),
 valid_until timestamptz NOT NULL,
 active boolean NOT NULL DEFAULT true,
 recorded_by uuid NOT NULL REFERENCES auth.users(id),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.organization_teams (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 name text NOT NULL CHECK(length(name) BETWEEN 2 AND 120),
 UNIQUE(organization_id,id), UNIQUE(organization_id,name)
);
CREATE TABLE public.organization_team_members (
 organization_id uuid NOT NULL,team_id uuid NOT NULL,user_id uuid NOT NULL,
 PRIMARY KEY(organization_id,team_id,user_id),
 FOREIGN KEY(organization_id,team_id) REFERENCES public.organization_teams(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,user_id) REFERENCES public.organization_memberships(organization_id,user_id) ON DELETE CASCADE
);
CREATE TABLE public.organization_team_grants (
 organization_id uuid NOT NULL,team_id uuid NOT NULL,user_id uuid NOT NULL,
 can_view boolean NOT NULL DEFAULT false,
 can_invite boolean NOT NULL DEFAULT false,
 PRIMARY KEY(organization_id,team_id,user_id),
 FOREIGN KEY(organization_id,team_id) REFERENCES public.organization_teams(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,user_id) REFERENCES public.organization_memberships(organization_id,user_id) ON DELETE CASCADE
);
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS logo_version uuid, ADD COLUMN IF NOT EXISTS cover_version uuid;
ALTER TABLE public.organization_memberships ADD COLUMN IF NOT EXISTS job_title text CHECK(job_title IS NULL OR length(job_title)<=120),
 ADD COLUMN IF NOT EXISTS can_brand boolean NOT NULL DEFAULT false;
ALTER TABLE public.organization_invitations
 ADD COLUMN IF NOT EXISTS team_id uuid,
 ADD COLUMN IF NOT EXISTS email_status text NOT NULL DEFAULT 'prepared'
  CHECK(email_status IN ('prepared','sending','queued','failed')),
 ADD COLUMN IF NOT EXISTS email_provider_id text,
 ADD COLUMN IF NOT EXISTS email_started_at timestamptz,
 ADD COLUMN IF NOT EXISTS email_claimed_at timestamptz,
 ADD COLUMN IF NOT EXISTS email_attempts integer NOT NULL DEFAULT 0 CHECK(email_attempts BETWEEN 0 AND 5);
ALTER TABLE public.organization_invitations ADD CONSTRAINT qa_invitation_team_fk
 FOREIGN KEY(organization_id,team_id) REFERENCES public.organization_teams(organization_id,id);
CREATE INDEX qa_company_invitation_reservations_idx ON public.organization_invitations(organization_id,expires_at)
 WHERE accepted_at IS NULL AND revoked_at IS NULL;
DO $rls$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['organization_contracts','organization_teams','organization_team_members','organization_team_grants'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
 END LOOP;
END $rls$;
CREATE POLICY qa_contract_read ON public.organization_contracts FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.organizations o WHERE o.id=organization_id AND o.active)
 AND EXISTS(SELECT 1 FROM public.organization_memberships m WHERE m.organization_id=organization_contracts.organization_id
 AND m.user_id=(SELECT auth.uid()) AND m.active AND m.role IN ('owner','admin')));
CREATE POLICY qa_teams_read ON public.organization_teams FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.organizations o WHERE o.id=organization_id AND o.active)
 AND (EXISTS(SELECT 1 FROM codezero_private.organization_access a WHERE a.organization_id=organization_teams.organization_id
 AND a.viewer_id=(SELECT auth.uid()) AND a.can_manage)
 OR EXISTS(SELECT 1 FROM public.organization_team_members m WHERE m.organization_id=organization_teams.organization_id
 AND m.team_id=id AND m.user_id=(SELECT auth.uid()))
 OR EXISTS(SELECT 1 FROM public.organization_team_grants g WHERE g.organization_id=organization_teams.organization_id
 AND g.team_id=id AND g.user_id=(SELECT auth.uid()) AND (g.can_view OR g.can_invite))));
CREATE POLICY qa_team_members_read ON public.organization_team_members FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.organizations o WHERE o.id=organization_id AND o.active)
 AND EXISTS(SELECT 1 FROM codezero_private.organization_access a WHERE a.organization_id=organization_team_members.organization_id
 AND a.viewer_id=(SELECT auth.uid()) AND a.target_id=user_id));
CREATE POLICY qa_team_grants_read ON public.organization_team_grants FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.organizations o WHERE o.id=organization_id AND o.active)
 AND EXISTS(SELECT 1 FROM codezero_private.organization_access a WHERE a.organization_id=organization_team_grants.organization_id
 AND a.viewer_id=(SELECT auth.uid()) AND (a.can_manage OR user_id=(SELECT auth.uid()))));
