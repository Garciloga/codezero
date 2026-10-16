-- QA-only negative acceptance paths, always rollback synthetic Auth and team fixtures.
BEGIN;
DO $negative_accept$
DECLARE
 boss uuid:=gen_random_uuid();worker uuid:=gen_random_uuid();attacker uuid:=gen_random_uuid();
 other uuid:=gen_random_uuid();org uuid:=gen_random_uuid();team uuid;
 invitation uuid;revoked_invite uuid;count_records integer;bad boolean;
 email_worker text;
BEGIN
 INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
 VALUES(boss,'qa-'||boss||'@codezero.example.test',now(),'{}','{}'),
  (worker,'qa-'||worker||'@codezero.example.test',now(),'{}','{}'),
  (attacker,'qa-'||attacker||'@codezero.example.test',now(),'{}','{}'),
  (other,'qa-'||other||'@codezero.example.test',now(),'{}','{}');
 INSERT INTO public.organizations(id,name) VALUES(org,'QA acceptance negative tests');
 INSERT INTO codezero_private.qa_organization_seat_limits(organization_id,max_seats) VALUES(org,5);
 INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role)
 VALUES(org,boss,'QA boss','owner');
 PERFORM public.rebuild_organization_access(org);
 INSERT INTO public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,recorded_by)
 VALUES(org,'QA-accept-negative-'||org,4,'starter',now()+interval '30 days',boss);
 team:=public.configure_company_team(org,boss,null,'QA Team',null,false,false,false);
 email_worker:='qa-'||worker||'@codezero.example.test';
 invitation:=public.create_company_invitation(org,boss,email_worker,'learner',boss,team);
 bad:=false;
 BEGIN
  PERFORM public.accept_company_invitation(invitation,attacker,email_worker,'Attacker');
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM='FORBIDDEN' THEN bad:=true;ELSE RAISE;END IF;
 END;
 IF NOT bad THEN RAISE EXCEPTION 'IMPERSONATION_ALLOWED';END IF;
 bad:=false;
 BEGIN
  PERFORM public.accept_company_invitation(invitation,worker,'wrong@example.test','QA learner');
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM='FORBIDDEN' THEN bad:=true;ELSE RAISE;END IF;
 END;
 IF NOT bad THEN RAISE EXCEPTION 'UNVERIFIED_EMAIL_ALLOWED';END IF;
 IF public.accept_company_invitation(invitation,worker,email_worker,'QA learner')<>org
 THEN RAISE EXCEPTION 'ACCEPT_FAILED';END IF;
 IF public.accept_company_invitation(invitation,worker,email_worker,'QA learner')<>org
 THEN RAISE EXCEPTION 'REPLAY_FAILED';END IF;
 SELECT count(*) INTO count_records FROM public.organization_team_members
 WHERE organization_id=org AND team_id=team AND user_id=worker;
 IF count_records<>1 THEN RAISE EXCEPTION 'DUPLICATE_TEAM_MEMBERSHIP';END IF;
 SELECT count(*) INTO count_records FROM public.organization_audit_log
 WHERE organization_id=org AND action='invitation_accepted';
 IF count_records<>1 THEN RAISE EXCEPTION 'DUPLICATE_ACCEPT_AUDIT';END IF;
 revoked_invite:=public.create_company_invitation(org,boss,'qa-'||other||'@codezero.example.test','learner',boss,team);
 PERFORM public.revoke_company_invitation(org,boss,revoked_invite);
 bad:=false;
 BEGIN
  PERFORM public.accept_company_invitation(revoked_invite,other,'qa-'||other||'@codezero.example.test','Revoked');
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM='INVITATION_UNAVAILABLE' THEN bad:=true;ELSE RAISE;END IF;
 END;
 IF NOT bad THEN RAISE EXCEPTION 'REVOKED_INVITATION_ACCEPTED';END IF;
 IF public.company_seat_usage(org)<>2 THEN RAISE EXCEPTION 'WRONG_PAID_SEAT_USAGE';END IF;
END $negative_accept$;
ROLLBACK;
SELECT 'PASS: spoof/foreign email denied, idempotent replay, team/audit uniqueness, revocation and rollback' AS result;
