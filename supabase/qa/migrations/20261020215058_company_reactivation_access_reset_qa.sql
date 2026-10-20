-- QA ONLY: reset legacy inactive access before reactivation; retain its snapshot in audit.
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE name='qa_company_service_rpcs_isolated_20261015')
 OR to_regprocedure('public.change_company_member_state(uuid,uuid,uuid,text,text,uuid)') IS NULL
 THEN RAISE EXCEPTION 'COMPANY_QA_ONLY_FOUNDATION_REQUIRED' USING ERRCODE='42501';END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.change_company_member_state(
 p_org uuid,p_actor uuid,p_target uuid,p_action text,p_reason text,p_manager uuid DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE target public.organization_memberships;actor_role text;details jsonb;direct_reports integer;
BEGIN
 PERFORM 1 FROM public.organizations WHERE id=p_org AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ORGANIZATION_UNAVAILABLE';END IF;
 SELECT m.role INTO actor_role FROM public.organization_memberships m JOIN public.profiles p ON p.id=m.user_id
 WHERE m.organization_id=p_org AND m.user_id=p_actor AND m.active AND p.status='active';
 IF actor_role IS NULL OR actor_role NOT IN ('owner','admin') THEN RAISE EXCEPTION 'FORBIDDEN';END IF;
 IF p_action IS NULL OR p_action NOT IN ('offboard','reactivate') OR p_reason IS NULL
 OR length(trim(p_reason)) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'INVALID_LIFECYCLE_INPUT';END IF;
 SELECT * INTO target FROM public.organization_memberships WHERE organization_id=p_org AND user_id=p_target FOR UPDATE;
 IF target.user_id IS NULL THEN RAISE EXCEPTION 'UNKNOWN_MEMBER';END IF;
 IF target.role='owner' AND actor_role<>'owner' THEN RAISE EXCEPTION 'OWNER_ONLY';END IF;
 IF (p_action='offboard' AND NOT target.active) OR (p_action='reactivate' AND target.active)
 THEN RAISE EXCEPTION 'MEMBER_STATE_CONFLICT';END IF;
 IF p_manager IS NOT NULL AND (p_manager=p_target OR NOT EXISTS(
  SELECT 1 FROM public.organization_memberships m JOIN public.profiles p ON p.id=m.user_id
  WHERE m.organization_id=p_org AND m.user_id=p_manager AND m.active AND m.role<>'learner' AND p.status='active'
 )) THEN RAISE EXCEPTION 'INVALID_MANAGER';END IF;
 IF p_action='offboard' THEN
  IF target.role='owner' AND NOT EXISTS(SELECT 1 FROM public.organization_memberships m JOIN public.profiles p ON p.id=m.user_id
   WHERE m.organization_id=p_org AND m.user_id<>p_target AND m.active AND m.role='owner' AND p.status='active')
  THEN RAISE EXCEPTION 'LAST_ACTIVE_OWNER';END IF;
  SELECT count(*) INTO direct_reports FROM public.organization_memberships WHERE organization_id=p_org AND reports_to=p_target;
  IF direct_reports>0 AND p_manager IS NULL THEN RAISE EXCEPTION 'REPLACEMENT_MANAGER_REQUIRED';END IF;
  -- Preserve prior assignments in the audit record before revoking their current grants.
  details:=jsonb_build_object('reason',trim(p_reason),'previous_role',target.role,'previous_manager',target.reports_to,
   'previous_can_brand',target.can_brand,'replacement_manager',p_manager,'reassigned_reports',
   coalesce((SELECT jsonb_agg(user_id) FROM public.organization_memberships WHERE organization_id=p_org AND reports_to=p_target),'[]'::jsonb),
   'previous_team_memberships',coalesce((SELECT jsonb_agg(team_id) FROM public.organization_team_members WHERE organization_id=p_org AND user_id=p_target),'[]'::jsonb),
   'previous_team_grants',coalesce((SELECT jsonb_agg(jsonb_build_object('team_id',team_id,'can_view',can_view,'can_invite',can_invite))
    FROM public.organization_team_grants WHERE organization_id=p_org AND user_id=p_target),'[]'::jsonb));
  UPDATE public.organization_memberships SET reports_to=p_manager WHERE organization_id=p_org AND reports_to=p_target;
  DELETE FROM public.organization_team_grants WHERE organization_id=p_org AND user_id=p_target;
  DELETE FROM public.organization_team_members WHERE organization_id=p_org AND user_id=p_target;
  UPDATE public.organization_memberships SET can_brand=false WHERE organization_id=p_org AND user_id=p_target;
  PERFORM public.update_workspace_member(p_org,p_actor,p_target,target.role,target.reports_to,false);
 ELSE
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_target AND status='active') THEN RAISE EXCEPTION 'MEMBER_PROFILE_INACTIVE';END IF;
  IF NOT EXISTS(SELECT 1 FROM public.organization_contracts WHERE organization_id=p_org AND active AND valid_until>now())
   THEN RAISE EXCEPTION 'NO_ACTIVE_CONTRACT';END IF;
  -- Legacy inactive records may still carry team or branding grants. Preserve their
  -- history, but require explicit new assignments after every authorized return.
  details:=jsonb_build_object('reason',trim(p_reason),'role',target.role,'manager',p_manager,
   'previous_can_brand',target.can_brand,
   'previous_team_memberships',coalesce((SELECT jsonb_agg(team_id) FROM public.organization_team_members WHERE organization_id=p_org AND user_id=p_target),'[]'::jsonb),
   'previous_team_grants',coalesce((SELECT jsonb_agg(jsonb_build_object('team_id',team_id,'can_view',can_view,'can_invite',can_invite))
    FROM public.organization_team_grants WHERE organization_id=p_org AND user_id=p_target),'[]'::jsonb));
  DELETE FROM public.organization_team_grants WHERE organization_id=p_org AND user_id=p_target;
  DELETE FROM public.organization_team_members WHERE organization_id=p_org AND user_id=p_target;
  UPDATE public.organization_memberships SET can_brand=false WHERE organization_id=p_org AND user_id=p_target;
  -- The existing capacity trigger remains authoritative. Failure rolls back cleanup.
  PERFORM public.update_workspace_member(p_org,p_actor,p_target,target.role,p_manager,true);
 END IF;
 INSERT INTO public.organization_audit_log(organization_id,actor_id,target_id,action,metadata)
 VALUES(p_org,p_actor,p_target,'member_'||p_action,details);
END $$;
REVOKE ALL ON FUNCTION public.change_company_member_state(uuid,uuid,uuid,text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.change_company_member_state(uuid,uuid,uuid,text,text,uuid) TO service_role;
