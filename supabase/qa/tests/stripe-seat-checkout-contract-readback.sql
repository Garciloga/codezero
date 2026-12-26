-- Simulates only database persistence/readback, not a real Stripe delivery.
-- Uses an existing QA identity, creates a fake organization, order, and contract,
-- and rolls every synthetic change back.
BEGIN;
DO $audit$
DECLARE actor uuid;org uuid;ord uuid;sid text:='sub_qa_'||replace(gen_random_uuid()::text,'-','');
 valid integer;
BEGIN
 SELECT id INTO actor FROM public.profiles WHERE status='active' AND deleted_at IS NULL ORDER BY id LIMIT 1;
 IF actor IS NULL THEN RAISE EXCEPTION 'MISSING_QA_ACCOUNT';END IF;
 INSERT INTO public.organizations(name) VALUES('QA paid seats rollback') RETURNING id INTO org;
 INSERT INTO public.company_seat_orders
  (requester_id,organization_id,company_name,plan_name,requested_seats,stripe_subscription_id,stripe_customer_id,status)
 VALUES(actor,org,'QA paid seats rollback','pro',5,sid,'cus_qa_only','active') RETURNING id INTO ord;
 INSERT INTO public.organization_contracts
  (organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
 VALUES(org,sid,5,'pro',now()+interval '30 days',true,actor);
 SELECT count(*) INTO valid FROM public.company_seat_orders o
 JOIN public.organization_contracts c ON c.organization_id=o.organization_id
 WHERE o.id=ord AND o.requester_id=actor AND o.stripe_subscription_id=sid
   AND o.stripe_customer_id='cus_qa_only' AND o.status='active'
   AND c.reference=sid AND c.active=true;
 IF valid<>1 THEN RAISE EXCEPTION 'PAID_COMPANY_READBACK_MISSING';END IF;
 UPDATE public.organization_contracts SET active=false WHERE organization_id=org;
 SELECT count(*) INTO valid FROM public.company_seat_orders o
 JOIN public.organization_contracts c ON c.organization_id=o.organization_id
 WHERE o.id=ord AND o.stripe_subscription_id=sid AND c.reference=sid AND c.active=true;
 IF valid<>0 THEN RAISE EXCEPTION 'INACTIVE_CONTRACT_INCORRECTLY_VALID';END IF;
END $audit$;
SELECT 'PASS_QA_SEAT_ORDER_CONTRACT_READBACK_ROLLBACK' result;
ROLLBACK;
