-- QA ONLY: serialize legacy profile edits with the audited lifecycle RPC.
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE name='company_member_lifecycle_qa')
 OR to_regprocedure('public.update_workspace_member_details(uuid,uuid,uuid,text,uuid,boolean,text)') IS NULL
 THEN RAISE EXCEPTION 'COMPANY_QA_ONLY_FOUNDATION_REQUIRED' USING ERRCODE='42501';END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.update_workspace_member_details(p_org uuid,p_actor uuid,p_target uuid,p_role text,p_reports uuid,p_active boolean,p_job_title text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE current_active boolean;
BEGIN
 -- Same organization lock as change_company_member_state: a concurrent role save
 -- cannot restore a membership that has just been offboarded by another request.
 PERFORM 1 FROM public.organizations WHERE id=p_org AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ORGANIZATION_UNAVAILABLE';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.organization_memberships m JOIN public.profiles p ON p.id=m.user_id
  WHERE m.organization_id=p_org AND m.user_id=p_actor AND m.active AND m.role IN ('owner','admin') AND p.status='active')
 THEN RAISE EXCEPTION 'FORBIDDEN';END IF;
 SELECT active INTO current_active FROM public.organization_memberships WHERE organization_id=p_org AND user_id=p_target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'UNKNOWN_MEMBER';END IF;
 IF p_active IS DISTINCT FROM current_active THEN RAISE EXCEPTION 'MEMBER_LIFECYCLE_REQUIRED';END IF;
 PERFORM public.update_workspace_member(p_org,p_actor,p_target,p_role,p_reports,p_active);
 UPDATE public.organization_memberships SET job_title=nullif(trim(p_job_title),'') WHERE organization_id=p_org AND user_id=p_target;
 INSERT INTO public.organization_audit_log(organization_id,actor_id,target_id,action) VALUES(p_org,p_actor,p_target,'job_title_updated');
END $$;
REVOKE ALL ON FUNCTION public.update_workspace_member_details(uuid,uuid,uuid,text,uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.update_workspace_member_details(uuid,uuid,uuid,text,uuid,boolean,text) TO service_role;
