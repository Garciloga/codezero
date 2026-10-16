-- QA-only repeatable smoke. Writes synthetic financial events, then always ROLLBACK.
-- Run exclusively against Supabase garciloga-qa; never against production.
BEGIN;
SET LOCAL statement_timeout='20s';
DO $qa_smoke$
DECLARE
 actor_id uuid;
 key_entry uuid:=gen_random_uuid();
 key_payment uuid:=gen_random_uuid();
 key_obligation uuid:=gen_random_uuid();
 entry_id uuid;
 replay_id uuid;
 ob_id uuid;
 paid numeric;
 n integer;
 conflicted boolean:=false;
BEGIN
 SELECT p.id INTO actor_id FROM public.profiles p WHERE p.status='active' ORDER BY p.created_at LIMIT 1;
 IF actor_id IS NULL THEN RAISE EXCEPTION 'NO_QA_ACTOR'; END IF;
 entry_id:=public.finance_create_manual_entry(current_date,'expense','QA synthetic rollback entry',100,0.16,16,false,'none',0,0,actor_id,key_entry);
 replay_id:=public.finance_create_manual_entry(current_date,'expense','QA synthetic rollback entry',100,0.16,16,false,'none',0,0,actor_id,key_entry);
 IF entry_id IS NULL OR entry_id<>replay_id THEN RAISE EXCEPTION 'ENTRY_REPLAY_WRONG_ID'; END IF;
 BEGIN
  PERFORM public.finance_create_manual_entry(current_date,'expense','QA synthetic rollback entry',101,0.16,16.16,false,'none',0,0,actor_id,key_entry);
 EXCEPTION WHEN unique_violation THEN conflicted:=true; END;
 IF NOT conflicted THEN RAISE EXCEPTION 'ENTRY_CONFLICT_NOT_REJECTED'; END IF;
 SELECT count(*) INTO n FROM public.finance_entries f WHERE f.id=entry_id;
 IF n<>1 THEN RAISE EXCEPTION 'ENTRY_COUNT_BAD'; END IF;
 SELECT count(*) INTO n FROM public.admin_audit_log a WHERE a.action='finance_entry_manual_created' AND a.target_id=entry_id::text;
 IF n<>1 THEN RAISE EXCEPTION 'ENTRY_AUDIT_COUNT_BAD'; END IF;
 ob_id:=public.finance_create_manual_obligation('payable','QA synthetic provider','QA synthetic rollback obligation',300,current_date+7,actor_id,key_obligation);
 IF public.finance_create_manual_obligation('payable','QA synthetic provider','QA synthetic rollback obligation',300,current_date+7,actor_id,key_obligation)<>ob_id
 THEN RAISE EXCEPTION 'OBLIGATION_REPLAY_BAD'; END IF;
 conflicted:=false;
 BEGIN
  PERFORM public.finance_create_manual_obligation('payable','QA synthetic provider','QA synthetic rollback obligation',301,current_date+7,actor_id,key_obligation);
 EXCEPTION WHEN unique_violation THEN conflicted:=true; END;
 IF NOT conflicted THEN RAISE EXCEPTION 'OBLIGATION_CHANGE_ACCEPTED'; END IF;
 SELECT paid_total INTO paid FROM public.finance_record_manual_payment(ob_id,120,current_date,actor_id,key_payment);
 IF paid<>120 THEN RAISE EXCEPTION 'PAYMENT_TOTAL_BAD'; END IF;
 -- Replay a creation AFTER payment: only immutable creation inputs count.
 IF public.finance_create_manual_obligation('payable','QA synthetic provider','QA synthetic rollback obligation',300,current_date+7,actor_id,key_obligation)<>ob_id
 THEN RAISE EXCEPTION 'OBLIGATION_REPLAY_AFTER_PAYMENT_BAD'; END IF;
 SELECT paid_total INTO paid FROM public.finance_record_manual_payment(ob_id,120,current_date,actor_id,key_payment);
 IF paid<>120 THEN RAISE EXCEPTION 'PAYMENT_REPLAY_BAD'; END IF;
 conflicted:=false;
 BEGIN
  PERFORM public.finance_record_manual_payment(ob_id,121,current_date,actor_id,key_payment);
 EXCEPTION WHEN unique_violation THEN conflicted:=true; END;
 IF NOT conflicted THEN RAISE EXCEPTION 'PAYMENT_CONFLICT_NOT_REJECTED'; END IF;
 SELECT count(*) INTO n FROM public.finance_obligation_payments f WHERE f.obligation_id=ob_id;
 IF n<>1 THEN RAISE EXCEPTION 'PAYMENT_COUNT_BAD'; END IF;
 SELECT count(*) INTO n FROM public.admin_audit_log a WHERE a.action='finance_obligation_payment' AND a.target_id=ob_id::text;
 IF n<>1 THEN RAISE EXCEPTION 'PAYMENT_AUDIT_COUNT_BAD'; END IF;
END
$qa_smoke$;
ROLLBACK;
SELECT jsonb_build_object(
 'entries_empty',(select count(*)=0 from public.finance_entries),
 'obligations_empty',(select count(*)=0 from public.finance_obligations),
 'payments_empty',(select count(*)=0 from public.finance_obligation_payments),
 'finance_audit_empty',(select count(*)=0 from public.admin_audit_log where action like 'finance_%')
) as qa_smoke_rolled_back;
