-- QA ONLY. DO NOT APPLY TO PRODUCTION.
-- Formalizes the uniquely verified active/confirmed QA platform owner.
-- Does not create auth users, commercial contracts, subscriptions, charges
-- or entitlements. One transaction or no changes.
DO $bootstrap$
DECLARE
 v_owner uuid;
 v_org uuid;
 v_candidates int;
 v_existing int;
BEGIN
 SELECT count(*) INTO v_candidates FROM public.profiles p
 JOIN auth.users u ON u.id=p.id
 WHERE p.role='owner' AND p.status='active' AND u.email_confirmed_at IS NOT NULL;
 IF v_candidates<>1 THEN RAISE EXCEPTION 'QA_OWNER_IDENTITY_AMBIGUOUS';END IF;

 SELECT count(*) INTO v_existing FROM public.platform_internal_organizations;
 IF v_existing<>0 THEN RAISE EXCEPTION 'QA_INTERNAL_ORG_ALREADY_MAPPED';END IF;

 IF EXISTS(SELECT 1 FROM public.organizations WHERE name='Garciloga · Organización interna QA')
 THEN RAISE EXCEPTION 'QA_INTERNAL_ORG_NAME_TAKEN';END IF;

 SELECT p.id INTO v_owner FROM public.profiles p
 JOIN auth.users u ON u.id=p.id
 WHERE p.role='owner' AND p.status='active' AND u.email_confirmed_at IS NOT NULL
 LIMIT 1;

 IF EXISTS(SELECT 1 FROM public.organization_memberships m
 WHERE m.user_id=v_owner AND m.active AND m.role='owner')
 THEN RAISE EXCEPTION 'QA_OWNER_ALREADY_BOUND';END IF;

 INSERT INTO public.organizations(name,active)
 VALUES('Garciloga · Organización interna QA',true)
 RETURNING id INTO v_org;

 INSERT INTO public.platform_internal_organizations(
   organization_id,platform_owner_id,internal_key,enabled)
 VALUES(v_org,v_owner,'garciloga_platform',true);

 INSERT INTO public.organization_memberships(
   organization_id,user_id,display_name,role,active,member_kind)
 VALUES(v_org,v_owner,'Garciloga QA · Propietario','owner',true,'employee');

 IF NOT EXISTS(
  SELECT 1 FROM public.platform_internal_organizations i
  JOIN public.organization_memberships m
    ON m.organization_id=i.organization_id AND m.user_id=i.platform_owner_id
  JOIN public.organizations o ON o.id=i.organization_id
  JOIN public.profiles p ON p.id=i.platform_owner_id
  JOIN auth.users u ON u.id=p.id
  WHERE i.organization_id=v_org AND i.internal_key='garciloga_platform'
    AND i.enabled AND m.active AND m.role='owner'
    AND o.active AND p.role='owner' AND p.status='active'
    AND u.email_confirmed_at IS NOT NULL)
 THEN RAISE EXCEPTION 'QA_INTERNAL_OWNER_PROOF_FAILED';END IF;

 IF EXISTS(SELECT 1 FROM public.organization_contracts c WHERE c.organization_id=v_org)
 THEN RAISE EXCEPTION 'QA_INTERNAL_ORG_MUST_NOT_HAVE_CONTRACT';END IF;
END $bootstrap$;