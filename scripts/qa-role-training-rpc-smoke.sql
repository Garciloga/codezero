-- QA only: execute on Supabase project lfbviwinvgcydgcpfezp.
-- Synthetic users/orgs are rolled back by a nested exception; no email or billing.
-- Verifies real PostgreSQL RPC contracts, not HTTP, browser, or GoTrue.
DO $qa$
DECLARE
 owner_a uuid:=gen_random_uuid(); owner_b uuid:=gen_random_uuid(); manager_a uuid:=gen_random_uuid(); learner uuid:=gen_random_uuid(); peer_a uuid:=gen_random_uuid();
 org_a uuid:=gen_random_uuid(); org_b uuid:=gen_random_uuid();
 request_id uuid:=gen_random_uuid(); activity bigint; result_id uuid; vote_id uuid;
 base_draft text:=repeat('Evidence-based learner scenario for the practice assignment. ',4);
 rubric jsonb:='{"communication":3,"documentation":4}'::jsonb;
 n integer; denied boolean;
BEGIN
 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
  VALUES(owner_a,'qa-'||owner_a||'@codezero.example.test',now(),'{}','{}'),
        (manager_a,'qa-'||manager_a||'@codezero.example.test',now(),'{}','{}'),
        (peer_a,'qa-'||peer_a||'@codezero.example.test',now(),'{}','{}'),
        (owner_b,'qa-'||owner_b||'@codezero.example.test',now(),'{}','{}'),
        (learner,'qa-'||learner||'@codezero.example.test',now(),'{}','{}');
  INSERT INTO public.organizations(id,name) VALUES(org_a,'QA RPC tenant A'),(org_b,'QA RPC tenant B');
  INSERT INTO codezero_private.qa_organization_seat_limits(organization_id,max_seats) VALUES(org_a,5),(org_b,5);
  INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role,reports_to)
   VALUES(org_a,owner_a,'QA Owner A','owner',null),(org_a,manager_a,'QA Manager A','manager',owner_a),
   (org_a,learner,'QA Learner A','learner',manager_a),(org_a,peer_a,'QA Peer A','learner',manager_a),
   (org_b,owner_b,'QA Owner B','owner',null);
  PERFORM public.rebuild_organization_access(org_a);
  PERFORM public.rebuild_organization_access(org_b);
  SELECT id INTO STRICT activity FROM public.learning_activity_catalog WHERE content_key='common-communication' AND active;
  PERFORM public.assign_training_reinforcement(org_a,manager_a,learner,ARRAY[activity],now()+interval '3 days','{"profile_version":1}'::jsonb);
  SELECT count(*) INTO n FROM public.learning_assignments WHERE organization_id=org_a AND user_id=learner AND activity_id=activity AND reinforcement_before IS NOT NULL;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL reinforcement not assigned'; END IF;
  denied:=false;
  BEGIN
   PERFORM public.assign_training_reinforcement(org_a,owner_b,learner,ARRAY[activity],now()+interval '3 days','{}'::jsonb);
  EXCEPTION WHEN raise_exception THEN IF SQLERRM='FORBIDDEN' THEN denied:=true; ELSE RAISE; END IF; END;
  IF NOT denied THEN RAISE EXCEPTION 'FAIL cross-tenant reinforcement accepted'; END IF;

  denied:=false;
  BEGIN
   PERFORM public.assign_training_reinforcement(org_a,peer_a,learner,ARRAY[activity],now()+interval '3 days','{}'::jsonb);
  EXCEPTION WHEN raise_exception THEN IF SQLERRM='FORBIDDEN' THEN denied:=true; ELSE RAISE; END IF; END;
  IF NOT denied THEN RAISE EXCEPTION 'FAIL peer could assign training'; END IF;
  result_id:=public.submit_training_practice(learner,activity,request_id,org_a,base_draft,rubric,'guided','[]'::jsonb,'[]'::jsonb,null);
  IF result_id<>request_id THEN RAISE EXCEPTION 'FAIL initial submit'; END IF;
  result_id:=public.submit_training_practice(learner,activity,request_id,org_a,base_draft,rubric,'guided','[]'::jsonb,'[]'::jsonb,null);
  IF result_id<>request_id THEN RAISE EXCEPTION 'FAIL idempotent replay'; END IF;
  SELECT count(*) INTO n FROM public.learning_practice_submissions WHERE id=request_id;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL duplicate submissions'; END IF;
  SELECT count(*) INTO n FROM public.learning_evidence_history WHERE submission_id=request_id AND review_source='self';
  IF n<>1 THEN RAISE EXCEPTION 'FAIL duplicate self evidence'; END IF;
  denied:=false;
  BEGIN
   PERFORM public.submit_training_practice(learner,activity,request_id,org_a,base_draft||' changed',rubric,'guided','[]'::jsonb,'[]'::jsonb,null);
  EXCEPTION WHEN raise_exception THEN IF SQLERRM='REQUEST_CONFLICT' THEN denied:=true; ELSE RAISE; END IF; END;
  IF NOT denied THEN RAISE EXCEPTION 'FAIL mutation of replayed request'; END IF;
  denied:=false;
  BEGIN
   PERFORM public.submit_training_practice(owner_b,activity,gen_random_uuid(),org_a,base_draft,rubric,'guided','[]'::jsonb,'[]'::jsonb,null);
  EXCEPTION WHEN raise_exception THEN IF SQLERRM='FORBIDDEN' THEN denied:=true; ELSE RAISE; END IF; END;
  IF NOT denied THEN RAISE EXCEPTION 'FAIL cross-tenant learner submit'; END IF;
  denied:=false;
  BEGIN
   PERFORM public.review_training_practice(owner_b,request_id,rubric,repeat('This feedback is detailed and objectively supported. ',2),'{}'::text[],null,'independent',null,'approve');
  EXCEPTION WHEN raise_exception THEN IF SQLERRM IN ('FORBIDDEN','SELF_REVIEW_FORBIDDEN') THEN denied:=true; ELSE RAISE; END IF; END;
  IF NOT denied THEN RAISE EXCEPTION 'FAIL cross-tenant review allowed'; END IF;

  denied:=false;
  BEGIN
   PERFORM public.review_training_practice(peer_a,request_id,rubric,repeat('Peer should not have review permissions. ',3),'{}'::text[],null,'independent',null,'approve');
  EXCEPTION WHEN raise_exception THEN IF SQLERRM='FORBIDDEN' THEN denied:=true; ELSE RAISE; END IF; END;
  IF NOT denied THEN RAISE EXCEPTION 'FAIL peer could review subordinate without role'; END IF;
  denied:=false;
  BEGIN
   PERFORM public.review_training_practice(learner,request_id,rubric,repeat('Self review must be forbidden. ',3),'{}'::text[],null,'independent',null,'approve');
  EXCEPTION WHEN raise_exception THEN IF SQLERRM='SELF_REVIEW_FORBIDDEN' THEN denied:=true; ELSE RAISE; END IF; END;
  IF NOT denied THEN RAISE EXCEPTION 'FAIL learner could self-review'; END IF;
  vote_id:=public.review_training_practice(manager_a,request_id,rubric,repeat('Evidence-based feedback for the practice with reproducible steps. ',2),'{}'::text[],null,'independent',null,'approve');
  IF vote_id IS NULL THEN RAISE EXCEPTION 'FAIL manager review'; END IF;
  SELECT count(*) INTO n FROM public.learning_evidence_history WHERE submission_id=request_id AND reviewed_by=manager_a AND review_source='manager';
  IF n<>1 THEN RAISE EXCEPTION 'FAIL review evidence'; END IF;

  denied:=false;
  BEGIN
   PERFORM public.complete_training_reinforcement(peer_a,org_a,learner,activity,'{}'::jsonb);
  EXCEPTION WHEN raise_exception THEN IF SQLERRM='FORBIDDEN' THEN denied:=true; ELSE RAISE; END IF; END;
  IF NOT denied THEN RAISE EXCEPTION 'FAIL peer could close reinforcement snapshot'; END IF;
  denied:=false;
  BEGIN
   PERFORM public.complete_training_reinforcement(owner_b,org_a,learner,activity,'{}'::jsonb);
  EXCEPTION WHEN raise_exception THEN IF SQLERRM='FORBIDDEN' THEN denied:=true; ELSE RAISE; END IF; END;
  IF NOT denied THEN RAISE EXCEPTION 'FAIL other tenant could close reinforcement snapshot'; END IF;
  PERFORM public.complete_training_reinforcement(manager_a,org_a,learner,activity,'{"profile_version":1,"competencies":[]}'::jsonb);
  SELECT count(*) INTO n FROM public.learning_assignments WHERE organization_id=org_a AND user_id=learner AND activity_id=activity AND reinforcement_after IS NOT NULL;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL reinforcement snapshot'; END IF;
  RAISE EXCEPTION 'QA_RPC_FIXTURE_ROLLBACK_ONLY';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'QA_RPC_FIXTURE_ROLLBACK_ONLY' THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT FROM auth.users WHERE id IN(owner_a,owner_b,manager_a,peer_a,learner))
 OR EXISTS(SELECT FROM public.organizations WHERE id IN(org_a,org_b))
 OR EXISTS(SELECT FROM public.learning_practice_submissions WHERE id=request_id)
 THEN RAISE EXCEPTION 'FAIL QA RPC fixture cleanup'; END IF;
END $qa$;
SELECT 'PASS: assignment, cross-tenant denials, submit/replay, conflict, manager review, snapshot and rollback (synthetic SQL)' AS result;