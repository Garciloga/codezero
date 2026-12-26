-- QA ONLY. Run as one SQL batch. Every insert is rolled back.
-- No customer data are copied; actor is selected from existing QA memberships.
BEGIN;
CREATE TEMP TABLE qa_modular_assertions(name text PRIMARY KEY,passed boolean NOT NULL) ON COMMIT DROP;
DO $qa$
DECLARE
 v_org uuid;v_actor uuid;v_quote uuid:=gen_random_uuid();
 v_foreign uuid;v_created bigint:=(extract(epoch from clock_timestamp())*1000)::bigint;
 v_draft jsonb;v_submitted jsonb;v_result jsonb;
 v_create_key uuid:=gen_random_uuid();v_submit_key uuid:=gen_random_uuid();
BEGIN
 SELECT m.organization_id,m.user_id INTO v_org,v_actor
 FROM public.organization_memberships m
 JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 JOIN public.organizations o ON o.id=m.organization_id AND o.active
 JOIN auth.users u ON u.id=m.user_id
 WHERE m.active AND m.role IN ('admin','owner') LIMIT 1;
 IF v_actor IS NULL THEN RAISE EXCEPTION 'NO_AUTHENTICATED_QA_MANAGER';END IF;
 v_draft:=jsonb_build_object(
  'quoteId',v_quote,'organizationId',v_org,'revision',1,
  'createdAtEpochMs',v_created,'expiresAtEpochMs',v_created+1209600000,
  'state','draft','updatedAtEpochMs',v_created,
  'request',jsonb_build_object('base','enterprise','seats',5,'bundle','complete','modules',jsonb_build_array()),
  'quote',jsonb_build_object(
   'proposalVersion','enterprise-modular-proposal-2026-11-05',
   'status','draft_owner_approval_required','currency','MXN','billingInterval','year',
   'seats',5,'base','enterprise','bundle','complete',
   'moduleKeys',jsonb_build_array('prisma_intelligence','workforce_pro','talent_development','harkat_commercial','finance_pro','nara_copilot'),
   'monthlyPerSeatCents',8000,'monthlyEquivalentCents',40000,'annualPrepayCents',480000,
   'excludesTax',true,'requiresOwnerApproval',true,'grantsEntitlements',false),
  'customerConsentAtEpochMs',null,'customerConsentBy',null,
  'submittedAtEpochMs',null,'ownerApprovedAtEpochMs',null,
  'ownerApprovedBy',null,'decisionReason',null
 );
 v_result:=public.enterprise_quote_commit(v_org,v_quote,v_create_key,v_actor,0,'create',v_draft);
 IF v_result->>'state'<>'draft' THEN RAISE EXCEPTION 'CREATE_FAILED';END IF;
 INSERT INTO qa_modular_assertions VALUES ('create with QA membership',true);

 v_submitted:=v_draft||jsonb_build_object(
  'revision',2,'state','submitted','updatedAtEpochMs',v_created+1000,
  'submittedAtEpochMs',v_created+1000,'customerConsentAtEpochMs',v_created+1000,'customerConsentBy',v_actor);
 v_result:=public.enterprise_quote_commit(v_org,v_quote,v_submit_key,v_actor,1,'submit',v_submitted);
 IF v_result->>'state'<>'submitted' THEN RAISE EXCEPTION 'SUBMIT_FAILED';END IF;
 INSERT INTO qa_modular_assertions VALUES ('submit with customer consent',true);

 v_result:=public.enterprise_quote_commit(v_org,v_quote,v_submit_key,v_actor,1,'submit',v_submitted);
 IF v_result->>'revision'<>'2' OR
   (SELECT count(*) FROM public.enterprise_modular_quote_revisions r WHERE r.quote_id=v_quote)<>2
 THEN RAISE EXCEPTION 'IDEMPOTENT_REPLAY_FAILED';END IF;
 INSERT INTO qa_modular_assertions VALUES ('duplicate request returns existing event',true);

 BEGIN
  PERFORM public.enterprise_quote_commit(v_org,v_quote,gen_random_uuid(),v_actor,1,'submit',v_submitted);
  RAISE EXCEPTION 'STALE_REVISION_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'QUOTE_REVISION_CONFLICT' THEN RAISE;END IF;
 END;
 INSERT INTO qa_modular_assertions VALUES ('stale revision blocked',true);

 BEGIN
  PERFORM public.enterprise_quote_commit(v_org,v_quote,gen_random_uuid(),v_actor,1,'submit',
    v_submitted||jsonb_build_object('quote',jsonb_set(v_submitted->'quote','{annualPrepayCents}','1'::jsonb)));
  RAISE EXCEPTION 'TAMPERED_PRICE_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'QUOTE_AMOUNT_MISMATCH' THEN RAISE;END IF;
 END;
 INSERT INTO qa_modular_assertions VALUES ('tampered annual amount blocked',true);

 BEGIN
  PERFORM public.enterprise_quote_commit(v_org,v_quote,gen_random_uuid(),v_actor,2,'approve',
    v_submitted||jsonb_build_object('revision',3,'state','owner_approved',
     'ownerApprovedBy',v_actor,'ownerApprovedAtEpochMs',v_created+2000));
  RAISE EXCEPTION 'OWNER_APPROVAL_ALLOWED_WITHOUT_VERIFIED_MAPPING';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'QUOTE_PLATFORM_OWNER_REQUIRED' THEN RAISE;END IF;
 END;
 INSERT INTO qa_modular_assertions VALUES ('unverified owner approval blocked',true);

 SELECT o.id INTO v_foreign FROM public.organizations o WHERE o.active AND o.id<>v_org
 AND NOT EXISTS(SELECT 1 FROM public.organization_memberships m
  WHERE m.organization_id=o.id AND m.user_id=v_actor AND m.active) LIMIT 1;
 IF v_foreign IS NULL THEN RAISE EXCEPTION 'NO_FOREIGN_COMPANY_TEST_CANDIDATE';END IF;
 BEGIN
  PERFORM public.enterprise_quote_commit(v_foreign,gen_random_uuid(),gen_random_uuid(),v_actor,0,'create',
    v_draft||jsonb_build_object('organizationId',v_foreign));
  RAISE EXCEPTION 'CROSS_TENANT_CREATE_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'QUOTE_COMPANY_MANAGER_REQUIRED' THEN RAISE;END IF;
 END;
 INSERT INTO qa_modular_assertions VALUES ('other company denied',true);
END $qa$;
SELECT name,passed FROM qa_modular_assertions ORDER BY name;
ROLLBACK;
