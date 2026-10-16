-- QA-only RLS proof. No persisted users, company members, contracts, teams or permission grants.
DO $qa_rls$
DECLARE
 owner_a uuid:=gen_random_uuid();owner_b uuid:=gen_random_uuid();worker_a uuid:=gen_random_uuid();
 org_a uuid:=gen_random_uuid();org_b uuid:=gen_random_uuid();team_a uuid;team_b uuid;n integer;
BEGIN
 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
  VALUES(owner_a,'qa-'||owner_a||'@codezero.example.test',now(),'{}','{}'),
        (owner_b,'qa-'||owner_b||'@codezero.example.test',now(),'{}','{}'),
        (worker_a,'qa-'||worker_a||'@codezero.example.test',now(),'{}','{}');
  INSERT INTO public.organizations(id,name) VALUES(org_a,'QA RLS corporation A'),(org_b,'QA RLS corporation B');
  INSERT INTO codezero_private.qa_organization_seat_limits(organization_id,max_seats) VALUES(org_a,5),(org_b,5);
  INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role,reports_to)
  VALUES(org_a,owner_a,'Owner A','owner',null),(org_a,worker_a,'Worker A','learner',owner_a),(org_b,owner_b,'Owner B','owner',null);
  PERFORM public.rebuild_organization_access(org_a);PERFORM public.rebuild_organization_access(org_b);
  INSERT INTO public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,recorded_by)
  VALUES(org_a,'QA-RLS-contract-'||org_a,3,'starter',now()+interval '1 month',owner_a),
        (org_b,'QA-RLS-contract-'||org_b,3,'starter',now()+interval '1 month',owner_b);
  INSERT INTO public.organization_teams(organization_id,name) VALUES(org_a,'Tenant A private team') RETURNING id INTO team_a;
  INSERT INTO public.organization_teams(organization_id,name) VALUES(org_b,'Tenant B private team') RETURNING id INTO team_b;
  INSERT INTO public.organization_team_members VALUES(org_a,team_a,worker_a);
  PERFORM set_config('request.jwt.claim.sub',owner_a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_a,'role','authenticated')::text,true);
  PERFORM set_config('role','authenticated',true);
  SELECT count(*) INTO n FROM public.organization_contracts WHERE organization_id IN(org_a,org_b);
  IF n<>1 OR NOT EXISTS(SELECT 1 FROM public.organization_contracts WHERE organization_id=org_a)
  THEN RAISE EXCEPTION 'FAIL owner cannot read only own contract'; END IF;
  SELECT count(*) INTO n FROM public.organization_teams WHERE id IN(team_a,team_b);
  IF n<>1 THEN RAISE EXCEPTION 'FAIL owner can see foreign team'; END IF;
  PERFORM set_config('role','postgres',true);
  PERFORM set_config('request.jwt.claim.sub',worker_a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',worker_a,'role','authenticated')::text,true);
  PERFORM set_config('role','authenticated',true);
  SELECT count(*) INTO n FROM public.organization_contracts WHERE organization_id IN(org_a,org_b);
  IF n<>0 THEN RAISE EXCEPTION 'FAIL learner can see company contracts'; END IF;
  SELECT count(*) INTO n FROM public.organization_teams WHERE id IN(team_a,team_b);
  IF n<>1 OR NOT EXISTS(SELECT 1 FROM public.organization_teams WHERE id=team_a)
  THEN RAISE EXCEPTION 'FAIL learner team scope'; END IF;
  PERFORM set_config('role','postgres',true);
  PERFORM set_config('request.jwt.claim.sub',owner_b::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_b,'role','authenticated')::text,true);
  PERFORM set_config('role','authenticated',true);
  SELECT count(*) INTO n FROM public.organization_contracts WHERE organization_id IN(org_a,org_b);
  IF n<>1 OR NOT EXISTS(SELECT 1 FROM public.organization_contracts WHERE organization_id=org_b)
  THEN RAISE EXCEPTION 'FAIL other owner contract visibility'; END IF;
  SELECT count(*) INTO n FROM public.organization_teams WHERE id IN(team_a,team_b);
  IF n<>1 THEN RAISE EXCEPTION 'FAIL other owner team visibility'; END IF;
  PERFORM set_config('role','postgres',true);
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{"role":"anon"}',true);
  PERFORM set_config('role','anon',true);
  BEGIN PERFORM 1 FROM public.organization_contracts; RAISE EXCEPTION 'ANON_READ_ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM public.organization_teams; RAISE EXCEPTION 'ANON_TEAM_READ_ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('role','postgres',true);
  RAISE EXCEPTION 'QA_COMPANY_RLS_ROLLBACK';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'QA_COMPANY_RLS_ROLLBACK' THEN RAISE;END IF;
 END;
 IF EXISTS(SELECT 1 FROM public.organizations WHERE id IN(org_a,org_b))
 OR EXISTS(SELECT 1 FROM auth.users WHERE id IN(owner_a,owner_b,worker_a))
 OR EXISTS(SELECT 1 FROM public.organization_contracts WHERE organization_id IN(org_a,org_b))
 THEN RAISE EXCEPTION 'QA_COMPANY_RLS_LEAK'; END IF;
END $qa_rls$;
SELECT 'PASS: owner/worker/other tenant and anonymous company RLS, rollback' AS qa_result;
