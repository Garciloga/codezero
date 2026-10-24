-- QA ONLY: Browser-equivalent authenticated RLS isolation, no persistent writes.
-- Run only against garciloga-qa. The transaction rollback resets role/claims.
BEGIN;
DO $qa_cross_tenant$
DECLARE
  v_a uuid;
  v_b uuid;
  v_user_a uuid;
  v_user_b uuid;
  v_own int;
  v_foreign int;
  v_own_members int;
  v_foreign_members int;
  v_blocked int:=0;
  v_actor uuid;
  v_own_org uuid;
  v_other_org uuid;
BEGIN
  SELECT organization_id,user_id INTO STRICT v_a,v_user_a
    FROM public.organization_memberships WHERE role='owner' ORDER BY organization_id LIMIT 1;
  SELECT organization_id,user_id INTO STRICT v_b,v_user_b
    FROM public.organization_memberships WHERE role='owner' AND organization_id<>v_a
    ORDER BY organization_id LIMIT 1;
  IF v_a=v_b OR v_user_a=v_user_b THEN RAISE EXCEPTION 'QA_RLS: fixtures not isolated'; END IF;

  FOR v_actor,v_own_org,v_other_org IN
    SELECT v_user_a,v_a,v_b UNION ALL SELECT v_user_b,v_b,v_a
  LOOP
    PERFORM set_config('request.jwt.claim.sub',v_actor::text,true);
    PERFORM set_config('request.jwt.claim.role','authenticated',true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    SELECT count(*) INTO v_own FROM public.organizations WHERE id=v_own_org;
    SELECT count(*) INTO v_foreign FROM public.organizations WHERE id=v_other_org;
    SELECT count(*) INTO v_own_members FROM public.organization_memberships WHERE organization_id=v_own_org;
    SELECT count(*) INTO v_foreign_members FROM public.organization_memberships WHERE organization_id=v_other_org;
    IF v_own<>1 OR v_foreign<>0 OR v_own_members<1 OR v_foreign_members<>0 THEN
      RAISE EXCEPTION 'QA_RLS: owner org isolation invalid (own %, foreign %, own members %, foreign members %)',
        v_own,v_foreign,v_own_members,v_foreign_members;
    END IF;
    -- Insert is intentionally attempted in this ROLLBACK-only transaction;
    -- no organization memberships are committed under any outcome.
    BEGIN
      INSERT INTO public.organization_memberships
        (organization_id,user_id,display_name,role,active)
      VALUES(v_other_org,v_actor,'QA RLS cross-org negative test','learner',true);
      RAISE EXCEPTION 'QA_RLS: unauthorized cross-tenant INSERT was permitted';
    EXCEPTION
      WHEN insufficient_privilege THEN v_blocked:=v_blocked+1;
      WHEN check_violation THEN v_blocked:=v_blocked+1;
      WHEN unique_violation THEN
        RAISE EXCEPTION 'QA_RLS: negative insert ambiguous due to existing record';
    END;
    EXECUTE 'RESET ROLE';
  END LOOP;
  IF v_blocked<>2 THEN RAISE EXCEPTION 'QA_RLS: expected two forbidden tenant writes, observed %',v_blocked; END IF;
END
$qa_cross_tenant$;
ROLLBACK;
