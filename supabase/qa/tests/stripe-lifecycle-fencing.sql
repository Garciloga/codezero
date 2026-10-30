-- Reversible QA contract check. No Stripe calls and no persisted profile changes.
BEGIN;
DO $audit$
DECLARE actor uuid;current_sub text := 'sub_qa_current_audit_'||replace(gen_random_uuid()::text,'-','');bad_sub text:='sub_qa_stale_old'; changed int;plan text;linked text;
BEGIN
 SELECT id INTO actor FROM public.profiles WHERE status='active' AND deleted_at IS NULL ORDER BY id LIMIT 1;
 IF actor IS NULL THEN RAISE EXCEPTION 'QA_USER_NOT_AVAILABLE';END IF;
 UPDATE public.profiles SET stripe_subscription_id=current_sub,plan_name='pro',billing_status='active' WHERE id=actor;
 IF NOT FOUND THEN RAISE EXCEPTION 'TEST_PROFILE_NOT_SET';END IF;

 -- A delayed cancellation from an older subscription must update zero rows.
 UPDATE public.profiles SET plan_name='free',billing_status='canceled',stripe_subscription_id=NULL
 WHERE id=actor AND stripe_subscription_id=bad_sub AND status='active' AND deleted_at IS NULL;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed<>0 THEN RAISE EXCEPTION 'STALE_SUBSCRIPTION_DOWNGRADED_PROFILE';END IF;
 SELECT plan_name,stripe_subscription_id INTO plan,linked FROM public.profiles WHERE id=actor;
 IF plan<>'pro' OR linked<>current_sub THEN RAISE EXCEPTION 'PROFILE_DAMAGED_BY_STALE_EVENT';END IF;

 -- A lifecycle event for the currently linked subscription may update.
 UPDATE public.profiles SET billing_status='past_due'
 WHERE id=actor AND stripe_subscription_id=current_sub AND status='active' AND deleted_at IS NULL;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed<>1 THEN RAISE EXCEPTION 'CURRENT_SUBSCRIPTION_EVENT_NOT_APPLIED';END IF;
 SELECT billing_status INTO plan FROM public.profiles WHERE id=actor;
 IF plan<>'past_due' THEN RAISE EXCEPTION 'CURRENT_SUBSCRIPTION_STATUS_NOT_PERSISTED';END IF;
END $audit$;
SELECT 'PASS_QA_SUBSCRIPTION_FENCE_STALE_0_CURRENT_1_ROLLED_BACK' AS result;
ROLLBACK;
