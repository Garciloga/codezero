-- QA synthetic browser-equivalent acceptance, always rollback.
BEGIN;
DO $qa_accept$
DECLARE
 boss uuid:=gen_random_uuid();learner uuid:=gen_random_uuid();org uuid:=gen_random_uuid();
 team uuid;invitation uuid;joined uuid;count_records integer;
BEGIN
 INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
 VALUES(boss,'qa-'||boss||'@codezero.example.test',now(),'{}','{}'),
       (learner,'qa-'||learner||'@codezero.example.test',now(),'{}','{}');
 INSERT INTO public.organizations(id,name) VALUES(org,'QA invitation-accept tenant');
 INSERT INTO codezero_private.qa_organization_seat_limits(organization_id,max_seats) VALUES(org,4);
 INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role)
 VALUES(org,boss,'QA boss','owner');
 PERFORM public.rebuild_organization_access(org);
 INSERT INTO public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,recorded_by)
 VALUES(org,'QA-accept-'||org,3,'starter',now()+interval '20 days',boss);
 team:=public.configure_company_team(org,boss,null,'Support QA',null,false,false,false);
 invitation:=public.create_company_invitation(org,boss,'qa-'||learner||'@codezero.example.test',
   'learner',boss,team);
 joined:=public.accept_workspace_invitation(invitation,learner,'qa-'||learner||'@codezero.example.test','QA learner');
 IF joined<>org THEN RAISE EXCEPTION 'INVITATION_ACCEPT_RETURN_BAD';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.organization_memberships
   WHERE organization_id=org AND user_id=learner AND active)
 THEN RAISE EXCEPTION 'INVITATION_ACCEPT_MEMBERSHIP_MISSING';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.organization_team_members
   WHERE organization_id=org AND team_id=team AND user_id=learner)
 THEN RAISE EXCEPTION 'INVITATION_ACCEPT_TEAM_MEMBER_MISSING';END IF;
 IF public.company_seat_usage(org)<>2
 THEN RAISE EXCEPTION 'INVITATION_ACCEPT_SEAT_COUNT_BAD';END IF;
 SELECT count(*) INTO count_records FROM public.organization_audit_log
 WHERE organization_id=org AND action='invitation_accepted';
 IF count_records<>1 THEN RAISE EXCEPTION 'INVITATION_ACCEPT_AUDIT_BAD';END IF;
END $qa_accept$;
ROLLBACK;
SELECT 'PASS: invitation accept, team membership, seats, audit, rollback' AS result;
