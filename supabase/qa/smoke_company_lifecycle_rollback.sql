-- QA ONLY, run against garciloga-qa. Every fixture is rolled back on success or failure.
CREATE TEMP TABLE qa_lifecycle_results(name text,status text) ON COMMIT DROP;
DO $qa$
DECLARE
 owner_a uuid:=gen_random_uuid();owner_b uuid:=gen_random_uuid();manager_a uuid:=gen_random_uuid();
 learner_a uuid:=gen_random_uuid();inactive_a uuid:=gen_random_uuid();admin_a uuid:=gen_random_uuid();
 org_a uuid:=gen_random_uuid();org_b uuid:=gen_random_uuid();team_a uuid;blocked boolean;results text[]:='{}';n integer;
BEGIN
 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
  SELECT u,'qa-'||u||'@codezero.example.test',now(),'{}','{}' FROM unnest(ARRAY[owner_a,owner_b,manager_a,learner_a,inactive_a,admin_a]) u;
  INSERT INTO public.organizations(id,name) VALUES(org_a,'QA lifecycle A'),(org_b,'QA lifecycle B');
  INSERT INTO codezero_private.qa_organization_seat_limits(organization_id,max_seats) VALUES(org_a,10),(org_b,10);
  INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role,reports_to,active)
  VALUES(org_a,owner_a,'Owner','owner',null,true),(org_a,manager_a,'Manager','manager',owner_a,true),
   (org_a,learner_a,'Learner','learner',manager_a,true),(org_a,inactive_a,'Inactive','learner',owner_a,false),
   (org_a,admin_a,'Admin','admin',owner_a,true),(org_b,owner_b,'Other owner','owner',null,true),
   (org_b,learner_a,'Shared learner','learner',owner_b,true);
  INSERT INTO public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,recorded_by)
  VALUES(org_a,'QA-lifecycle-'||org_a,5,'enterprise',now()+interval '30 days',owner_a),
   (org_b,'QA-lifecycle-'||org_b,5,'enterprise',now()+interval '30 days',owner_b);
  PERFORM public.rebuild_organization_access(org_a);PERFORM public.rebuild_organization_access(org_b);
  team_a:=public.configure_company_team(org_a,owner_a,null,'Team',null,false,false,false);
  PERFORM public.configure_company_team(org_a,owner_a,team_a,null,manager_a,true,true,true);
  UPDATE public.organization_memberships SET can_brand=true WHERE organization_id=org_a AND user_id=manager_a;
  -- Authorization and rejected transitions must not mutate memberships.
  blocked:=false;BEGIN PERFORM public.change_company_member_state(org_a,owner_b,manager_a,'offboard','QA foreign',owner_a);
   EXCEPTION WHEN raise_exception THEN IF SQLERRM='FORBIDDEN' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL foreign owner';END IF;results:=array_append(results,'foreign owner rejected');
  blocked:=false;BEGIN PERFORM public.change_company_member_state(org_a,learner_a,manager_a,'offboard','QA learner',owner_a);
   EXCEPTION WHEN raise_exception THEN IF SQLERRM='FORBIDDEN' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL learner';END IF;results:=array_append(results,'learner cannot administer');
  blocked:=false;BEGIN PERFORM public.change_company_member_state(org_a,admin_a,owner_a,'offboard','QA owner guard',null);
   EXCEPTION WHEN raise_exception THEN IF SQLERRM='OWNER_ONLY' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL admin owner';END IF;results:=array_append(results,'admin cannot remove owner');
  blocked:=false;BEGIN PERFORM public.change_company_member_state(org_a,owner_a,owner_a,'offboard','QA last owner',manager_a);
   EXCEPTION WHEN raise_exception THEN IF SQLERRM='LAST_ACTIVE_OWNER' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL last owner';END IF;results:=array_append(results,'last owner preserved');
  blocked:=false;BEGIN PERFORM public.change_company_member_state(org_a,owner_a,manager_a,'offboard','QA replacement',null);
   EXCEPTION WHEN raise_exception THEN IF SQLERRM='REPLACEMENT_MANAGER_REQUIRED' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL replacement';END IF;results:=array_append(results,'manager replacement required');
  blocked:=false;BEGIN PERFORM public.change_company_member_state(org_a,owner_a,manager_a,'offboard','QA foreign replacement',owner_b);
   EXCEPTION WHEN raise_exception THEN IF SQLERRM='INVALID_MANAGER' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL foreign replacement';END IF;results:=array_append(results,'foreign replacement rejected');
  blocked:=false;BEGIN PERFORM public.change_company_member_state(org_a,owner_a,manager_a,'offboard','QA learner replacement',learner_a);
   EXCEPTION WHEN raise_exception THEN IF SQLERRM='INVALID_MANAGER' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL learner replacement';END IF;results:=array_append(results,'learner replacement rejected');
  PERFORM public.change_company_member_state(org_a,owner_a,manager_a,'offboard','QA resignation',owner_a);
  IF NOT EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org_a AND user_id=manager_a AND NOT active AND NOT can_brand)
   THEN RAISE EXCEPTION 'FAIL membership retention';END IF;results:=array_append(results,'offboard retains inactive membership');
  IF NOT EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org_a AND user_id=learner_a AND reports_to=owner_a)
   THEN RAISE EXCEPTION 'FAIL reassign';END IF;results:=array_append(results,'reports reassigned atomically');
  IF EXISTS(SELECT 1 FROM public.organization_team_members WHERE organization_id=org_a AND user_id=manager_a)
   OR EXISTS(SELECT 1 FROM public.organization_team_grants WHERE organization_id=org_a AND user_id=manager_a)
   OR EXISTS(SELECT 1 FROM codezero_private.organization_access WHERE organization_id=org_a AND viewer_id=manager_a)
   THEN RAISE EXCEPTION 'FAIL revoked access';END IF;results:=array_append(results,'team brand and hierarchy access revoked');
  IF NOT EXISTS(SELECT 1 FROM public.organization_audit_log WHERE organization_id=org_a AND target_id=manager_a AND action='member_offboard'
   AND metadata->>'reason'='QA resignation' AND jsonb_array_length(metadata->'previous_team_grants')=1)
   THEN RAISE EXCEPTION 'FAIL audit';END IF;results:=array_append(results,'audit preserves reason and former team grants');
  PERFORM set_config('request.jwt.claim.sub',manager_a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',manager_a,'role','authenticated')::text,true);
  PERFORM set_config('role','authenticated',true);
  SELECT count(*) INTO n FROM public.organization_memberships WHERE organization_id=org_a;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL offboarded RLS';END IF;
  PERFORM set_config('role','postgres',true);results:=array_append(results,'same JWT loses organization roster via RLS');
  blocked:=false;BEGIN PERFORM public.change_company_member_state(org_a,owner_a,manager_a,'offboard','QA replay',owner_a);
   EXCEPTION WHEN raise_exception THEN IF SQLERRM='MEMBER_STATE_CONFLICT' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL replay';END IF;results:=array_append(results,'repeated offboard does not duplicate events');
  PERFORM public.change_company_member_state(org_a,owner_a,manager_a,'reactivate','QA approved return',owner_a);
  IF NOT EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org_a AND user_id=manager_a AND active AND NOT can_brand)
   OR EXISTS(SELECT 1 FROM public.organization_team_grants WHERE organization_id=org_a AND user_id=manager_a)
   THEN RAISE EXCEPTION 'FAIL reactivation';END IF;results:=array_append(results,'reactivation does not resurrect old grants');
  IF public.company_seat_usage(org_a)<>4 THEN RAISE EXCEPTION 'FAIL seat count';END IF;results:=array_append(results,'reactivation consumes one seat');
  UPDATE public.organization_contracts SET seat_limit=4 WHERE organization_id=org_a;
  blocked:=false;BEGIN PERFORM public.change_company_member_state(org_a,owner_a,inactive_a,'reactivate','QA no seat',owner_a);
   EXCEPTION WHEN check_violation THEN IF SQLERRM='CONTRACT_SEAT_CAPACITY_EXCEEDED' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked OR EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org_a AND user_id=inactive_a AND active)
   THEN RAISE EXCEPTION 'FAIL capacity rollback';END IF;results:=array_append(results,'full contract rejects reactivation without writes');
  UPDATE public.organization_contracts SET active=false WHERE organization_id=org_a;
  blocked:=false;BEGIN PERFORM public.change_company_member_state(org_a,owner_a,inactive_a,'reactivate','QA expired',owner_a);
   EXCEPTION WHEN raise_exception THEN IF SQLERRM='NO_ACTIVE_CONTRACT' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL inactive contract';END IF;results:=array_append(results,'inactive contract rejects reactivation');
  PERFORM public.change_company_member_state(org_a,owner_a,learner_a,'offboard','QA shared employee',null);
  IF NOT EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org_b AND user_id=learner_a AND active)
   THEN RAISE EXCEPTION 'FAIL shared member isolation';END IF;results:=array_append(results,'offboard in A preserves same employee in B');
  IF has_function_privilege('authenticated','public.change_company_member_state(uuid,uuid,uuid,text,text,uuid)','EXECUTE')
   OR has_function_privilege('anon','public.change_company_member_state(uuid,uuid,uuid,text,text,uuid)','EXECUTE')
   OR NOT has_function_privilege('service_role','public.change_company_member_state(uuid,uuid,uuid,text,text,uuid)','EXECUTE')
   THEN RAISE EXCEPTION 'FAIL RPC grants';END IF;results:=array_append(results,'RPC callable only by service role');
  RAISE EXCEPTION 'QA_LIFECYCLE_FIXTURE_ROLLBACK';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'QA_LIFECYCLE_FIXTURE_ROLLBACK' THEN RAISE;END IF;
 END;
 IF EXISTS(SELECT 1 FROM auth.users WHERE id IN(owner_a,owner_b,manager_a,learner_a,inactive_a,admin_a))
 OR EXISTS(SELECT 1 FROM public.organizations WHERE id IN(org_a,org_b)) THEN RAISE EXCEPTION 'FIXTURE_LEAK';END IF;
 INSERT INTO qa_lifecycle_results SELECT unnest(results),'PASS';
 INSERT INTO qa_lifecycle_results VALUES('all synthetic fixtures rolled back','PASS');
END $qa$;
SELECT jsonb_agg(jsonb_build_object('scenario',name,'status',status)) as scenarios FROM qa_lifecycle_results;
