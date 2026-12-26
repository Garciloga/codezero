-- QA ONLY: real verified roles + synthetic quote. Entire batch ROLLBACK.
BEGIN;
CREATE TEMP TABLE qa_owner_approval_assertions(name text primary key,pass boolean not null) ON COMMIT DROP;
DO $qa$
DECLARE
 v_org uuid;v_manager uuid;v_owner uuid;v_quote uuid:=gen_random_uuid();
 v_now bigint:=(extract(epoch from clock_timestamp())*1000)::bigint;
 v_draft jsonb;v_submitted jsonb;v_approved jsonb;v_result jsonb;
 v_create uuid:=gen_random_uuid();v_submit uuid:=gen_random_uuid();v_approve uuid:=gen_random_uuid();
 v_test_key uuid:=gen_random_uuid();
 v_event text:='evt_QAAnnual'||replace(gen_random_uuid()::text,'-','');
 v_session text:='cs_test_QAAnnual'||replace(gen_random_uuid()::text,'-','');
 v_subscription text:='sub_QAAnnual'||replace(gen_random_uuid()::text,'-','');
 v_invoice text:='in_QAAnnual'||replace(gen_random_uuid()::text,'-','');
 v_event_tax text:='evt_QAAnnualTax'||replace(gen_random_uuid()::text,'-','');
 v_invoice_tax text:='in_QAAnnualTax'||replace(gen_random_uuid()::text,'-','');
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

 INSERT INTO public.enterprise_modular_test_checkout_intents(
  request_key,organization_id,quote_id,quote_revision,created_by,
  stripe_price_id,seat_count,expected_total_cents,currency,
  checkout_session_id,expires_at
 ) VALUES(v_test_key,v_org,v_quote,3,v_manager,
  'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,'mxn',
  v_session,now()+interval '30 minutes');
 INSERT INTO public.enterprise_modular_test_payment_receipts(
  stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
  checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
  stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
 ) VALUES(v_event,'invoice.paid','paid_test',v_org,v_quote,3,
  v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,
  v_subscription,v_invoice,'mxn',false,now());
 INSERT INTO public.enterprise_modular_test_paid_terms(
  stripe_event_id,organization_id,quote_id,quote_revision,
  checkout_session_id,stripe_subscription_id,stripe_invoice_id,evidence_kind,
  stripe_price_id,seat_count,annual_pretax_cents,
  verified_tax_cents,verified_total_cents,paid_through,stripe_livemode
 ) VALUES(v_event,v_org,v_quote,3,
  v_session,v_subscription,v_invoice,'paid_test',
  'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,
  0,480000,now()+interval '1 year',false);
 INSERT INTO qa_owner_approval_assertions VALUES('TEST paid annual term joins approved quote and signed receipt',true);
 BEGIN
  UPDATE public.enterprise_modular_test_paid_terms
   SET verified_total_cents=480001 WHERE stripe_event_id=v_event;
  RAISE EXCEPTION 'PAID_TERM_MUTATION_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'TEST_PAID_TERM_APPEND_ONLY' THEN RAISE;END IF;
 END;
 INSERT INTO qa_owner_approval_assertions VALUES('TEST paid annual term is immutable',true);
 BEGIN
  INSERT INTO public.enterprise_modular_test_paid_terms(
   stripe_event_id,organization_id,quote_id,quote_revision,
   checkout_session_id,stripe_subscription_id,stripe_invoice_id,evidence_kind,
   stripe_price_id,seat_count,annual_pretax_cents,
   verified_tax_cents,verified_total_cents,paid_through,stripe_livemode
  ) VALUES(v_event,v_org,v_quote,3,
   v_session,v_subscription,v_invoice,'paid_test',
   'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,
   0,480000,now()+interval '1 year',false);
  RAISE EXCEPTION 'DUPLICATE_PAID_TERM_ACCEPTED';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 INSERT INTO qa_owner_approval_assertions VALUES('TEST invoice evidence is idempotent by event ID',true);
 BEGIN
  INSERT INTO public.enterprise_modular_test_paid_terms(
   stripe_event_id,organization_id,quote_id,quote_revision,
   checkout_session_id,stripe_subscription_id,stripe_invoice_id,evidence_kind,
   stripe_price_id,seat_count,annual_pretax_cents,
   verified_tax_cents,verified_total_cents,paid_through,stripe_livemode
  ) VALUES('evt_QAForged'||replace(gen_random_uuid()::text,'-',''),v_org,v_quote,3,
   v_session,v_subscription,'in_QAForged'||replace(gen_random_uuid()::text,'-',''),'paid_test',
   'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,
   0,480000,now()+interval '1 year',false);
  RAISE EXCEPTION 'UNSIGNED_PAID_TERM_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM NOT IN ('TEST_PAID_TERM_EVENT_MISMATCH') AND SQLSTATE NOT IN ('23503')
  THEN RAISE;END IF;
 END;
 INSERT INTO qa_owner_approval_assertions VALUES('unsigned or unrelated invoice cannot create paid term',true);
 INSERT INTO public.enterprise_modular_test_payment_receipts(
  stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
  checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
  stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
 ) VALUES(v_event_tax,'invoice.paid','renewal_paid_test',v_org,v_quote,3,
  v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,
  v_subscription,v_invoice_tax,'mxn',false,now());
 BEGIN
  INSERT INTO public.enterprise_modular_test_paid_terms(
   stripe_event_id,organization_id,quote_id,quote_revision,
   checkout_session_id,stripe_subscription_id,stripe_invoice_id,evidence_kind,
   stripe_price_id,seat_count,annual_pretax_cents,
   verified_tax_cents,verified_total_cents,paid_through,stripe_livemode
  ) VALUES(v_event_tax,v_org,v_quote,3,
   v_session,v_subscription,v_invoice_tax,'renewal_paid_test',
   'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,
   2500,480000,now()+interval '1 year',false);
  RAISE EXCEPTION 'TAMPERED_TAX_TOTAL_ACCEPTED';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 INSERT INTO qa_owner_approval_assertions VALUES('tampered invoice tax total rejected',true);
END $qa$;
SELECT name,pass FROM qa_owner_approval_assertions ORDER BY name;
ROLLBACK;