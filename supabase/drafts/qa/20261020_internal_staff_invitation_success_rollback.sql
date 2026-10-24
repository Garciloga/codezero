-- Garciloga QA only. Simulate a successful internal invitation without Auth API/email.
-- The dummy Auth + profile + staff + audit records are ALL rolled back.
BEGIN;
DO $qa_invite_success$
DECLARE
  v_actor uuid;
  v_target uuid:=gen_random_uuid();
  v_email text:='f6-sql-only-'||substring(md5(gen_random_uuid()::text),1,16)||'@example.invalid';
  v_audit_before integer;
  v_profile_role text;
  v_profile_name text;
  v_count integer;
BEGIN
  SELECT id INTO STRICT v_actor FROM public.profiles
    WHERE email='isaquiinmoto@gmail.com' AND role::text='owner' AND status::text='active';
  IF (SELECT count(*) FROM public.organizations)<>2
  THEN RAISE EXCEPTION 'QA_FIXTURES_MISMATCH'; END IF;
  SELECT count(*) INTO v_audit_before FROM public.admin_audit_log;

  INSERT INTO auth.users(id,email,aud,role,raw_app_meta_data,raw_user_meta_data)
    VALUES(v_target,v_email,'authenticated','authenticated',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"QA Synthetic Teammate"}'::jsonb);
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id=v_target AND email=v_email)
  THEN RAISE EXCEPTION 'QA_AUTH_SYNTHETIC_NOT_CREATED'; END IF;

  PERFORM public.platform_complete_staff_invitation(v_actor,v_target,'QA Synthetic Teammate','marketing');
  SELECT role::text,full_name INTO v_profile_role,v_profile_name
    FROM public.profiles WHERE id=v_target AND email=v_email;
  IF v_profile_role IS DISTINCT FROM 'user' OR v_profile_name IS DISTINCT FROM 'QA Synthetic Teammate'
  THEN RAISE EXCEPTION 'QA_INVITED_PROFILE_INCORRECT'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.platform_staff
    WHERE user_id=v_target AND role_key='marketing' AND active AND created_by=v_actor)
  THEN RAISE EXCEPTION 'QA_INVITED_ROLE_NOT_ACTIVE'; END IF;
  SELECT count(*) INTO v_count FROM public.admin_audit_log
    WHERE actor_user_id=v_actor AND target_id=v_target::text
      AND action IN ('platform.staff.invited','platform.staff.role_granted');
  IF v_count<>2 OR (SELECT count(*) FROM public.admin_audit_log)<>v_audit_before+2
  THEN RAISE EXCEPTION 'QA_INVITATION_MISSING_TWO_AUDIT_EVENTS'; END IF;
END
$qa_invite_success$;
ROLLBACK;
