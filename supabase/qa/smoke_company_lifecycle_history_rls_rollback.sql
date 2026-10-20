-- QA ONLY: actual authenticated-role reads of administrative movement history.
CREATE TEMP TABLE qa_history_rls_results(name text,status text) ON COMMIT DROP;
DO $qa$
DECLARE
 owner_a uuid:=gen_random_uuid();owner_b uuid:=gen_random_uuid();admin_a uuid:=gen_random_uuid();learner uuid:=gen_random_uuid();
 org_a uuid:=gen_random_uuid();org_b uuid:=gen_random_uuid();event_a uuid:=gen_random_uuid();event_b uuid:=gen_random_uuid();
 n integer;results text[]:='{}';
BEGIN
 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
  SELECT u,'qa-'||u||'@codezero.example.test',now(),'{}','{}' FROM unnest(ARRAY[owner_a,owner_b,admin_a,learner]) u;
  INSERT INTO public.organizations(id,name) VALUES(org_a,'QA movement history A'),(org_b,'QA movement history B');
  INSERT INTO codezero_private.qa_organization_seat_limits(organization_id,max_seats) VALUES(org_a,5),(org_b,5);
  INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role,reports_to)
  VALUES(org_a,owner_a,'Owner A','owner',null),(org_a,admin_a,'Admin A','admin',owner_a),
   (org_a,learner,'Shared learner','learner',owner_a),(org_b,owner_b,'Owner B','owner',null),(org_b,learner,'Shared learner','learner',owner_b);
  PERFORM public.rebuild_organization_access(org_a);PERFORM public.rebuild_organization_access(org_b);
  INSERT INTO public.organization_audit_log(id,organization_id,actor_id,target_id,action,metadata)
  VALUES(event_a,org_a,owner_a,learner,'member_offboard','{"reason":"QA administrative reason A"}'),
   (event_b,org_b,owner_b,learner,'member_reactivate','{"reason":"QA private reason B"}');
  PERFORM set_config('request.jwt.claim.sub',owner_a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_a,'role','authenticated')::text,true);
  PERFORM set_config('role','authenticated',true);
  SELECT count(*) INTO n FROM public.organization_audit_log WHERE id IN(event_a,event_b);
  IF n<>1 OR NOT EXISTS(SELECT 1 FROM public.organization_audit_log WHERE id=event_a AND metadata->>'reason'='QA administrative reason A')
   THEN RAISE EXCEPTION 'OWNER_A_HISTORY_SCOPE';END IF;
  results:=array_append(results,'owner A reads its own audit reason');
  IF EXISTS(SELECT 1 FROM public.organization_audit_log WHERE id=event_b) THEN RAISE EXCEPTION 'CROSS_TENANT_HISTORY_LEAK';END IF;
  results:=array_append(results,'owner A cannot read B event by direct id');
  PERFORM set_config('role','postgres',true);
  PERFORM set_config('request.jwt.claim.sub',owner_b::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_b,'role','authenticated')::text,true);
  PERFORM set_config('role','authenticated',true);
  SELECT count(*) INTO n FROM public.organization_audit_log WHERE id IN(event_a,event_b);
  IF n<>1 OR NOT EXISTS(SELECT 1 FROM public.organization_audit_log WHERE id=event_b) THEN RAISE EXCEPTION 'OWNER_B_HISTORY_SCOPE';END IF;
  results:=array_append(results,'owner B reads only its own history');
  PERFORM set_config('role','postgres',true);
  PERFORM set_config('request.jwt.claim.sub',learner::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',learner,'role','authenticated')::text,true);
  PERFORM set_config('role','authenticated',true);
  SELECT count(*) INTO n FROM public.organization_audit_log WHERE id IN(event_a,event_b);
  IF n<>0 THEN RAISE EXCEPTION 'SHARED_LEARNER_ADMIN_HISTORY_LEAK';END IF;
  results:=array_append(results,'shared employee cannot read administrative reasons in either tenant');
  PERFORM set_config('role','postgres',true);
  PERFORM set_config('request.jwt.claim.sub',admin_a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_a,'role','authenticated')::text,true);
  PERFORM set_config('role','authenticated',true);
  SELECT count(*) INTO n FROM public.organization_audit_log WHERE id IN(event_a,event_b);
  IF n<>1 THEN RAISE EXCEPTION 'ADMIN_HISTORY_ACCESS';END IF;
  results:=array_append(results,'active organization admin can read own history');
  PERFORM set_config('role','postgres',true);
  PERFORM public.update_workspace_member(org_a,owner_a,admin_a,'admin',owner_a,false);
  PERFORM set_config('role','authenticated',true);
  SELECT count(*) INTO n FROM public.organization_audit_log WHERE id IN(event_a,event_b);
  IF n<>0 THEN RAISE EXCEPTION 'INACTIVE_ADMIN_HISTORY_LEAK';END IF;
  results:=array_append(results,'same admin claims lose history access after deactivation');
  PERFORM set_config('role','postgres',true);
  RAISE EXCEPTION 'QA_HISTORY_FIXTURE_ROLLBACK';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'QA_HISTORY_FIXTURE_ROLLBACK' THEN RAISE;END IF;END;
 IF EXISTS(SELECT 1 FROM auth.users WHERE id IN(owner_a,owner_b,admin_a,learner))
 OR EXISTS(SELECT 1 FROM public.organizations WHERE id IN(org_a,org_b)) THEN RAISE EXCEPTION 'FIXTURE_LEAK';END IF;
 INSERT INTO qa_history_rls_results SELECT unnest(results),'PASS';
 INSERT INTO qa_history_rls_results VALUES('all synthetic fixtures rolled back','PASS');
END $qa$;
SELECT jsonb_agg(jsonb_build_object('scenario',name,'status',status)) as scenarios FROM qa_history_rls_results;
