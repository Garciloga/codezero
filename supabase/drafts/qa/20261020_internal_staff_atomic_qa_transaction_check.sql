-- QA-only regression executed inside the SAME transaction as the draft RPCs
-- Caller must run BEGIN; [draft functions]; [these assertions]; ROLLBACK.
-- Never run this script alone in production; it expects all Garciloga QA identities.
DO $qa_contract$
DECLARE
  v_owner uuid;
  v_finance uuid;
  v_staff uuid;
  v_outsider uuid;
  v_initial_audit int;
  v_initial_grants int;
  v_initial_permissions int;
  v_blocked int:=0;
  v_changed int:=0;
BEGIN
  SELECT id INTO STRICT v_owner FROM public.profiles WHERE email='isaquiinmoto@gmail.com' AND role::text='owner';
  SELECT id INTO STRICT v_finance FROM public.profiles WHERE email='isaquiinmoto+qa05@gmail.com';
  SELECT id INTO STRICT v_staff FROM public.profiles WHERE email='isaquiinmoto+qa06@gmail.com';
  SELECT id INTO STRICT v_outsider FROM public.profiles WHERE email='isaquiinmoto+qa08@gmail.com';

  IF NOT EXISTS (SELECT 1 FROM public.platform_staff WHERE user_id=v_finance AND role_key='finance' AND active)
     OR NOT EXISTS (SELECT 1 FROM public.platform_staff WHERE user_id=v_staff AND role_key='support' AND active)
  THEN RAISE EXCEPTION 'QA_BASELINE: staff not in expected roles'; END IF;

  SELECT count(*) INTO v_initial_audit FROM public.admin_audit_log;
  SELECT count(*) INTO v_initial_grants FROM public.platform_staff_role_grants;
  SELECT count(*) INTO v_initial_permissions FROM public.platform_permission_overrides;

  BEGIN
    PERFORM public.platform_apply_staff_change(v_outsider,v_finance,'revoke',null,null,null);
  EXCEPTION WHEN insufficient_privilege THEN v_blocked:=v_blocked+1;
  END;
  BEGIN
    PERFORM public.platform_apply_staff_change(v_owner,v_owner,'revoke',null,null,null);
  EXCEPTION WHEN insufficient_privilege THEN v_blocked:=v_blocked+1;
  END;
  BEGIN
    PERFORM public.platform_apply_staff_change(v_owner,v_outsider,'permission',null,'customer.community.write','allow');
  EXCEPTION WHEN invalid_parameter_value THEN v_blocked:=v_blocked+1;
  END;
  BEGIN
    PERFORM public.platform_apply_staff_change(v_owner,v_finance,'grant_role','invented_role',null,null);
  EXCEPTION WHEN invalid_parameter_value THEN v_blocked:=v_blocked+1;
  END;
  BEGIN
    PERFORM public.platform_complete_staff_invitation(v_outsider,v_finance,'Wrong actor','marketing');
  EXCEPTION WHEN insufficient_privilege THEN v_blocked:=v_blocked+1;
  END;
  BEGIN
    PERFORM public.platform_complete_staff_invitation(v_owner,'00000000-0000-4000-8000-000000000099'::uuid,'Nonexistent auth','support');
  EXCEPTION WHEN invalid_parameter_value THEN v_blocked:=v_blocked+1;
  END;
  IF v_blocked<>6 THEN RAISE EXCEPTION 'QA_EXPECTED_DENIALS_FAILED: %/6',v_blocked; END IF;

  -- Valid owner-only staff state transitions; ALL will be rolled back after assertions.
  PERFORM public.platform_apply_staff_change(v_owner,v_staff,'grant_role','marketing',null,null);
  IF NOT EXISTS (SELECT 1 FROM public.platform_staff_role_grants WHERE user_id=v_staff AND role_key='marketing')
  THEN RAISE EXCEPTION 'QA_GRANT_MISSING'; END IF;

  PERFORM public.platform_apply_staff_change(v_owner,v_staff,'permission',null,'support.reply','deny');
  IF NOT EXISTS (SELECT 1 FROM public.platform_permission_overrides
     WHERE user_id=v_staff AND permission_key='support.reply' AND effect='deny')
  THEN RAISE EXCEPTION 'QA_DENY_OVERRIDE_MISSING'; END IF;

  PERFORM public.platform_apply_staff_change(v_owner,v_staff,'permission',null,'support.reply','inherit');
  IF EXISTS (SELECT 1 FROM public.platform_permission_overrides
     WHERE user_id=v_staff AND permission_key='support.reply')
  THEN RAISE EXCEPTION 'QA_INHERIT_MUST_CLEAR_OVERRIDE'; END IF;

  PERFORM public.platform_apply_staff_change(v_owner,v_staff,'revoke_role','marketing',null,null);
  IF EXISTS (SELECT 1 FROM public.platform_staff_role_grants
     WHERE user_id=v_staff AND role_key='marketing')
  THEN RAISE EXCEPTION 'QA_ROLE_REVOKE_FAILED'; END IF;

  PERFORM public.platform_apply_staff_change(v_owner,v_staff,'role','customer_success',null,null);
  IF NOT EXISTS (SELECT 1 FROM public.platform_staff
     WHERE user_id=v_staff AND role_key='customer_success' AND active)
  THEN RAISE EXCEPTION 'QA_CHANGE_ROLE_FAILED'; END IF;

  PERFORM public.platform_apply_staff_change(v_owner,v_staff,'revoke',null,null,null);
  IF NOT EXISTS (SELECT 1 FROM public.platform_staff WHERE user_id=v_staff AND NOT active)
     OR EXISTS (SELECT 1 FROM public.platform_staff_role_grants WHERE user_id=v_staff)
     OR EXISTS (SELECT 1 FROM public.platform_permission_overrides WHERE user_id=v_staff)
  THEN RAISE EXCEPTION 'QA_REVOKE_MUST_CLEAR_STAFF_GRANTS'; END IF;

  BEGIN
    PERFORM public.platform_apply_staff_change(v_owner,v_staff,'permission',null,'support.reply','deny');
  EXCEPTION WHEN insufficient_privilege THEN v_blocked:=v_blocked+1;
  END;
  IF v_blocked<>7 THEN RAISE EXCEPTION 'QA_INACTIVE_DENIAL_FAILED'; END IF;

  PERFORM public.platform_apply_staff_change(v_owner,v_staff,'role','support',null,null);
  IF NOT EXISTS (SELECT 1 FROM public.platform_staff WHERE user_id=v_staff AND role_key='support' AND active)
  THEN RAISE EXCEPTION 'QA_REACTIVATION_FAILED'; END IF;

  SELECT COUNT(*)-v_initial_audit INTO v_changed FROM public.admin_audit_log;
  IF v_changed<>7 THEN RAISE EXCEPTION 'QA_AUDIT_INCOMPLETE: expected 7 events, got %',v_changed; END IF;

  IF (SELECT count(*) FROM public.platform_staff_role_grants)<>v_initial_grants
     OR (SELECT count(*) FROM public.platform_permission_overrides)<>v_initial_permissions
     OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=v_outsider AND role::text='user')
     OR EXISTS (SELECT 1 FROM public.platform_staff WHERE user_id=v_outsider)
  THEN RAISE EXCEPTION 'QA_OUTSIDER_OR_STAFF_GRANTS_DIRTY'; END IF;

  IF has_function_privilege('authenticated','public.platform_apply_staff_change(uuid,uuid,text,text,text,text)','EXECUTE')
     OR has_function_privilege('authenticated','public.platform_complete_staff_invitation(uuid,uuid,text,text)','EXECUTE')
     OR has_function_privilege('anon','public.platform_apply_staff_change(uuid,uuid,text,text,text,text)','EXECUTE')
  THEN RAISE EXCEPTION 'QA_RPC_MUST_BE_SERVICE_ROLE_ONLY'; END IF;
END
$qa_contract$;
