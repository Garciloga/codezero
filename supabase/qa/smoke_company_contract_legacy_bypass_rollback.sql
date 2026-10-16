-- QA ONLY: prove that legacy direct membership/invitation writes cannot exceed a commercial contract.
-- QA's academic organizations without commercial contracts retain separate sandbox limits.
DO $qa_bypass$
DECLARE
 owner_id uuid:=gen_random_uuid();second_id uuid:=gen_random_uuid();org uuid:=gen_random_uuid();blocked boolean;n integer;
BEGIN
 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
  VALUES(owner_id,'qa-'||owner_id||'@codezero.example.test',now(),'{}','{}'),
        (second_id,'qa-'||second_id||'@codezero.example.test',now(),'{}','{}');
  INSERT INTO public.organizations(id,name) VALUES(org,'QA contracted legacy bypass fixture');
  INSERT INTO codezero_private.qa_organization_seat_limits(organization_id,max_seats) VALUES(org,5);
  INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role)
   VALUES(org,owner_id,'QA contracted owner','owner');
  PERFORM public.rebuild_organization_access(org);
  INSERT INTO public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,recorded_by)
   VALUES(org,'QA-capacity-'||org,2,'starter',now()+interval '30 days',owner_id);
  -- One member and one reserved invitation exhaust the two paid seats.
  INSERT INTO public.organization_invitations(organization_id,email,role,created_by)
   VALUES(org,'qa-reserved@example.test','learner',owner_id);
  IF public.company_seat_usage(org)<>2 THEN RAISE EXCEPTION 'WRONG_SEAT_COUNT'; END IF;
  blocked:=false;
  BEGIN
   INSERT INTO public.organization_invitations(organization_id,email,role,created_by)
    VALUES(org,'qa-overflow@example.test','learner',owner_id);
  EXCEPTION WHEN check_violation THEN
   IF SQLERRM='CONTRACT_SEAT_CAPACITY_EXCEEDED' THEN blocked:=true;ELSE RAISE;END IF;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'LEGACY_INVITATION_BYPASSED_SEAT_LIMIT';END IF;
  blocked:=false;
  BEGIN
   INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role,reports_to)
    VALUES(org,second_id,'QA second learner','learner',owner_id);
  EXCEPTION WHEN check_violation THEN
   IF SQLERRM='CONTRACT_SEAT_CAPACITY_EXCEEDED' THEN blocked:=true;ELSE RAISE;END IF;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'LEGACY_MEMBERSHIP_BYPASSED_SEAT_LIMIT';END IF;
  SELECT count(*) INTO n FROM public.organization_invitations WHERE organization_id=org;
  IF n<>1 THEN RAISE EXCEPTION 'FAILED_INVITATION_WAS_PERSISTED';END IF;
  SELECT count(*) INTO n FROM public.organization_memberships WHERE organization_id=org;
  IF n<>1 THEN RAISE EXCEPTION 'FAILED_MEMBERSHIP_WAS_PERSISTED';END IF;
  RAISE EXCEPTION 'QA_CAPACITY_FIXTURE_ROLLBACK';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'QA_CAPACITY_FIXTURE_ROLLBACK' THEN RAISE;END IF;
 END;
 IF EXISTS(SELECT 1 FROM public.organizations WHERE id=org)
 OR EXISTS(SELECT 1 FROM auth.users WHERE id IN(owner_id,second_id))
 THEN RAISE EXCEPTION 'CAPACITY_FIXTURE_LEAK';END IF;
END $qa_bypass$;
SELECT 'PASS: legacy invitation and membership inserts reject over-contract seats without writes' AS qa_result;
