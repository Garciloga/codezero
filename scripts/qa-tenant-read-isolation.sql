-- WARNING: QA ONLY. Execute exclusively against Supabase project lfbviwinvgcydgcpfezp.
-- Exact transactional probe executed successfully during the 2026-10-15 fast-track cycle.
-- Synthetic identities only; no email delivery. Nested exception rolls back fixtures;
-- the outer block verifies their absence. Any unexpected exception aborts the statement.
-- Scope: SQL role/claim simulation, not HTTP/Auth E2E or production verification.
-- Result: 12 own/cross tenant SELECT assertions, 6 anon permission denials,
-- fixture rollback verified. Metadata inspection queries are separate from this probe.
DO $qa$
DECLARE
 ua uuid:=gen_random_uuid(); ub uuid:=gen_random_uuid();
 oa uuid:=gen_random_uuid(); ob uuid:=gen_random_uuid();
 ia uuid:=gen_random_uuid(); ib uuid:=gen_random_uuid();
 sa uuid:=gen_random_uuid(); sb uuid:=gen_random_uuid();
 activity bigint;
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
  SELECT id INTO STRICT activity FROM public.learning_activity_catalog
    WHERE content_key='common-communication' AND active;
  INSERT INTO public.learning_practice_submissions
   (id,user_id,organization_id,activity_id,draft,self_scores,assistance,answers)
  VALUES
   (sa,ua,oa,activity,'QA tenant A communication scenario','{"communication":2,"documentation":3}'::jsonb,'guided','[]'::jsonb),
   (sb,ub,ob,activity,'QA tenant B communication scenario','{"communication":4,"documentation":2}'::jsonb,'guided','[]'::jsonb);
  INSERT INTO public.learning_evidence_history
   (submission_id,user_id,organization_id,activity_key,independent_key,kind,competency_scores,assistance,review_source)
  VALUES
   (sa,ua,oa,'common-communication','qa-tenant-a','deliverable','{"communication":2,"documentation":3}'::jsonb,'guided','self'),
   (sb,ub,ob,'common-communication','qa-tenant-b','deliverable','{"communication":4,"documentation":2}'::jsonb,'guided','self');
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
  SELECT count(*) INTO n FROM public.learning_practice_submissions WHERE id IN(sa,sb);
  IF n<>1 OR NOT EXISTS(SELECT FROM public.learning_practice_submissions WHERE id=sa) THEN RAISE EXCEPTION 'FAIL tenant A training submission isolation'; END IF;
  SELECT count(*) INTO n FROM public.learning_evidence_history WHERE submission_id IN(sa,sb);
  IF n<>1 OR NOT EXISTS(SELECT FROM public.learning_evidence_history WHERE submission_id=sa) THEN RAISE EXCEPTION 'FAIL tenant A training evidence isolation'; END IF;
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
  SELECT count(*) INTO n FROM public.learning_practice_submissions WHERE id IN(sa,sb);
  IF n<>1 OR NOT EXISTS(SELECT FROM public.learning_practice_submissions WHERE id=sb) THEN RAISE EXCEPTION 'FAIL tenant B training submission isolation'; END IF;
  SELECT count(*) INTO n FROM public.learning_evidence_history WHERE submission_id IN(sa,sb);
  IF n<>1 OR NOT EXISTS(SELECT FROM public.learning_evidence_history WHERE submission_id=sb) THEN RAISE EXCEPTION 'FAIL tenant B training evidence isolation'; END IF;
  PERFORM set_config('role','postgres',true);
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{"role":"anon"}',true);
  PERFORM set_config('role','anon',true);
  BEGIN PERFORM 1 FROM public.organizations WHERE id IN(oa,ob); RAISE EXCEPTION 'FAIL anon organizations allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM public.organization_memberships WHERE organization_id IN(oa,ob); RAISE EXCEPTION 'FAIL anon memberships allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM public.organization_invitations WHERE id IN(ia,ib); RAISE EXCEPTION 'FAIL anon invitations allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM public.profiles WHERE id IN(ua,ub); RAISE EXCEPTION 'FAIL anon profiles allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM public.learning_practice_submissions WHERE id IN(sa,sb); RAISE EXCEPTION 'FAIL anon submissions allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM public.learning_evidence_history WHERE submission_id IN(sa,sb); RAISE EXCEPTION 'FAIL anon evidence allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE EXCEPTION 'QA_FIXTURE_ROLLBACK_ONLY';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'QA_FIXTURE_ROLLBACK_ONLY' THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT FROM auth.users WHERE id IN(ua,ub))
 OR EXISTS(SELECT FROM public.organizations WHERE id IN(oa,ob))
 OR EXISTS(SELECT FROM public.organization_invitations WHERE id IN(ia,ib))
 OR EXISTS(SELECT FROM public.learning_practice_submissions WHERE id IN(sa,sb))
 OR EXISTS(SELECT FROM public.learning_evidence_history WHERE submission_id IN(sa,sb))
 THEN RAISE EXCEPTION 'FAIL fixture cleanup'; END IF;
END $qa$;
SELECT 'PASS: 12 own/cross tenant SELECT assertions, 6 anon permission denials, fixture rollback verified; SQL roles and claims only, not Auth E2E' AS result;
