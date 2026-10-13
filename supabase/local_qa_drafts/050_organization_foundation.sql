-- GARCILOGA LOCAL QA ONLY: minimal organization read-model, not full enterprise production.
DO $guard$
BEGIN
 IF current_setting('garciloga.local_qa_explicit',true) IS DISTINCT FROM 'garciloga-codezero-workspace-sandbox'
 OR to_regclass('public.profiles') IS NULL OR to_regclass('public.organizations') IS NOT NULL
 OR EXISTS(SELECT 1 FROM auth.users LIMIT 1)
 THEN RAISE EXCEPTION 'LOCAL_ORGANIZATIONS_GUARD_FAILED'; END IF;
END
$guard$;

CREATE SCHEMA IF NOT EXISTS codezero_private;
REVOKE ALL ON SCHEMA codezero_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA codezero_private TO authenticated,service_role;

CREATE TABLE public.organizations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK (length(name) BETWEEN 2 AND 120),
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.organization_memberships (
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 120),
 role text NOT NULL CHECK (role IN ('owner','admin','manager','supervisor','learner')),
 reports_to uuid,
 active boolean NOT NULL DEFAULT true,
 PRIMARY KEY (organization_id,user_id),
 FOREIGN KEY (organization_id,reports_to)
  REFERENCES public.organization_memberships(organization_id,user_id),
 CHECK (reports_to IS NULL OR reports_to <> user_id)
);
CREATE INDEX organization_memberships_reports_idx
 ON public.organization_memberships(organization_id,reports_to);

CREATE TABLE codezero_private.organization_access (
 organization_id uuid NOT NULL,
 viewer_id uuid NOT NULL,
 target_id uuid NOT NULL,
 can_manage boolean NOT NULL,
 PRIMARY KEY(organization_id,viewer_id,target_id),
 FOREIGN KEY(organization_id,viewer_id)
   REFERENCES public.organization_memberships(organization_id,user_id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,target_id)
   REFERENCES public.organization_memberships(organization_id,user_id) ON DELETE CASCADE
);

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE codezero_private.organization_access ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.organizations,public.organization_memberships FROM PUBLIC,anon,authenticated;
REVOKE ALL ON codezero_private.organization_access FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.organizations,public.organization_memberships TO authenticated;
GRANT SELECT ON codezero_private.organization_access TO authenticated;
GRANT ALL ON public.organizations,public.organization_memberships TO service_role;
GRANT ALL ON codezero_private.organization_access TO service_role;

CREATE POLICY organization_access_own_viewer ON codezero_private.organization_access
 FOR SELECT TO authenticated USING (
 viewer_id=(SELECT auth.uid())
 AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.status='active')
);

CREATE POLICY organization_read_access ON public.organizations FOR SELECT TO authenticated USING (
 active AND EXISTS(SELECT 1 FROM codezero_private.organization_access a
 WHERE a.organization_id=id AND a.viewer_id=(SELECT auth.uid()))
);

CREATE POLICY membership_read_access ON public.organization_memberships FOR SELECT TO authenticated USING (
 active AND EXISTS(SELECT 1 FROM codezero_private.organization_access a
 WHERE a.organization_id=organization_memberships.organization_id
 AND a.viewer_id=(SELECT auth.uid())
 AND (a.can_manage OR a.target_id=organization_memberships.user_id))
);

-- No client INSERT/UPDATE/DELETE and no access rebuild or seeding yet.
-- Full enterprise contracts, audits, invitations, seat billing and E2E remain blocked.
