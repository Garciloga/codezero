-- DRAFT: atomic owner-authorized mutations for internal staff and permission
-- overrides. Do not deploy before adversarial owner / staff / tenant tests.
-- SECURITY INVOKER permits no bypass; only server service_role can EXECUTE.
CREATE OR REPLACE FUNCTION public.platform_apply_staff_change(
 p_actor uuid,p_target uuid,p_action text,p_role text DEFAULT NULL,
 p_permission text DEFAULT NULL,p_effect text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE old_staff public.platform_staff%ROWTYPE;
DECLARE target_role text;
DECLARE changed_rows integer;
BEGIN
 IF p_actor IS NULL OR p_target IS NULL OR p_actor=p_target THEN
   RAISE EXCEPTION 'INVALID_TARGET' USING ERRCODE='22023';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles
        WHERE id=p_actor AND role='owner' AND status='active' AND deleted_at IS NULL) THEN
   RAISE EXCEPTION 'OWNER_REQUIRED' USING ERRCODE='42501';
 END IF;
 SELECT role INTO target_role FROM public.profiles WHERE id=p_target AND deleted_at IS NULL;
 IF target_role IS NULL OR target_role='owner' THEN
   RAISE EXCEPTION 'PROTECTED_TARGET' USING ERRCODE='42501';
 END IF;
 SELECT * INTO old_staff FROM public.platform_staff WHERE user_id=p_target FOR UPDATE;
 IF p_action='role' THEN
   IF p_role IS NULL OR p_role NOT IN ('general_admin','finance','support','customer_success','sales','marketing','academic','engineering','security')
      OR old_staff.user_id IS NULL THEN RAISE EXCEPTION 'INVALID_ROLE' USING ERRCODE='22023'; END IF;
   UPDATE public.platform_staff SET role_key=p_role,active=true,updated_at=now() WHERE user_id=p_target;
 ELSIF p_action='revoke' THEN
   IF old_staff.user_id IS NULL OR NOT old_staff.active THEN RAISE EXCEPTION 'NO_ACTIVE_STAFF' USING ERRCODE='22023'; END IF;
   UPDATE public.platform_staff SET active=false,updated_at=now() WHERE user_id=p_target;
 ELSIF p_action IN ('grant_role','revoke_role') THEN
   IF old_staff.user_id IS NULL OR NOT old_staff.active OR p_role IS NULL
       OR p_role=old_staff.role_key OR p_role NOT IN ('general_admin','finance','support','customer_success','sales','marketing','academic','engineering','security')
   THEN RAISE EXCEPTION 'INVALID_ADDITIONAL_ROLE' USING ERRCODE='22023'; END IF;
   IF p_action='grant_role' THEN
     INSERT INTO public.platform_staff_role_grants(user_id,role_key,granted_by)
     VALUES (p_target,p_role,p_actor) ON CONFLICT(user_id,role_key) DO NOTHING;
   ELSE
     DELETE FROM public.platform_staff_role_grants WHERE user_id=p_target AND role_key=p_role;
     GET DIAGNOSTICS changed_rows=ROW_COUNT;
     IF changed_rows=0 THEN RAISE EXCEPTION 'ROLE_NOT_GRANTED' USING ERRCODE='22023'; END IF;
   END IF;
 ELSIF p_action='permission' THEN
   IF p_permission IS NULL OR p_permission NOT IN (
    'staff.view','finance.view','finance.write','finance.export','finance.tax_review',
    'support.view','support.reply','cs.view','sales.view','marketing.view',
    'academic.view','engineering.view','security.audit',
    'customer.learning.view','customer.community.write'
   ) OR p_effect IS NULL OR p_effect NOT IN ('allow','deny','inherit') THEN
      RAISE EXCEPTION 'INVALID_PERMISSION' USING ERRCODE='22023';
   END IF;
   IF p_effect='allow' AND (old_staff.user_id IS NULL OR NOT old_staff.active
      OR p_permission LIKE 'customer.%') THEN
      RAISE EXCEPTION 'UNSUPPORTED_PERMISSION_GRANT' USING ERRCODE='42501';
   END IF;
   IF p_effect='inherit' THEN
      DELETE FROM public.platform_permission_overrides
      WHERE user_id=p_target AND permission_key=p_permission;
   ELSE
      INSERT INTO public.platform_permission_overrides(user_id,permission_key,effect,updated_by,updated_at)
      VALUES(p_target,p_permission,p_effect,p_actor,now())
      ON CONFLICT(user_id,permission_key) DO UPDATE
      SET effect=excluded.effect,updated_by=excluded.updated_by,updated_at=now();
   END IF;
 ELSE
   RAISE EXCEPTION 'UNKNOWN_ACTION' USING ERRCODE='22023';
 END IF;
 INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
 VALUES(p_actor,'platform_staff_'||p_action,'platform_staff',p_target::text,
   jsonb_build_object('action',p_action,'old_role',old_staff.role_key,
     'new_role',p_role,'permission',p_permission,'effect',p_effect));
END $$;
REVOKE ALL ON FUNCTION public.platform_apply_staff_change(uuid,uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.platform_apply_staff_change(uuid,uuid,text,text,text,text) TO service_role;
