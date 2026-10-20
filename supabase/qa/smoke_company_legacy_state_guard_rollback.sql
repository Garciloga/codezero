-- QA ONLY: direct RPC guards, independent of HTTP preflight.
CREATE TEMP TABLE qa_legacy_guard_results(name text,status text) ON COMMIT DROP;
DO $qa$
DECLARE owner_id uuid:=gen_random_uuid();target uuid:=gen_random_uuid();org uuid:=gen_random_uuid();blocked boolean;results text[]:='{}';
BEGIN
 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
  SELECT u,'qa-'||u||'@codezero.example.test',now(),'{}','{}' FROM unnest(ARRAY[owner_id,target]) u;
  INSERT INTO public.organizations(id,name) VALUES(org,'QA legacy state guard');
  INSERT INTO codezero_private.qa_organization_seat_limits(organization_id,max_seats) VALUES(org,5);
  INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role,reports_to)
  VALUES(org,owner_id,'Owner','owner',null),(org,target,'Employee','learner',owner_id);
  PERFORM public.rebuild_organization_access(org);
  blocked:=false;BEGIN PERFORM public.update_workspace_member_details(org,owner_id,target,'learner',owner_id,false,'Engineer');
   EXCEPTION WHEN raise_exception THEN IF SQLERRM='MEMBER_LIFECYCLE_REQUIRED' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked OR NOT EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org AND user_id=target AND active)
   THEN RAISE EXCEPTION 'LEGACY_DEACTIVATION_BYPASS';END IF;
  results:=array_append(results,'direct legacy RPC cannot deactivate');
  PERFORM public.update_workspace_member_details(org,owner_id,target,'supervisor',owner_id,true,' Engineer ');
  IF NOT EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org AND user_id=target AND active AND role='supervisor' AND job_title='Engineer')
   THEN RAISE EXCEPTION 'ROLE_SAVE_REGRESSION';END IF;
  results:=array_append(results,'active role and job title editing remain supported');
  PERFORM public.update_workspace_member(org,owner_id,target,'supervisor',owner_id,false);
  blocked:=false;BEGIN PERFORM public.update_workspace_member_details(org,owner_id,target,'supervisor',owner_id,true,'Engineer');
   EXCEPTION WHEN raise_exception THEN IF SQLERRM='MEMBER_LIFECYCLE_REQUIRED' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked OR EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org AND user_id=target AND active)
   THEN RAISE EXCEPTION 'LEGACY_REACTIVATION_BYPASS';END IF;
  results:=array_append(results,'direct legacy RPC cannot reactivate or bypass a committed offboard');
  PERFORM public.update_workspace_member_details(org,owner_id,target,'learner',owner_id,false,'Analyst');
  IF NOT EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org AND user_id=target AND NOT active AND role='learner' AND job_title='Analyst')
   THEN RAISE EXCEPTION 'INACTIVE_ROLE_SAVE_REGRESSION';END IF;
  results:=array_append(results,'inactive role edit cannot implicitly restore access');
  blocked:=false;BEGIN PERFORM public.update_workspace_member_details(org,target,owner_id,'owner',null,true,'Injected');
   EXCEPTION WHEN raise_exception THEN IF SQLERRM='FORBIDDEN' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked THEN RAISE EXCEPTION 'UNAUTHORIZED_DETAILS_WRITE';END IF;
  results:=array_append(results,'inactive employee cannot edit another member');
  IF has_function_privilege('authenticated','public.update_workspace_member_details(uuid,uuid,uuid,text,uuid,boolean,text)','EXECUTE')
   OR has_function_privilege('anon','public.update_workspace_member_details(uuid,uuid,uuid,text,uuid,boolean,text)','EXECUTE')
   THEN RAISE EXCEPTION 'RPC_PRIVILEGE_REGRESSION';END IF;
  results:=array_append(results,'public RPC execute grants remain revoked');
  RAISE EXCEPTION 'QA_LEGACY_GUARD_ROLLBACK';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'QA_LEGACY_GUARD_ROLLBACK' THEN RAISE;END IF;END;
 IF EXISTS(SELECT 1 FROM auth.users WHERE id IN(owner_id,target)) OR EXISTS(SELECT 1 FROM public.organizations WHERE id=org) THEN RAISE EXCEPTION 'FIXTURE_LEAK';END IF;
 INSERT INTO qa_legacy_guard_results SELECT unnest(results),'PASS';
 INSERT INTO qa_legacy_guard_results VALUES('all fixtures rolled back','PASS');
END $qa$;
SELECT jsonb_agg(jsonb_build_object('scenario',name,'status',status)) as scenarios FROM qa_legacy_guard_results;
