-- QA ONLY (project lfbviwinvgcydgcpfezp). No production, no email, no persistent fixtures.
-- Verifies real PostgreSQL RLS for learner, line manager, same-team peer, other tenant.
DO $qa$
DECLARE
  owner_a uuid:=gen_random_uuid();
  manager_a uuid:=gen_random_uuid();
  learner_a uuid:=gen_random_uuid();
  peer_a uuid:=gen_random_uuid();
  manager_b uuid:=gen_random_uuid();
  org_a uuid:=gen_random_uuid();
  org_b uuid:=gen_random_uuid();
  submission_a uuid:=gen_random_uuid();
  submission_b uuid:=gen_random_uuid();
  activity bigint;
  found_count integer;
BEGIN
  BEGIN
    INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
    VALUES(owner_a,'qa-'||owner_a||'@codezero.example.test',now(),'{}','{}'),
          (manager_a,'qa-'||manager_a||'@codezero.example.test',now(),'{}','{}'),
          (learner_a,'qa-'||learner_a||'@codezero.example.test',now(),'{}','{}'),
          (peer_a,'qa-'||peer_a||'@codezero.example.test',now(),'{}','{}'),
          (manager_b,'qa-'||manager_b||'@codezero.example.test',now(),'{}','{}');
    INSERT INTO public.organizations(id,name) VALUES(org_a,'QA RLS team A'),(org_b,'QA RLS team B');
    INSERT INTO codezero_private.qa_organization_seat_limits(organization_id,max_seats) VALUES(org_a,5),(org_b,5);
    INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role,reports_to)
    VALUES(org_a,owner_a,'QA owner A','owner',null),
          (org_a,manager_a,'QA manager A','manager',owner_a),
          (org_a,learner_a,'QA learner A','learner',manager_a),
          (org_a,peer_a,'QA peer A','learner',manager_a),
          (org_b,manager_b,'QA manager B','owner',null);
    PERFORM public.rebuild_organization_access(org_a);
    PERFORM public.rebuild_organization_access(org_b);
    SELECT id INTO STRICT activity FROM public.learning_activity_catalog WHERE content_key='common-communication' AND active;
    INSERT INTO public.learning_practice_submissions(id,user_id,organization_id,activity_id,draft,self_scores,assistance,answers)
    VALUES(submission_a,learner_a,org_a,activity,'QA team A practice evidence','{"communication":3,"documentation":3}'::jsonb,'guided','[]'::jsonb),
          (submission_b,manager_b,org_b,activity,'QA team B practice evidence','{"communication":2,"documentation":2}'::jsonb,'guided','[]'::jsonb);
    INSERT INTO public.learning_evidence_history(submission_id,user_id,organization_id,activity_key,independent_key,kind,competency_scores,assistance,review_source)
    VALUES(submission_a,learner_a,org_a,'common-communication','qa-a','deliverable','{"communication":3,"documentation":3}'::jsonb,'guided','self'),
          (submission_b,manager_b,org_b,'common-communication','qa-b','deliverable','{"communication":2,"documentation":2}'::jsonb,'guided','self');
    PERFORM set_config('request.jwt.claim.sub',manager_a::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',manager_a,'role','authenticated')::text,true);
    PERFORM set_config('role','authenticated',true);
    SELECT count(*) INTO found_count FROM public.learning_practice_submissions WHERE id IN(submission_a,submission_b);
    IF found_count<>1 OR NOT EXISTS(SELECT 1 FROM public.learning_practice_submissions WHERE id=submission_a) THEN RAISE EXCEPTION 'FAIL manager cannot see own subordinate or sees another tenant'; END IF;
    SELECT count(*) INTO found_count FROM public.learning_evidence_history WHERE submission_id IN(submission_a,submission_b);
    IF found_count<>1 OR NOT EXISTS(SELECT 1 FROM public.learning_evidence_history WHERE submission_id=submission_a) THEN RAISE EXCEPTION 'FAIL manager training evidence RLS'; END IF;
    PERFORM set_config('role','postgres',true);
    PERFORM set_config('request.jwt.claim.sub',learner_a::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',learner_a,'role','authenticated')::text,true);
    PERFORM set_config('role','authenticated',true);
    SELECT count(*) INTO found_count FROM public.learning_practice_submissions WHERE id IN(submission_a,submission_b);
    IF found_count<>1 OR NOT EXISTS(SELECT 1 FROM public.learning_practice_submissions WHERE id=submission_a) THEN RAISE EXCEPTION 'FAIL learner own evidence'; END IF;
    SELECT count(*) INTO found_count FROM public.learning_evidence_history WHERE submission_id IN(submission_a,submission_b);
    IF found_count<>1 OR NOT EXISTS(SELECT 1 FROM public.learning_evidence_history WHERE submission_id=submission_a) THEN RAISE EXCEPTION 'FAIL learner own reviewed evidence'; END IF;
    PERFORM set_config('role','postgres',true);
    PERFORM set_config('request.jwt.claim.sub',peer_a::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',peer_a,'role','authenticated')::text,true);
    PERFORM set_config('role','authenticated',true);
    SELECT count(*) INTO found_count FROM public.learning_practice_submissions WHERE id IN(submission_a,submission_b);
    IF found_count<>0 THEN RAISE EXCEPTION 'FAIL peer can see private learner submission'; END IF;
    SELECT count(*) INTO found_count FROM public.learning_evidence_history WHERE submission_id IN(submission_a,submission_b);
    IF found_count<>0 THEN RAISE EXCEPTION 'FAIL peer can see private learner feedback'; END IF;
    PERFORM set_config('role','postgres',true);
    PERFORM set_config('request.jwt.claim.sub',manager_b::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',manager_b,'role','authenticated')::text,true);
    PERFORM set_config('role','authenticated',true);
    SELECT count(*) INTO found_count FROM public.learning_practice_submissions WHERE id IN(submission_a,submission_b);
    IF found_count<>1 OR NOT EXISTS(SELECT 1 FROM public.learning_practice_submissions WHERE id=submission_b) THEN RAISE EXCEPTION 'FAIL cross-tenant manager submissions'; END IF;
    SELECT count(*) INTO found_count FROM public.learning_evidence_history WHERE submission_id IN(submission_a,submission_b);
    IF found_count<>1 OR NOT EXISTS(SELECT 1 FROM public.learning_evidence_history WHERE submission_id=submission_b) THEN RAISE EXCEPTION 'FAIL cross-tenant manager evidence'; END IF;
    -- Offboarding invariant: direct reports are reassigned before revoking manager access.
    PERFORM set_config('role','postgres',true);
    UPDATE public.organization_memberships SET reports_to=owner_a
      WHERE organization_id=org_a AND user_id IN (learner_a,peer_a);
    UPDATE public.organization_memberships SET active=false
      WHERE organization_id=org_a AND user_id=manager_a;
    PERFORM public.rebuild_organization_access(org_a);
    PERFORM set_config('request.jwt.claim.sub',manager_a::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',manager_a,'role','authenticated')::text,true);
    PERFORM set_config('role','authenticated',true);
    SELECT count(*) INTO found_count FROM public.learning_practice_submissions WHERE id=submission_a;
    IF found_count<>0 THEN RAISE EXCEPTION 'FAIL offboarded manager retains submissions'; END IF;
    SELECT count(*) INTO found_count FROM public.learning_evidence_history WHERE submission_id=submission_a;
    IF found_count<>0 THEN RAISE EXCEPTION 'FAIL offboarded manager retains evidence'; END IF;
    PERFORM set_config('role','postgres',true);
    PERFORM set_config('request.jwt.claim.sub',learner_a::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',learner_a,'role','authenticated')::text,true);
    PERFORM set_config('role','authenticated',true);
    SELECT count(*) INTO found_count FROM public.learning_practice_submissions WHERE id=submission_a;
    IF found_count<>1 THEN RAISE EXCEPTION 'FAIL learner lost own submissions'; END IF;
    PERFORM set_config('role','postgres',true);
    RAISE EXCEPTION 'QA_TEAM_RLS_ROLLBACK_ONLY';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'QA_TEAM_RLS_ROLLBACK_ONLY' THEN RAISE; END IF;
  END;
  IF EXISTS(SELECT 1 FROM auth.users WHERE id IN(owner_a,manager_a,learner_a,peer_a,manager_b))
  OR EXISTS(SELECT 1 FROM public.learning_practice_submissions WHERE id IN(submission_a,submission_b))
  OR EXISTS(SELECT 1 FROM public.organizations WHERE id IN(org_a,org_b))
  THEN RAISE EXCEPTION 'FAIL RLS fixture rollback'; END IF;
END $qa$;
SELECT 'PASS: 11 real PostgreSQL team-level RLS/revocation reads, peer and cross-tenant denial, complete fixture rollback' AS result;