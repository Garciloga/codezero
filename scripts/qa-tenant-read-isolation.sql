-- WARNING: QA ONLY. Execute exclusively against Supabase project lfbviwinvgcydgcpfezp.
-- Exact transactional probe executed successfully during the 2026-10-15 fast-track cycle.
-- Synthetic identities only; no email delivery. Nested exception rolls back fixtures;
-- the outer block verifies their absence. Any unexpected exception aborts the statement.
-- Scope: SQL role/claim simulation, not HTTP/Auth E2E or production verification.
-- Result: 8 own/cross tenant SELECT assertions, 4 anon permission denials,
-- fixture rollback verified. Metadata inspection queries are separate from this probe.
DO $qa$
DECLARE
 ua uuid:=gen_random_uuid(); ub uuid:=gen_random_uuid();
 oa uuid:=gen_random_uuid(); ob uuid:=gen_random_uuid();
 ia uuid:=gen_random_uuid(); ib uuid:=gen_random_uuid();
 n integer;
BEGIN
 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
  VALUES(ua,'qa-'||ua||'@codezero.example.test',now(),'{}','{}'),
        (ub,'qa-'||ub||'@codezero.example.test',now(),'{}','{}');
  INSERT INTO public.organizations(id,name) VALUES(oa,'QA transaction tenant A'),(ob,'QA transaction tenant B');
  INSERT INTO codezero_private.qa_organization_seat_limits(organization_id,max_seats) VALUES(oa,5),(ob,5);
  INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role)
  VALUES(oa,ua,'QA owner A','owner'),(ob,ub,'QA owner B','owner');
  PERFORM public.rebuild_organization_access(oa);
  PERFORM public.rebuild_organization_access(ob);
  INSERT INTO public.organization_invitations(id,organization_id,email,role,created_by)
  VALUES(ia,oa,'qa-invite-'||ia||'@codezero.example.test','learner',ua),
        (ib,ob,'qa-invite-'||ib||'@codezero.example.test','learner',ub);
  PERFORM set_config('request.jwt.claim.sub',ua::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',ua,'role','authenticated')::text,true);
  PERFORM set_config('role','authenticated',true);
  SELECT count(*) INTO n FROM public.organizations WHERE id IN(oa,ob);
  IF n<>1 OR NOT EXISTS(SELECT FROM public.organizations WHERE id=oa) THEN RAISE EXCEPTION 'FAIL own/cross organizations A'; END IF;
  SELECT count(*) INTO n FROM public.organization_memberships WHERE organization_id IN(oa,ob);
  IF n<>1 OR NOT EXISTS(SELECT FROM public.organization_memberships WHERE organization_id=oa AND user_id=ua) THEN RAISE EXCEPTION 'FAIL own/cross memberships A'; END IF;
  SELECT count(*) INTO n FROM public.organization_invitations WHERE id IN(ia,ib);
  IF n<>1 OR NOT EXISTS(SELECT FROM public.organization_invitations WHERE id=ia) THEN RAISE EXCEPTION 'FAIL own/cross invitations A'; END IF;
  SELECT count(*) INTO n FROM public.profiles WHERE id IN(ua,ub);
  IF n<>1 OR NOT EXISTS(SELECT FROM public.profiles WHERE id=ua) THEN RAISE EXCEPTION 'FAIL own/cross profiles A'; END IF;
  PERFORM set_config('role','postgres',true);
  PERFORM set_config('request.jwt.claim.sub',ub::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',ub,'role','authenticated')::text,true);
  PERFORM set_config('role','authenticated',true);
  SELECT count(*) INTO n FROM public.organizations WHERE id IN(oa,ob);
  IF n<>1 OR NOT EXISTS(SELECT FROM public.organizations WHERE id=ob) THEN RAISE EXCEPTION 'FAIL own/cross organizations B'; END IF;
  SELECT count(*) INTO n FROM public.organization_memberships WHERE organization_id IN(oa,ob);
  IF n<>1 OR NOT EXISTS(SELECT FROM public.organization_memberships WHERE organization_id=ob AND user_id=ub) THEN RAISE EXCEPTION 'FAIL own/cross memberships B'; END IF;
  SELECT count(*) INTO n FROM public.organization_invitations WHERE id IN(ia,ib);
  IF n<>1 OR NOT EXISTS(SELECT FROM public.organization_invitations WHERE id=ib) THEN RAISE EXCEPTION 'FAIL own/cross invitations B'; END IF;
  SELECT count(*) INTO n FROM public.profiles WHERE id IN(ua,ub);
  IF n<>1 OR NOT EXISTS(SELECT FROM public.profiles WHERE id=ub) THEN RAISE EXCEPTION 'FAIL own/cross profiles B'; END IF;
  PERFORM set_config('role','postgres',true);
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{"role":"anon"}',true);
  PERFORM set_config('role','anon',true);
  BEGIN PERFORM 1 FROM public.organizations WHERE id IN(oa,ob); RAISE EXCEPTION 'FAIL anon organizations allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM public.organization_memberships WHERE organization_id IN(oa,ob); RAISE EXCEPTION 'FAIL anon memberships allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM public.organization_invitations WHERE id IN(ia,ib); RAISE EXCEPTION 'FAIL anon invitations allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM public.profiles WHERE id IN(ua,ub); RAISE EXCEPTION 'FAIL anon profiles allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE EXCEPTION 'QA_FIXTURE_ROLLBACK_ONLY';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'QA_FIXTURE_ROLLBACK_ONLY' THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT FROM auth.users WHERE id IN(ua,ub))
 OR EXISTS(SELECT FROM public.organizations WHERE id IN(oa,ob))
 OR EXISTS(SELECT FROM public.organization_invitations WHERE id IN(ia,ib))
 THEN RAISE EXCEPTION 'FAIL fixture cleanup'; END IF;
END $qa$;
SELECT 'PASS: 8 own/cross tenant SELECT assertions, 4 anon permission denials, fixture rollback verified; SQL roles and claims only, not Auth E2E' AS result;
