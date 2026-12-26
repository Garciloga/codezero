-- GARCILOGA QA ONLY · 2026-10-20
-- Never apply this draft to production. Stage only in Supabase project garciloga-qa.
-- Routes: app/api/internal/staff/route.ts (PostgREST server-only service_role).
-- Sensitive: no public/anon/authenticated EXECUTE privileges, atomic write + audit.

BEGIN;

DO $qa_preflight$
BEGIN
  IF (SELECT COUNT(*) FROM public.profiles
      WHERE email IN ('isaquiinmoto@gmail.com','isaquiinmoto+qa05@gmail.com',
                      'isaquiinmoto+qa06@gmail.com','isaquiinmoto+qa08@gmail.com')
        AND status::text='active' AND deleted_at IS NULL)<>4
  THEN RAISE EXCEPTION 'QA_ONLY: expected the 4 authenticated Garciloga QA fixture accounts'; END IF;
  IF (SELECT COUNT(*) FROM public.organizations)<>2
  THEN RAISE EXCEPTION 'QA_ONLY: expected 2 existing isolated QA fixture organizations'; END IF;
  IF to_regclass('public.admin_audit_log') IS NULL
     OR pg_get_serial_sequence('public.admin_audit_log','id') IS NULL
  THEN RAISE EXCEPTION 'QA_ONLY: admin audit prerequisites missing'; END IF;
END
$qa_preflight$;

CREATE OR REPLACE FUNCTION public.platform_complete_staff_invitation(
  p_actor uuid,p_target uuid,p_name text,p_role text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
  v_email text;
  v_role text;
BEGIN
  IF p_actor IS NULL OR p_target IS NULL OR p_actor=p_target
     OR NOT EXISTS (SELECT 1 FROM public.profiles
       WHERE id=p_actor AND role::text='owner' AND status::text='active' AND deleted_at IS NULL)
  THEN RAISE EXCEPTION 'INVITE_NOT_AUTHORIZED' USING ERRCODE='42501'; END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 100
     OR p_role IS NULL OR p_role NOT IN
    ('general_admin','finance','support','customer_success','sales','marketing','academic','engineering','security')
  THEN RAISE EXCEPTION 'INVALID_INVITATION' USING ERRCODE='22023'; END IF;
  SELECT email INTO v_email FROM auth.users WHERE id=p_target;
  IF v_email IS NULL OR length(v_email)>320 THEN
    RAISE EXCEPTION 'UNKNOWN_AUTH_TARGET' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles
     WHERE email=v_email AND id<>p_target)
  THEN RAISE EXCEPTION 'EMAIL_ALREADY_ASSIGNED' USING ERRCODE='23505'; END IF;
  INSERT INTO public.profiles(id,email,full_name,role,status)
  VALUES(p_target,v_email,btrim(p_name),'user','active')
  ON CONFLICT(id) DO NOTHING;
  SELECT role::text INTO v_role FROM public.profiles
    WHERE id=p_target AND email=v_email AND status::text='active' AND deleted_at IS NULL;
  IF v_role IS DISTINCT FROM 'user' THEN
    RAISE EXCEPTION 'TARGET_PROFILE_NOT_ELIGIBLE' USING ERRCODE='42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.platform_staff WHERE user_id=p_target) THEN
    RAISE EXCEPTION 'STAFF_ALREADY_EXISTS' USING ERRCODE='23505';
  END IF;
  INSERT INTO public.platform_staff(user_id,role_key,active,created_by)
    VALUES (p_target,p_role,true,p_actor);
  INSERT INTO public.admin_audit_log(id,actor_user_id,action,target_type,target_id,metadata)
    VALUES (nextval('public.admin_audit_log_id_seq'),p_actor,'platform.staff.invited','platform_staff',
      p_target::text,jsonb_build_object('role_key',p_role));
  INSERT INTO public.admin_audit_log(id,actor_user_id,action,target_type,target_id,metadata)
    VALUES (nextval('public.admin_audit_log_id_seq'),p_actor,'platform.staff.role_granted','platform_staff',
      p_target::text,jsonb_build_object('role_key',p_role));
END
$f$;

