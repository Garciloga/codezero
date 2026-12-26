-- Run only on Supabase QA project lfbviwinvgcydgcpfezp.
-- All fixture rows are rolled back.
BEGIN;
DO $audit$
DECLARE a uuid;b uuid; sub text:='sub_qa_'||replace(gen_random_uuid()::text,'-','');n int;denied boolean:=false;
BEGIN
 SELECT id INTO a FROM public.profiles WHERE status='active' AND deleted_at IS NULL AND role='user' ORDER BY id LIMIT 1;
 SELECT id INTO b FROM public.profiles WHERE status='active' AND deleted_at IS NULL AND role='user' AND id<>a ORDER BY id LIMIT 1;
 IF a IS NULL OR b IS NULL THEN RAISE EXCEPTION 'NEED_TWO_ACTIVE_QA_USERS';END IF;
 INSERT INTO public.account_addons(user_id,addon_key,catalog_key,status,stripe_subscription_id,stripe_customer_id,paid_until)
 VALUES(a,'opportunities','opportunities','active',sub,'cus_qa_only',now()+interval '30 days');
 PERFORM set_config('request.jwt.claim.role','authenticated',true);
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 SELECT count(*) INTO n FROM public.account_addons WHERE addon_key='opportunities' AND user_id=a;
 IF n<>0 THEN RAISE EXCEPTION 'CROSS_USER_READ_LEAK'; END IF;
 BEGIN
  INSERT INTO public.account_addons(user_id,addon_key,status) VALUES(b,'opportunities','active');
 EXCEPTION WHEN insufficient_privilege THEN denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'CLIENT_DIRECT_WRITE_PERMITTED'; END IF;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 SELECT count(*) INTO n FROM public.account_addons WHERE addon_key='opportunities' AND user_id=a;
 IF n<>1 THEN RAISE EXCEPTION 'OWNER_COULD_NOT_READ'; END IF;
 EXECUTE 'RESET ROLE';
 EXECUTE 'SET LOCAL ROLE service_role';
 UPDATE public.account_addons SET status='canceled' WHERE user_id=a AND addon_key='opportunities';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'SERVICE_ROLE_WRITE_FAILED';END IF;
 EXECUTE 'RESET ROLE';
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 SELECT count(*) INTO n FROM public.account_addons WHERE addon_key='opportunities' AND status='canceled' AND user_id=a;
 IF n<>1 THEN RAISE EXCEPTION 'OWNER_CANNOT_SEE_CANCELED_ADDON';END IF;
 EXECUTE 'RESET ROLE';
END $audit$;
SELECT 'PASS_QA_ADDON_OWNER_RLS_CROSS_USER_DENIAL_AND_SERVICE_WRITE_ROLLBACK' result;
ROLLBACK;
