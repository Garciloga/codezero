-- QA ONLY: Supabase project lfbviwinvgcydgcpfezp; no Stripe API calls.
-- Prove lifecycle update SQL cannot overwrite a newer subscription or another customer.
BEGIN;
DO $audit$
DECLARE actor uuid; old_sub text:='sub_qa_old_'||left(replace(gen_random_uuid()::text,'-',''),15);
 latest_sub text:='sub_qa_new_'||left(replace(gen_random_uuid()::text,'-',''),15);
 buyer text:='cus_qa_tutor_'||left(replace(gen_random_uuid()::text,'-',''),15);
 affected integer; stored_status text; stored_sub text;
BEGIN
 SELECT id INTO actor FROM public.profiles
 WHERE status='active' AND deleted_at IS NULL ORDER BY id LIMIT 1;
 IF actor IS NULL THEN RAISE EXCEPTION 'NO_ACTIVE_QA_USER'; END IF;
 INSERT INTO public.account_addons(user_id,addon_key,catalog_key,status,stripe_customer_id,stripe_subscription_id,current_price_id)
 VALUES(actor,'ai_tutor','ai_tutor','active',buyer,latest_sub,'price_qa_latest');

 -- A stale cancellation with the OLD ID must not revoke the new subscription.
 UPDATE public.account_addons SET status='canceled',current_price_id='price_qa_old'
 WHERE user_id=actor AND addon_key='ai_tutor'
 AND stripe_customer_id=buyer AND stripe_subscription_id=old_sub;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>0 THEN RAISE EXCEPTION 'STALE_TUTOR_EVENT_CHANGED_CURRENT_SUBSCRIPTION'; END IF;

 -- Correct subscription but wrong Stripe customer must not change the entitlement.
 UPDATE public.account_addons SET status='canceled'
 WHERE user_id=actor AND addon_key='ai_tutor'
 AND stripe_customer_id='cus_qa_other' AND stripe_subscription_id=latest_sub;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>0 THEN RAISE EXCEPTION 'CROSS_CUSTOMER_TUTOR_EVENT_CHANGED_ENTITLEMENT'; END IF;

 SELECT status,stripe_subscription_id INTO stored_status,stored_sub
 FROM public.account_addons WHERE user_id=actor AND addon_key='ai_tutor';
 IF stored_status<>'active' OR stored_sub<>latest_sub THEN
  RAISE EXCEPTION 'TUTOR_ENTITLEMENT_CORRUPTED_BY_STALE_EVENT';
 END IF;

 -- The matching current lifecycle event remains valid.
 UPDATE public.account_addons SET status='past_due'
 WHERE user_id=actor AND addon_key='ai_tutor'
 AND stripe_customer_id=buyer AND stripe_subscription_id=latest_sub;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RAISE EXCEPTION 'CURRENT_TUTOR_SUBSCRIPTION_NOT_UPDATED'; END IF;
END $audit$;
SELECT 'PASS_QA_TUTOR_STALE_0_WRONG_CUSTOMER_0_CURRENT_1_ROLLBACK' AS result;
ROLLBACK;