CREATE OR REPLACE FUNCTION public.platform_apply_staff_change(
  p_actor uuid,p_target uuid,p_action text,p_role text,p_permission text,p_effect text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
  v_is_active boolean;
  v_role text;
  v_key text;
  v_effect text;
  v_exists integer;
BEGIN
  IF p_actor IS NULL OR p_target IS NULL OR p_actor=p_target
    OR NOT EXISTS(SELECT 1 FROM public.profiles
       WHERE id=p_actor AND role::text='owner' AND status::text='active' AND deleted_at IS NULL)
  THEN RAISE EXCEPTION 'OWNER_REQUIRED' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.profiles
       WHERE id=p_target AND role::text <> 'owner'
         AND status::text='active' AND deleted_at IS NULL)
  THEN RAISE EXCEPTION 'INVALID_TARGET' USING ERRCODE='42501'; END IF;
  IF p_action NOT IN ('role','revoke','grant_role','revoke_role','permission') OR p_action IS NULL
  THEN RAISE EXCEPTION 'INVALID_ACTION' USING ERRCODE='22023'; END IF;
  IF p_action IN ('role','grant_role','revoke_role')
     AND (p_role IS NULL OR p_role NOT IN
       ('general_admin','finance','support','customer_success','sales','marketing','academic','engineering','security'))
  THEN RAISE EXCEPTION 'INVALID_ROLE' USING ERRCODE='22023'; END IF;
  IF p_action='permission' AND
    (p_permission IS NULL OR p_permission NOT IN
      ('staff.view','finance.view','finance.write','finance.export','finance.tax_review',
       'support.view','support.reply','cs.view','sales.view','marketing.view','academic.view',
       'engineering.view','security.audit','customer.learning.view','customer.community.write')
      OR p_effect IS NULL OR p_effect NOT IN ('allow','deny','inherit')
      OR (p_effect='allow' AND left(p_permission,9)='customer.'))
  THEN RAISE EXCEPTION 'INVALID_PERMISSION' USING ERRCODE='22023'; END IF;

  SELECT role_key,active INTO v_role,v_is_active
    FROM public.platform_staff WHERE user_id=p_target FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'STAFF_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF p_action <> 'role' AND NOT v_is_active THEN
    RAISE EXCEPTION 'INACTIVE_STAFF' USING ERRCODE='42501';
  END IF;

  IF p_action='role' THEN
    UPDATE public.platform_staff SET role_key=p_role,active=true,updated_at=now()
      WHERE user_id=p_target;
    v_key='platform.staff.role_changed';
  ELSIF p_action='revoke' THEN
    DELETE FROM public.platform_staff_role_grants WHERE user_id=p_target;
    DELETE FROM public.platform_permission_overrides WHERE user_id=p_target;
    UPDATE public.platform_staff SET active=false,updated_at=now() WHERE user_id=p_target;
    v_key='platform.staff.revoked';
  ELSIF p_action='grant_role' THEN
    IF v_role=p_role THEN RAISE EXCEPTION 'DUPLICATE_PRIMARY_ROLE' USING ERRCODE='23505'; END IF;
    INSERT INTO public.platform_staff_role_grants(user_id,role_key,granted_by)
      VALUES(p_target,p_role,p_actor)
    ON CONFLICT(user_id,role_key) DO NOTHING;
    v_key='platform.staff.additional_role_granted';
  ELSIF p_action='revoke_role' THEN
    DELETE FROM public.platform_staff_role_grants WHERE user_id=p_target AND role_key=p_role;
    v_key='platform.staff.additional_role_revoked';
  ELSIF p_action='permission' THEN
    IF p_effect='inherit' THEN
      DELETE FROM public.platform_permission_overrides
        WHERE user_id=p_target AND permission_key=p_permission;
    ELSE
      INSERT INTO public.platform_permission_overrides
        (user_id,permission_key,effect,updated_by,updated_at)
        VALUES(p_target,p_permission,p_effect,p_actor,now())
      ON CONFLICT(user_id,permission_key) DO UPDATE
        SET effect=EXCLUDED.effect,updated_by=EXCLUDED.updated_by,updated_at=now();
    END IF;
    v_key='platform.staff.permission_changed';
  END IF;
  INSERT INTO public.admin_audit_log(id,actor_user_id,action,target_type,target_id,metadata)
    VALUES(nextval('public.admin_audit_log_id_seq'),p_actor,v_key,'platform_staff',
      p_target::text,jsonb_build_object(
         'action',p_action,'role_key',p_role,'permission_key',p_permission,'effect',p_effect));
END
$f$;

REVOKE ALL ON FUNCTION public.platform_complete_staff_invitation(uuid,uuid,text,text)
  FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.platform_apply_staff_change(uuid,uuid,text,text,text,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.platform_complete_staff_invitation(uuid,uuid,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.platform_apply_staff_change(uuid,uuid,text,text,text,text) TO service_role;

COMMIT;
