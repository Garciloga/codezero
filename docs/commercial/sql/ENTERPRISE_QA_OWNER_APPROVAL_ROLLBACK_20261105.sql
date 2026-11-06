-- QA ONLY: real verified roles + synthetic quote. Entire batch ROLLBACK.
BEGIN;
CREATE TEMP TABLE qa_owner_approval_assertions(name text primary key,pass boolean not null) ON COMMIT DROP;
DO $qa$
DECLARE
 v_org uuid;v_manager uuid;v_owner uuid;v_quote uuid:=gen_random_uuid();
 v_now bigint:=(extract(epoch from clock_timestamp())*1000)::bigint;
 v_draft jsonb;v_submitted jsonb;v_approved jsonb;v_result jsonb;
 v_create uuid:=gen_random_uuid();v_submit uuid:=gen_random_uuid();v_approve uuid:=gen_random_uuid();
BEGIN
 SELECT m.organization_id,m.user_id INTO v_org,v_manager
 FROM public.organization_memberships m
 JOIN public.organizations o ON o.id=m.organization_id AND o.active
 JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 JOIN auth.users u ON u.id=m.user_id AND u.email_confirmed_at IS NOT NULL
 WHERE m.active AND m.role IN ('owner','admin')
 AND NOT EXISTS(SELECT 1 FROM public.platform_internal_organizations i
   WHERE i.organization_id=m.organization_id AND i.enabled)
 ORDER BY m.organization_id,m.user_id LIMIT 1;
 IF v_org IS NULL OR v_manager IS NULL THEN RAISE EXCEPTION 'QA_COMPANY_MANAGER_UNAVAILABLE';END IF;
 SELECT i.platform_owner_id INTO v_owner
 FROM public.platform_internal_organizations i
 JOIN public.organizations o ON o.id=i.organization_id AND o.active
 JOIN public.organization_memberships m ON m.organization_id=i.organization_id
   AND m.user_id=i.platform_owner_id AND m.role='owner' AND m.active
 JOIN public.profiles p ON p.id=i.platform_owner_id AND p.role='owner' AND p.status='active'
 JOIN auth.users u ON u.id=i.platform_owner_id AND u.email_confirmed_at IS NOT NULL
 WHERE i.enabled AND i.internal_key='garciloga_platform' LIMIT 1;
 IF v_owner IS NULL THEN RAISE EXCEPTION 'QA_VERIFIED_PLATFORM_OWNER_UNAVAILABLE';END IF;

 v_draft:=jsonb_build_object('quoteId',v_quote,'organizationId',v_org,
  'revision',1,'createdAtEpochMs',v_now,'expiresAtEpochMs',v_now+14*86400000,
  'state','draft','updatedAtEpochMs',v_now,
  'request',jsonb_build_object('base','enterprise','seats',5,'bundle','complete','modules',jsonb_build_array()),
  'quote',jsonb_build_object('proposalVersion','enterprise-modular-proposal-2026-11-05',
   'status','draft_owner_approval_required','currency','MXN','billingInterval','year',
   'seats',5,'base','enterprise','bundle','complete',
   'moduleKeys',jsonb_build_array('prisma_intelligence','workforce_pro','talent_development','harkat_commercial','finance_pro','nara_copilot'),
   'monthlyPerSeatCents',8000,'monthlyEquivalentCents',40000,'annualPrepayCents',480000,
   'excludesTax',true,'requiresOwnerApproval',true,'grantsEntitlements',false),
  'customerConsentAtEpochMs',null,'customerConsentBy',null,
  'submittedAtEpochMs',null,'ownerApprovedAtEpochMs',null,'ownerApprovedBy',null,'decisionReason',null
 );
 v_result:=public.enterprise_quote_commit(v_org,v_quote,v_create,v_manager,0,'create',v_draft);
 IF v_result->>'state'<>'draft' THEN RAISE EXCEPTION 'QA_DRAFT_FAILED';END IF;
 INSERT INTO qa_owner_approval_assertions VALUES('company manager creates draft',true);
 v_submitted:=v_draft||jsonb_build_object('revision',2,'state','submitted',
  'submittedAtEpochMs',v_now+100,'customerConsentAtEpochMs',v_now+100,
  'customerConsentBy',v_manager,'updatedAtEpochMs',v_now+100);
 v_result:=public.enterprise_quote_commit(v_org,v_quote,v_submit,v_manager,1,'submit',v_submitted);
 IF v_result->>'state'<>'submitted' THEN RAISE EXCEPTION 'QA_SUBMISSION_FAILED';END IF;
 INSERT INTO qa_owner_approval_assertions VALUES('company manager submits with consent',true);
 v_approved:=v_submitted||jsonb_build_object('revision',3,'state','owner_approved',
  'ownerApprovedAtEpochMs',v_now+200,'ownerApprovedBy',v_owner,'updatedAtEpochMs',v_now+200);
 v_result:=public.enterprise_quote_commit(v_org,v_quote,v_approve,v_owner,2,'approve',v_approved);
 IF v_result->>'state'<>'owner_approved' OR v_result->>'ownerApprovedBy'<>v_owner::text
 THEN RAISE EXCEPTION 'QA_VERIFIED_OWNER_APPROVAL_FAILED';END IF;
 INSERT INTO qa_owner_approval_assertions VALUES('verified QA owner approves quote',true);
 v_result:=public.enterprise_quote_commit(v_org,v_quote,v_approve,v_owner,2,'approve',v_approved);
 IF v_result->>'revision'<>'3' THEN RAISE EXCEPTION 'QA_OWNER_REPLAY_FAILED';END IF;
 INSERT INTO qa_owner_approval_assertions VALUES('owner approval replay is idempotent',true);
 IF (SELECT count(*) FROM public.enterprise_modular_quote_revisions r WHERE r.quote_id=v_quote)<>3
 THEN RAISE EXCEPTION 'QA_DUPLICATE_HISTORY';END IF;
 INSERT INTO qa_owner_approval_assertions VALUES('only three audit revisions recorded',true);
 BEGIN
  PERFORM public.enterprise_quote_commit(v_org,v_quote,gen_random_uuid(),v_manager,2,'approve',v_approved);
  RAISE EXCEPTION 'QA_MANAGER_ILLEGAL_APPROVAL';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'QUOTE_PLATFORM_OWNER_REQUIRED' THEN RAISE;END IF;
 END;
 INSERT INTO qa_owner_approval_assertions VALUES('manager cannot impersonate platform owner',true);
END $qa$;
SELECT name,pass FROM qa_owner_approval_assertions ORDER BY name;
ROLLBACK;