-- QA-only real entitlement activation smoke; all data is synthetic and ROLLED BACK.
BEGIN;
CREATE TEMP TABLE qa_modular_activation_checks(name text PRIMARY KEY,pass boolean NOT NULL);
DO $qa$
DECLARE
 v_org uuid;v_manager uuid;v_owner uuid;v_quote uuid:=gen_random_uuid();
 v_now bigint:=(extract(epoch from clock_timestamp())*1000)::bigint;
 v_draft jsonb;v_sent jsonb;v_approved jsonb;v_out jsonb;
 v_request uuid:=gen_random_uuid();v_invoice text:='in_QAActivation'||replace(gen_random_uuid()::text,'-','');
 v_session text:='cs_test_QAActivation'||replace(gen_random_uuid()::text,'-','');
 v_subscription text:='sub_QAActivation'||replace(gen_random_uuid()::text,'-','');
 v_event text:='evt_QAActivation'||replace(gen_random_uuid()::text,'-','');
BEGIN
 SELECT m.user_id INTO v_manager FROM public.organization_memberships m
 JOIN public.organizations o ON o.id=m.organization_id AND o.active
 JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 JOIN auth.users u ON u.id=m.user_id AND u.email_confirmed_at IS NOT NULL
 WHERE m.active AND m.role IN ('owner','admin')
 AND NOT EXISTS(SELECT 1 FROM public.platform_internal_organizations i
   WHERE i.organization_id=m.organization_id AND i.enabled)
 LIMIT 1;
 SELECT i.platform_owner_id INTO v_owner
 FROM public.platform_internal_organizations i
 JOIN public.profiles p ON p.id=i.platform_owner_id AND p.role='owner' AND p.status='active'
 JOIN auth.users u ON u.id=i.platform_owner_id AND u.email_confirmed_at IS NOT NULL
 WHERE i.enabled AND i.internal_key='garciloga_platform' LIMIT 1;
 IF v_owner IS NULL OR v_manager IS NULL THEN
  RAISE EXCEPTION 'QA_VERIFIED_PARTICIPANTS_UNAVAILABLE';
 END IF;
 INSERT INTO public.organizations(name,active)
 VALUES('QA Modular Activation Rollback '||v_quote::text,true)
 RETURNING id INTO v_org;
 INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role,active)
 VALUES(v_org,v_manager,'QA Synthetic Buyer','admin',true);

 v_draft:=jsonb_build_object(
  'quoteId',v_quote,'organizationId',v_org,'revision',1,
  'createdAtEpochMs',v_now,'expiresAtEpochMs',v_now+14*86400000,
  'state','draft','updatedAtEpochMs',v_now,
  'request',jsonb_build_object('base','enterprise','seats',5,'bundle',null,'modules',jsonb_build_array()),
  'quote',jsonb_build_object(
   'proposalVersion','enterprise-modular-proposal-2026-11-05',
   'status','draft_owner_approval_required','currency','MXN','billingInterval','year',
   'seats',5,'base','enterprise','bundle',null,'moduleKeys',jsonb_build_array(),
   'monthlyPerSeatCents',4000,'monthlyEquivalentCents',20000,'annualPrepayCents',240000,
   'excludesTax',true,'requiresOwnerApproval',true,'grantsEntitlements',false),
  'customerConsentAtEpochMs',null,'customerConsentBy',null,
  'submittedAtEpochMs',null,'ownerApprovedAtEpochMs',null,'ownerApprovedBy',null,'decisionReason',null
 );
 v_out:=public.enterprise_quote_commit(v_org,v_quote,gen_random_uuid(),v_manager,0,'create',v_draft);
 IF v_out->>'state'<>'draft' THEN RAISE EXCEPTION 'QA_DRAFT_NOT_CREATED';END IF;
 v_sent:=v_draft||jsonb_build_object('revision',2,'state','submitted',
  'submittedAtEpochMs',v_now+100,'customerConsentAtEpochMs',v_now+100,
  'customerConsentBy',v_manager,'updatedAtEpochMs',v_now+100);
 v_out:=public.enterprise_quote_commit(v_org,v_quote,gen_random_uuid(),v_manager,1,'submit',v_sent);
 IF v_out->>'state'<>'submitted' THEN RAISE EXCEPTION 'QA_QUOTE_NOT_SUBMITTED';END IF;
 v_approved:=v_sent||jsonb_build_object('revision',3,'state','owner_approved',
  'ownerApprovedAtEpochMs',v_now+200,'ownerApprovedBy',v_owner,'updatedAtEpochMs',v_now+200);
 v_out:=public.enterprise_quote_commit(v_org,v_quote,gen_random_uuid(),v_owner,2,'approve',v_approved);
 IF v_out->>'state'<>'owner_approved' THEN RAISE EXCEPTION 'QA_OWNER_NOT_APPROVED';END IF;
 INSERT INTO qa_modular_activation_checks VALUES('real roles consent and approve synthetic quote',true);

 BEGIN
  PERFORM public.enterprise_modular_qa_apply_paid_contract(v_org,v_quote,3,v_invoice,v_request,v_owner);
  RAISE EXCEPTION 'ACTIVATED_WITHOUT_PAYMENT';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'QA_ACTIVATION_PAID_INVOICE_MISMATCH' THEN RAISE;END IF;
 END;
 INSERT INTO qa_modular_activation_checks VALUES('no verified paid invoice means no rights',true);

 INSERT INTO public.enterprise_modular_test_checkout_intents(
  request_key,organization_id,quote_id,quote_revision,created_by,stripe_price_id,
  seat_count,expected_total_cents,currency,checkout_session_id,expires_at)
 VALUES(gen_random_uuid(),v_org,v_quote,3,v_manager,
  'price_1UYP5q2M1CexOW4y7WYeZwP3',5,240000,'mxn',v_session,now()+interval '30 minutes');
 INSERT INTO public.enterprise_modular_test_payment_receipts(
  stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
  checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
  stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created)
 VALUES(v_event,'invoice.paid','paid_test',v_org,v_quote,3,
  v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,240000,
  v_subscription,v_invoice,'mxn',false,now());
 INSERT INTO public.enterprise_modular_test_paid_terms(
  stripe_event_id,organization_id,quote_id,quote_revision,checkout_session_id,
  stripe_subscription_id,stripe_invoice_id,evidence_kind,stripe_price_id,seat_count,
  annual_pretax_cents,verified_tax_cents,verified_total_cents,paid_through,stripe_livemode)
 VALUES(v_event,v_org,v_quote,3,v_session,v_subscription,v_invoice,
  'paid_test','price_1UYP5q2M1CexOW4y7WYeZwP3',5,240000,0,240000,
  now()+interval '1 year',false);

 BEGIN
  PERFORM public.enterprise_modular_qa_apply_paid_contract(v_org,v_quote,3,v_invoice,v_request,v_owner);
  RAISE EXCEPTION 'ACTIVATED_WITHOUT_CERTIFICATION';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'QA_ACTIVATION_MODULE_NOT_CERTIFIED:base:enterprise' THEN RAISE;END IF;
 END;
 INSERT INTO qa_modular_activation_checks VALUES('uncertified bundle cannot grant customer rights',true);

 INSERT INTO public.enterprise_modular_qa_certifications(
  proposal_version,proposal_key,catalog_key,catalog_version,entitlement_keys,
  certified,certified_by,certified_at,certification_note)
 SELECT 'enterprise-modular-proposal-2026-11-05','base:enterprise',
  m.key,m.catalog_version,m.entitlement_keys,true,v_owner,now(),
  'QA synthetic owner-approved base certification for rollback-only entitlement test'
 FROM public.commercial_modules m WHERE m.key='plan_enterprise';
 IF NOT FOUND THEN RAISE EXCEPTION 'BASE_CATALOG_MISSING';END IF;
 INSERT INTO qa_modular_activation_checks VALUES('explicit mapping matches canonical company base entitlements',true);
 BEGIN
  UPDATE public.enterprise_modular_qa_certifications
   SET certification_note='Changed after signoff'
  WHERE proposal_key='base:enterprise' AND certified;
  RAISE EXCEPTION 'SIGNED_MAPPING_UPDATED';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'QA_CERTIFICATION_ALREADY_FINAL' THEN RAISE;END IF;
 END;
 INSERT INTO qa_modular_activation_checks VALUES('certified module mapping cannot be rewritten',true);
 BEGIN
  DELETE FROM public.enterprise_modular_qa_certifications
  WHERE proposal_key='base:enterprise' AND certified;
  RAISE EXCEPTION 'SIGNED_MAPPING_DELETED';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'QA_CERTIFICATION_DELETE_FORBIDDEN' THEN RAISE;END IF;
 END;
 INSERT INTO qa_modular_activation_checks VALUES('certified module mapping cannot be deleted',true);


 BEGIN
  PERFORM public.enterprise_modular_qa_apply_paid_contract(v_org,v_quote,3,v_invoice,v_request,v_manager);
  RAISE EXCEPTION 'MANAGER_ACTIVATED_PAID_CONTRACT';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'QA_ACTIVATION_VERIFIED_OWNER_REQUIRED' THEN RAISE;END IF;
 END;
 INSERT INTO qa_modular_activation_checks VALUES('client manager cannot activate paid permissions',true);

 INSERT INTO public.organization_module_entitlements(
  organization_id,entitlement_key,seat_limit,valid_until,active,sources)
 VALUES(v_org,'existing_paid_trial',5,now()+interval '6 months',true,ARRAY['legacy']);
 BEGIN
  PERFORM public.enterprise_modular_qa_apply_paid_contract(v_org,v_quote,3,v_invoice,v_request,v_owner);
  RAISE EXCEPTION 'EXISTING_RIGHTS_WERE_OVERWRITTEN';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'QA_ACTIVATION_LEGACY_MIGRATION_REQUIRED' THEN RAISE;END IF;
 END;
 DELETE FROM public.organization_module_entitlements
 WHERE organization_id=v_org AND entitlement_key='existing_paid_trial';
 INSERT INTO qa_modular_activation_checks VALUES('pre-existing licenses block duplicate contract activation',true);

 v_out:=public.enterprise_modular_qa_apply_paid_contract(v_org,v_quote,3,v_invoice,v_request,v_owner);
 IF v_out->>'state'<>'applied' OR (v_out->>'entitlementCount')::integer<>2 THEN
  RAISE EXCEPTION 'QA_CERTIFIED_ENTITLEMENTS_NOT_GRANTED';
 END IF;
 IF (SELECT count(*) FROM public.organization_module_entitlements
     WHERE organization_id=v_org AND active AND seat_limit=5
       AND entitlement_key IN ('plan_enterprise','company_workspace'))<>2
 THEN RAISE EXCEPTION 'QA_ENTITLEMENTS_NOT_WRITTEN_ATOMICALLY';END IF;
 INSERT INTO qa_modular_activation_checks VALUES('certified TEST contract atomically grants exact existing QA rights',true);

 v_out:=public.enterprise_modular_qa_apply_paid_contract(v_org,v_quote,3,v_invoice,v_request,v_owner);
 IF v_out->>'state'<>'already_applied' OR
    (SELECT count(*) FROM public.enterprise_modular_qa_activations
      WHERE organization_id=v_org)<>1
 THEN RAISE EXCEPTION 'QA_ACTIVATION_REPLAY_DUPLICATE'; END IF;
 INSERT INTO qa_modular_activation_checks VALUES('same authorization replay does not duplicate rights or contracts',true);

 BEGIN
  PERFORM public.enterprise_modular_qa_apply_paid_contract(v_org,v_quote,3,v_invoice,gen_random_uuid(),v_owner);
  RAISE EXCEPTION 'QA_SECOND_ACTIVATION_ALLOWED';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'QA_ACTIVATION_ORGANIZATION_ALREADY_ACTIVATED' THEN RAISE;END IF;
 END;
 INSERT INTO qa_modular_activation_checks VALUES('second activation request blocked even for same company',true);

 IF has_function_privilege('anon',
   'public.enterprise_modular_qa_apply_paid_contract(uuid,uuid,integer,text,uuid,uuid)','EXECUTE')
   OR has_function_privilege('authenticated',
   'public.enterprise_modular_qa_apply_paid_contract(uuid,uuid,integer,text,uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'QA_ACTIVATION_RPC_PUBLICLY_EXECUTABLE';END IF;
 INSERT INTO qa_modular_activation_checks VALUES('RPC is not executable by anonymous or signed-in browser roles',true);
END $qa$;
SELECT name,pass FROM qa_modular_activation_checks ORDER BY name;
ROLLBACK;