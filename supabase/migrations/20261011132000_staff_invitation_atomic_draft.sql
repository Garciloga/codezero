-- DRAFT ONLY: invites are external to Postgres; finish local access and audit atomically.
-- If this RPC fails, the server must remove the freshly invited auth user or flag
-- manual recovery. The initial email may already have been sent.
CREATE OR REPLACE FUNCTION public.platform_complete_staff_invitation(
  p_actor uuid,p_target uuid,p_name text,p_role text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
 IF p_actor IS NULL OR p_target IS NULL OR p_actor=p_target
    OR p_role NOT IN ('general_admin','finance','support','customer_success',
                      'sales','marketing','academic','engineering','security')
    OR length(trim(p_name)) NOT BETWEEN 2 AND 100 THEN
   RAISE EXCEPTION 'INVALID_INVITATION' USING ERRCODE='22023';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_actor AND role='owner'
   AND status='active' AND deleted_at IS NULL) THEN
   RAISE EXCEPTION 'OWNER_REQUIRED' USING ERRCODE='42501';
 END IF;
 PERFORM public.owner_grant_user_access(p_actor,p_target,trim(p_name),'free');
 INSERT INTO public.platform_staff(user_id,role_key,active,created_by)
 VALUES(p_target,p_role,true,p_actor);
 INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
 VALUES(p_actor,'staff_invited','platform_staff',p_target::text,
  jsonb_build_object('role_key',p_role));
END $$;
REVOKE ALL ON FUNCTION public.platform_complete_staff_invitation(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.platform_complete_staff_invitation(uuid,uuid,text,text) TO service_role;
