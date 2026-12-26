-- QA-only transactional contract smoke. Requires privileged QA DB access.
-- NO real checkout, no external email, no persisted rows, no auth mutation.
-- Test fixture marks a payment paid directly *inside a ROLLBACK transaction* solely to
-- verify paid-only guards; it never certifies the real Stripe webhook.
BEGIN;
DO $$
DECLARE u uuid;a uuid;r uuid;i uuid;s uuid;
BEGIN
 SELECT id INTO u FROM auth.users ORDER BY created_at LIMIT 1;
 IF u IS NULL THEN RAISE EXCEPTION 'QA_FIXTURE_AUTH_MISSING';END IF;
 INSERT INTO public.talent_od_accounts(owner_user_id,company_name,legal_name,contact_name,contact_email,authorized_to_contract)
 VALUES(u,'QA ROLLBACK ONLY','QA Fixture Legal','QA Inspector','rollback@example.invalid',true)
 RETURNING id INTO a;
 INSERT INTO public.talent_od_requests(account_id,owner_user_id,request_key,service,position_title,
  openings,confidentiality,salary_min,salary_max,brief,status)
 VALUES(a,u,gen_random_uuid(),'talent_per_use','Customer Success',1,'strict',10000,20000,'{}'::jsonb,'accepted')
 RETURNING id INTO r;
 INSERT INTO public.talent_od_payments(request_id,purpose,net_cents,currency,quote_hash)
 VALUES(r,'talent_per_use',250000,'MXN',repeat('a',64));
 BEGIN
  INSERT INTO public.talent_od_exercises(request_id,owner_user_id,prompt,rubric)
  VALUES(r,u,repeat('Escenario profesional y resultados verificables. ',3),
   '[{"name":"Competencias técnicas","weight":50},{"name":"Resolución de casos","weight":50}]'::jsonb);
  RAISE EXCEPTION 'QA_FAIL_UNPAID_EXERCISE';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM='QA_FAIL_UNPAID_EXERCISE' OR
   POSITION('TALENT_OD_PAID_EVALUATION_REQUIRED' IN SQLERRM)=0 THEN RAISE;END IF;
 END;
 UPDATE public.talent_od_payments SET status='paid',stripe_checkout_id='cs_test_rollback',
  expires_at=now()+interval '1 day',paid_at=now(),webhook_event_id='evt_rollback',
  tax_cents=40000,total_cents=290000 WHERE request_id=r;
 INSERT INTO public.talent_od_exercises(request_id,owner_user_id,prompt,rubric)
 VALUES(r,u,repeat('Escenario profesional y resultados verificables. ',3),
  '[{"name":"Competencias técnicas","weight":50},{"name":"Resolución de casos","weight":50}]'::jsonb);
 INSERT INTO public.talent_od_evaluation_invites(request_id,owner_user_id,candidate_code,email_hash,invite_hash,expires_at,issued_by)
 VALUES(r,u,'QA SAMPLE',repeat('b',64),repeat('c',64),now()+interval '14 days',u)
 RETURNING id INTO i;
 UPDATE public.talent_od_evaluation_invites SET status='accepted',accepted_by=u,
  accepted_at=now(),consent_expires_at=now()+interval '90 days' WHERE id=i;
 BEGIN
  UPDATE public.talent_od_exercises SET prompt=repeat('Intento de manipular la rúbrica. ',4) WHERE request_id=r;
  RAISE EXCEPTION 'QA_FAIL_MUTABLE_RUBRIC';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM='QA_FAIL_MUTABLE_RUBRIC' OR POSITION('TALENT_OD_EXERCISE_LOCKED' IN SQLERRM)=0 THEN RAISE;END IF;
 END;
 INSERT INTO public.talent_od_evaluation_responses(request_id,invite_id,candidate_user_id,answer)
 VALUES(r,i,u,repeat('Justificación profesional de las decisiones con evidencia. ',4))
 RETURNING id INTO s;
 INSERT INTO public.talent_od_evaluation_reviews(request_id,response_id,reviewer_user_id,rubric,ratings,weighted_score)
 VALUES(r,s,u,'[{"name":"Competencias técnicas","weight":50},{"name":"Resolución de casos","weight":50}]'::jsonb,
  '[{"name":"Competencias técnicas","weight":50,"score":80,"evidence":"Ejercicio técnico observado y documentado"},{"name":"Resolución de casos","weight":50,"score":80,"evidence":"Evidencia de análisis y resultado medible"}]'::jsonb,80);
 UPDATE public.talent_od_requests SET status='closed' WHERE id=r;
 UPDATE public.talent_od_evaluation_invites SET status='revoked',revoked_at=now() WHERE id=i;
 IF (SELECT status FROM public.talent_od_evaluation_invites WHERE id=i)<>'revoked'
  THEN RAISE EXCEPTION 'QA_FAIL_REVOKE_AFTER_CLOSE';END IF;
END $$;
ROLLBACK;
-- After running: verify zero QA fixture rows remain in all talent_od_* tables.
