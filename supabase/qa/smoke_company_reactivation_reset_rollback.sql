-- QA ONLY: regression for legacy inactive memberships, with complete fixture rollback.
CREATE TEMP TABLE qa_reactivation_reset_results(name text,status text) ON COMMIT DROP;
DO $qa$
DECLARE
 owner_a uuid:=gen_random_uuid();owner_b uuid:=gen_random_uuid();target uuid:=gen_random_uuid();
 org_a uuid:=gen_random_uuid();org_b uuid:=gen_random_uuid();team_a uuid;team_b uuid;results text[]:='{}';blocked boolean;
BEGIN
 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
  SELECT u,'qa-'||u||'@codezero.example.test',now(),'{}','{}' FROM unnest(ARRAY[owner_a,owner_b,target]) u;
  INSERT INTO public.organizations(id,name) VALUES(org_a,'QA legacy reset A'),(org_b,'QA legacy reset B');
  INSERT INTO codezero_private.qa_organization_seat_limits(organization_id,max_seats) VALUES(org_a,5),(org_b,5);
  INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role,reports_to)
  VALUES(org_a,owner_a,'Owner A','owner',null),(org_b,owner_b,'Owner B','owner',null),
   (org_a,target,'Shared employee','supervisor',owner_a),(org_b,target,'Shared employee','supervisor',owner_b);
  INSERT INTO public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,recorded_by)
  VALUES(org_a,'QA-reset-'||org_a,3,'enterprise',now()+interval '30 days',owner_a),
   (org_b,'QA-reset-'||org_b,3,'enterprise',now()+interval '30 days',owner_b);
  PERFORM public.rebuild_organization_access(org_a);PERFORM public.rebuild_organization_access(org_b);
  team_a:=public.configure_company_team(org_a,owner_a,null,'Team A',null,false,false,false);
  team_b:=public.configure_company_team(org_b,owner_b,null,'Team B',null,false,false,false);
  PERFORM public.configure_company_team(org_a,owner_a,team_a,null,target,true,true,true);
  PERFORM public.configure_company_team(org_b,owner_b,team_b,null,target,true,true,true);
  UPDATE public.organization_memberships SET can_brand=true WHERE user_id=target AND organization_id IN(org_a,org_b);
  -- Existing legacy deactivation deliberately retains old team data, reproducing the defect.
  PERFORM public.update_workspace_member(org_a,owner_a,target,'supervisor',owner_a,false);
  IF NOT EXISTS(SELECT 1 FROM public.organization_team_grants WHERE organization_id=org_a AND user_id=target AND can_invite)
   THEN RAISE EXCEPTION 'LEGACY_FIXTURE_NOT_REPRODUCED';END IF;
  results:=array_append(results,'legacy inactive permissions reproduced');
  PERFORM public.change_company_member_state(org_a,owner_a,target,'reactivate','QA explicit return',owner_a);
  IF EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org_a AND user_id=target AND can_brand)
   THEN RAISE EXCEPTION 'LEGACY_BRAND_PERMISSION_RESURRECTED';END IF;
  results:=array_append(results,'legacy brand permission not resurrected');
  IF EXISTS(SELECT 1 FROM public.organization_team_grants WHERE organization_id=org_a AND user_id=target)
   THEN RAISE EXCEPTION 'LEGACY_TEAM_GRANTS_RESURRECTED';END IF;
  results:=array_append(results,'legacy view and invite grants not resurrected');
  IF EXISTS(SELECT 1 FROM public.organization_team_members WHERE organization_id=org_a AND user_id=target)
   THEN RAISE EXCEPTION 'LEGACY_TEAM_MEMBERSHIP_RESURRECTED';END IF;
  results:=array_append(results,'legacy team membership not restored without assignment');
  IF NOT EXISTS(SELECT 1 FROM public.organization_audit_log WHERE organization_id=org_a AND target_id=target AND action='member_reactivate'
   AND metadata->'previous_can_brand'='true'::jsonb AND jsonb_array_length(metadata->'previous_team_grants')=1
   AND jsonb_array_length(metadata->'previous_team_memberships')=1)
   THEN RAISE EXCEPTION 'LEGACY_ACCESS_HISTORY_LOST';END IF;
  results:=array_append(results,'previous access retained in reactivation audit');
  IF NOT EXISTS(SELECT 1 FROM public.organization_team_grants WHERE organization_id=org_b AND user_id=target AND can_view AND can_invite)
   OR NOT EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org_b AND user_id=target AND active AND can_brand)
   THEN RAISE EXCEPTION 'OTHER_TENANT_ACCESS_CHANGED';END IF;
  results:=array_append(results,'same employee permissions in B unchanged');
  IF NOT EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org_a AND user_id=target AND active AND role='supervisor' AND reports_to=owner_a)
   THEN RAISE EXCEPTION 'MEMBERSHIP_ROLE_OR_MANAGER_CHANGED';END IF;
  results:=array_append(results,'approved role and manager preserved');
  -- If capacity fails, the cleanup and audit must roll back atomically as well.
  PERFORM public.configure_company_team(org_a,owner_a,team_a,null,target,true,true,true);
  UPDATE public.organization_memberships SET can_brand=true WHERE organization_id=org_a AND user_id=target;
  PERFORM public.update_workspace_member(org_a,owner_a,target,'supervisor',owner_a,false);
  UPDATE public.organization_contracts SET seat_limit=1 WHERE organization_id=org_a;
  blocked:=false;BEGIN PERFORM public.change_company_member_state(org_a,owner_a,target,'reactivate','QA no seat',owner_a);
   EXCEPTION WHEN check_violation THEN IF SQLERRM='CONTRACT_SEAT_CAPACITY_EXCEEDED' THEN blocked:=true;ELSE RAISE;END IF;END;
  IF NOT blocked OR NOT EXISTS(SELECT 1 FROM public.organization_team_grants WHERE organization_id=org_a AND user_id=target AND can_invite)
   OR NOT EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org_a AND user_id=target AND NOT active AND can_brand)
   OR (SELECT count(*) FROM public.organization_audit_log WHERE organization_id=org_a AND target_id=target AND action='member_reactivate')<>1
   THEN RAISE EXCEPTION 'FAILED_REACTIVATION_NOT_ATOMIC';END IF;
  results:=array_append(results,'failed reactivation preserves prior inactive state and adds no audit');
  RAISE EXCEPTION 'QA_RESET_ROLLBACK';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'QA_RESET_ROLLBACK' THEN RAISE;END IF;END;
 IF EXISTS(SELECT 1 FROM auth.users WHERE id IN(owner_a,owner_b,target)) OR EXISTS(SELECT 1 FROM public.organizations WHERE id IN(org_a,org_b))
  THEN RAISE EXCEPTION 'FIXTURE_LEAK';END IF;
 INSERT INTO qa_reactivation_reset_results SELECT unnest(results),'PASS';
 INSERT INTO qa_reactivation_reset_results VALUES('all synthetic fixtures rolled back','PASS');
END $qa$;
SELECT jsonb_agg(jsonb_build_object('scenario',name,'status',status)) as scenarios FROM qa_reactivation_reset_results;
