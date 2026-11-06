-- QA only. All synthetic records are rolled back. Must never run on production.
BEGIN;
CREATE TEMP TABLE enterprise_test_evidence_assertions(name text primary key,pass boolean not null) ON COMMIT DROP;
DO $qa$
DECLARE
 v_org uuid;v_user uuid;v_quote uuid:=gen_random_uuid();v_key uuid:=gen_random_uuid();
 v_event text:='evt_QA'||replace(gen_random_uuid()::text,'-','');
 v_session text:='cs_test_QA'||replace(gen_random_uuid()::text,'-','');
 v_sub text:='sub_QA'||replace(gen_random_uuid()::text,'-','');
 v_created bigint:=(extract(epoch from clock_timestamp())*1000)::bigint;
 v_draft jsonb;
BEGIN
 SELECT m.organization_id,m.user_id INTO v_org,v_user
 FROM public.organization_memberships m
 JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 JOIN public.organizations o ON o.id=m.organization_id AND o.active
 JOIN auth.users u ON u.id=m.user_id
 WHERE m.active AND m.role IN ('admin','owner') LIMIT 1;
 IF v_user IS NULL THEN RAISE EXCEPTION 'QA_MANAGER_REQUIRED';END IF;
 v_draft:=jsonb_build_object('quoteId',v_quote,'organizationId',v_org,'revision',1,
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
 PERFORM public.enterprise_quote_commit(v_org,v_quote,gen_random_uuid(),v_user,0,'create',v_draft);
 INSERT INTO public.enterprise_modular_test_checkout_intents(
  request_key,organization_id,quote_id,quote_revision,created_by,
  stripe_price_id,seat_count,expected_total_cents,currency,expires_at
 ) VALUES(v_key,v_org,v_quote,1,v_user,
 'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,'mxn',now()+interval '30 minutes');
 INSERT INTO enterprise_test_evidence_assertions VALUES('intent references correct quote and tenant',true);
 BEGIN
  INSERT INTO public.enterprise_modular_test_checkout_intents(
   request_key,organization_id,quote_id,quote_revision,created_by,
   stripe_price_id,seat_count,expected_total_cents,currency,expires_at
  ) VALUES(v_key,v_org,v_quote,1,v_user,
   'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,'mxn',now()+interval '30 minutes');
  RAISE EXCEPTION 'DUPLICATE_INTENT_ACCEPTED';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 INSERT INTO enterprise_test_evidence_assertions VALUES('duplicate request key blocked',true);
 UPDATE public.enterprise_modular_test_checkout_intents SET checkout_session_id=v_session WHERE request_key=v_key;
 INSERT INTO enterprise_test_evidence_assertions VALUES('session association recorded once',true);
 BEGIN
  UPDATE public.enterprise_modular_test_checkout_intents SET checkout_session_id=v_session WHERE request_key=v_key;
  RAISE EXCEPTION 'SECOND_SESSION_UPDATE_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'TEST_CHECKOUT_INTENT_IMMUTABLE' THEN RAISE; END IF;
 END;
 INSERT INTO enterprise_test_evidence_assertions VALUES('session reassignment blocked',true);
 INSERT INTO public.enterprise_modular_test_payment_receipts(
  stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
  checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
  stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
 ) VALUES(v_event,'checkout.session.completed','checkout_observed',v_org,v_quote,1,
  v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,v_sub,null,'mxn',false,now());
 INSERT INTO enterprise_test_evidence_assertions VALUES('event receipt joins a bound intent',true);
 BEGIN
  INSERT INTO public.enterprise_modular_test_payment_receipts(
   stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
   checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
   stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
  ) VALUES(v_event,'checkout.session.completed','checkout_observed',v_org,v_quote,1,
   v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,v_sub,null,'mxn',false,now());
  RAISE EXCEPTION 'DUPLICATE_EVENT_ACCEPTED';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 INSERT INTO enterprise_test_evidence_assertions VALUES('duplicate stripe event blocked',true);
 BEGIN
  UPDATE public.enterprise_modular_test_payment_receipts SET evidence_kind='paid_test' WHERE stripe_event_id=v_event;
  RAISE EXCEPTION 'RECEIPT_MUTATION_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'TEST_RECEIPT_APPEND_ONLY' THEN RAISE; END IF;
 END;
 INSERT INTO enterprise_test_evidence_assertions VALUES('receipt history append only',true);
 BEGIN
  INSERT INTO public.enterprise_modular_test_payment_receipts(
   stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
   checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
   stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
  ) VALUES('evt_AnotherQA'||replace(gen_random_uuid()::text,'-',''),
   'checkout.session.completed','checkout_observed',v_org,v_quote,1,
   v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',7,480000,v_sub,null,'mxn',false,now());
  RAISE EXCEPTION 'FORGED_SEAT_COUNT_ACCEPTED';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 INSERT INTO enterprise_test_evidence_assertions VALUES('forged seat count blocked by composite FK',true);

INSERT INTO public.enterprise_modular_test_payment_receipts(
 stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
 checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
 stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
) VALUES('evt_QALife'||replace(gen_random_uuid()::text,'-',''),'invoice.payment_failed','payment_failed_test',v_org,v_quote,1,
 v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,v_sub,'in_QAFailed'||replace(v_quote::text,'-',''),'mxn',false,now());
INSERT INTO public.enterprise_modular_test_payment_receipts(
 stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
 checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
 stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
) VALUES('evt_QALife'||replace(gen_random_uuid()::text,'-',''),'invoice.payment_failed','payment_failed_test',v_org,v_quote,1,
 v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,v_sub,'in_QAFailed'||replace(v_quote::text,'-',''),'mxn',false,now());
INSERT INTO enterprise_test_evidence_assertions VALUES('separate failed attempts per invoice retained',true);
INSERT INTO public.enterprise_modular_test_payment_receipts(
 stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
 checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
 stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
) VALUES('evt_QALife'||replace(gen_random_uuid()::text,'-',''),'invoice.paid','paid_test',v_org,v_quote,1,
 v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,v_sub,'in_QAPaidA'||replace(v_quote::text,'-',''),'mxn',false,now());
BEGIN
 INSERT INTO public.enterprise_modular_test_payment_receipts(
 stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
 checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
 stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
) VALUES('evt_QALife'||replace(gen_random_uuid()::text,'-',''),'invoice.paid','renewal_paid_test',v_org,v_quote,1,
 v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,v_sub,'in_QAPaidA'||replace(v_quote::text,'-',''),'mxn',false,now());
 RAISE EXCEPTION 'DUPLICATE_PAID_INVOICE_ACCEPTED';
EXCEPTION WHEN unique_violation THEN NULL;
END;
INSERT INTO enterprise_test_evidence_assertions VALUES('one paid receipt per invoice',true);
INSERT INTO public.enterprise_modular_test_payment_receipts(
 stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
 checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
 stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
) VALUES('evt_QALife'||replace(gen_random_uuid()::text,'-',''),'invoice.paid','renewal_paid_test',v_org,v_quote,1,
 v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,v_sub,'in_QAPaidB'||replace(v_quote::text,'-',''),'mxn',false,now());
INSERT INTO enterprise_test_evidence_assertions VALUES('separate annual renewal invoice accepted',true);
INSERT INTO public.enterprise_modular_test_payment_receipts(
 stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
 checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
 stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
) VALUES('evt_QALife'||replace(gen_random_uuid()::text,'-',''),'customer.subscription.updated','cancellation_scheduled_test',v_org,v_quote,1,
 v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,v_sub,null,'mxn',false,now());
INSERT INTO public.enterprise_modular_test_payment_receipts(
 stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
 checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
 stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
) VALUES('evt_QALife'||replace(gen_random_uuid()::text,'-',''),'customer.subscription.updated','cancellation_reversed_test',v_org,v_quote,1,
 v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,v_sub,null,'mxn',false,now());
INSERT INTO public.enterprise_modular_test_payment_receipts(
 stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
 checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
 stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
) VALUES('evt_QALife'||replace(gen_random_uuid()::text,'-',''),'customer.subscription.deleted','canceled_test',v_org,v_quote,1,
 v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,v_sub,null,'mxn',false,now());
INSERT INTO enterprise_test_evidence_assertions VALUES('scheduled reversal and canceled events accepted',true);
BEGIN
 INSERT INTO public.enterprise_modular_test_payment_receipts(
 stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,
 checkout_session_id,stripe_price_id,seat_count,expected_total_cents,
 stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode,stripe_event_created
) VALUES('evt_QALife'||replace(gen_random_uuid()::text,'-',''),'customer.subscription.deleted','paid_test',v_org,v_quote,1,
 v_session,'price_1UYP5q2M1CexOW4y7WYeZwP3',5,480000,v_sub,null,'mxn',false,now());
 RAISE EXCEPTION 'INVALID_CANCEL_EVIDENCE_ACCEPTED';
EXCEPTION WHEN check_violation THEN NULL;
END;
INSERT INTO enterprise_test_evidence_assertions VALUES('invalid subscription event kind rejected',true);
END $qa$;
SELECT name,pass FROM enterprise_test_evidence_assertions ORDER BY name;
ROLLBACK;