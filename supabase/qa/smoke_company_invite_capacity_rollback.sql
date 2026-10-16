-- QA-only synthetic, all writes rolled back even when every assertion passes.
DO $qa$
DECLARE
 owner_a uuid:=gen_random_uuid();owner_b uuid:=gen_random_uuid();learner uuid:=gen_random_uuid();
 org_a uuid:=gen_random_uuid();org_b uuid:=gen_random_uuid(); team_a uuid;invite_a uuid;replay uuid;
 n integer; blocked boolean; acted boolean;
BEGIN
 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
  VALUES(owner_a,'qa-'||owner_a||'@codezero.example.test',now(),'{}','{}'),
        (owner_b,'qa-'||owner_b||'@codezero.example.test',now(),'{}','{}'),
        (learner,'qa-'||learner||'@codezero.example.test',now(),'{}','{}');
  INSERT INTO public.organizations(id,name) VALUES(org_a,'QA company tenant A'),(org_b,'QA company tenant B');
  INSERT INTO codezero_private.qa_organization_seat_limits(organization_id,max_seats) VALUES(org_a,5),(org_b,5);
  INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role)
  VALUES(org_a,owner_a,'QA owner A','owner'),(org_b,owner_b,'QA owner B','owner');
  PERFORM public.rebuild_organization_access(org_a);
  PERFORM public.rebuild_organization_access(org_b);
  INSERT INTO public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,recorded_by)
  VALUES(org_a,'QA-contract-'||org_a,2,'starter',now()+interval '30 days',owner_a),
        (org_b,'QA-contract-'||org_b,2,'starter',now()+interval '30 days',owner_b);
  IF public.company_seat_usage(org_a)<>1 THEN RAISE EXCEPTION 'FAIL base seat count'; END IF;
  team_a:=public.configure_company_team(org_a,owner_a,null,'QA Team A',null,false,false,false);
  IF team_a IS NULL THEN RAISE EXCEPTION 'FAIL create team'; END IF;
  invite_a:=public.create_company_invitation(org_a,owner_a,'qa-'||learner||'@codezero.example.test','learner',owner_a,team_a);
  replay:=public.create_company_invitation(org_a,owner_a,'qa-'||learner||'@codezero.example.test','learner',owner_a,team_a);
  IF invite_a IS NULL OR replay<>invite_a OR public.company_seat_usage(org_a)<>2
  THEN RAISE EXCEPTION 'FAIL invite capacity/idempotency'; END IF;
  SELECT count(*) INTO n FROM public.organization_invitations WHERE id=invite_a;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL duplicate invite'; END IF;
  SELECT count(*) INTO n FROM public.organization_audit_log
  WHERE organization_id=org_a AND action='invitation_created';
  IF n<>1 THEN RAISE EXCEPTION 'FAIL duplicate invitation audit'; END IF;
  blocked:=false;
  BEGIN
   PERFORM public.create_company_invitation(org_a,owner_a,'qa-'||learner||'@codezero.example.test','manager',owner_a,team_a);
  EXCEPTION WHEN raise_exception THEN
   IF SQLERRM='INVITATION_EXISTS' THEN blocked:=true;ELSE RAISE;END IF;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL conflicting invite accepted'; END IF;
  blocked:=false;
  BEGIN
   PERFORM public.create_company_invitation(org_a,owner_a,'qa-other@example.test','learner',owner_a,team_a);
  EXCEPTION WHEN raise_exception THEN
   IF SQLERRM='SEAT_LIMIT' THEN blocked:=true;ELSE RAISE;END IF;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL seat limit bypass'; END IF;
  blocked:=false;
  BEGIN
   PERFORM public.create_company_invitation(org_a,owner_b,'qa-other@example.test','learner',null,team_a);
  EXCEPTION WHEN raise_exception THEN
   IF SQLERRM='FORBIDDEN' THEN blocked:=true;ELSE RAISE;END IF;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL cross-tenant invite accepted'; END IF;
  acted:=public.claim_company_invitation_email(invite_a,owner_a);
  IF acted IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL first claim'; END IF;
  acted:=public.claim_company_invitation_email(invite_a,owner_a);
  IF acted IS DISTINCT FROM false THEN RAISE EXCEPTION 'FAIL double mail claim'; END IF;
  PERFORM public.revoke_company_invitation(org_a,owner_a,invite_a);
  IF public.company_seat_usage(org_a)<>1 THEN RAISE EXCEPTION 'FAIL revoke did not release reserved seat'; END IF;
  blocked:=false;
  BEGIN
   PERFORM public.revoke_company_invitation(org_a,owner_b,invite_a);
  EXCEPTION WHEN raise_exception THEN
   IF SQLERRM='FORBIDDEN' THEN blocked:=true;ELSE RAISE;END IF;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL foreign owner could revoke'; END IF;
  RAISE EXCEPTION 'QA_COMPANY_TRANSACTION_ROLLBACK';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'QA_COMPANY_TRANSACTION_ROLLBACK' THEN RAISE;END IF;
 END;
 IF EXISTS(SELECT 1 FROM auth.users WHERE id IN (owner_a,owner_b,learner))
 OR EXISTS(SELECT 1 FROM public.organizations WHERE id IN (org_a,org_b))
 OR EXISTS(SELECT 1 FROM public.organization_invitations WHERE id=invite_a)
 OR EXISTS(SELECT 1 FROM public.organization_contracts WHERE organization_id=org_a)
 THEN RAISE EXCEPTION 'QA_COMPANY_ROLLBACK_INCOMPLETE'; END IF;
END $qa$;
SELECT 'PASS: two tenants, seat capacity, idempotency, conflict, provider claim, revocation, audit, fixture rollback' AS outcome;
