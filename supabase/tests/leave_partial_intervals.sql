-- QA-only transactional regression. Must always roll back; no persistent employees or requests.
BEGIN;
DO $qa$
DECLARE
 org uuid; hr uuid; employee uuid; policy uuid; bucket uuid; shift_am uuid; shift_hourly uuid; shift_interior uuid; shift_break uuid; shift_full uuid;
 req_am uuid; req_hourly uuid; req_interior uuid; n numeric; sid uuid; idem uuid:=gen_random_uuid();
BEGIN
 SELECT id INTO hr FROM auth.users ORDER BY id LIMIT 1;
 INSERT INTO public.organizations(name) VALUES('QA Leave Partial 918 Rollback') RETURNING id INTO org;
 INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role)
 VALUES(org,hr,'QA HR','admin');
 INSERT INTO public.tt_employees(organization_id,employee_number,display_name,timezone,hired_on)
 VALUES(org,'QA-PARTIAL-918','QA Leave Partial Tester','UTC','2023-01-01') RETURNING id INTO employee;
 INSERT INTO public.time_off_policies(tenant_id,name,category,jurisdiction_code)
 VALUES(org,'QA Partial PTO','PERSONAL_PTO','US_CA') RETURNING id INTO policy;
 UPDATE public.time_off_policies SET policy_config=jsonb_set(
   jsonb_set(policy_config,'{unit_settings,allow_hourly_requests}','true'::jsonb),
   '{request_constraints,min_consecutive_days_per_request}','0.25'::jsonb
 ) WHERE id=policy;
 PERFORM public.leave_assign_policy(org,employee,policy,hr,'2026-01-01',null);
 bucket:=public.leave_grant_bucket(org,employee,policy,hr,gen_random_uuid(),
   'QA Partial Credit',6,'2026-11-05',null,'ACCRUAL_GRANT');
 INSERT INTO public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,expected_break_minutes)
 VALUES(org,employee,'2026-12-10T09:00:00Z','2026-12-10T17:00:00Z',0) RETURNING id INTO shift_am;
 req_am:=public.leave_submit_partial_request(org,employee,policy,hr,
 '2026-12-10','HALF_DAY_AM',null,0.5,'QA partial morning',null,null,null,
 jsonb_build_array(jsonb_build_object('bucketId',bucket,'units',0.5)),idem,
 shift_am,'2026-12-10T09:00:00Z','2026-12-10T13:00:00Z');
 IF req_am IS NULL THEN RAISE EXCEPTION 'PARTIAL_SUBMIT_MISSING'; END IF;
 IF public.leave_submit_partial_request(org,employee,policy,hr,
 '2026-12-10','HALF_DAY_AM',null,0.5,'QA partial morning',null,null,null,
 jsonb_build_array(jsonb_build_object('bucketId',bucket,'units',0.5)),idem,
 shift_am,'2026-12-10T09:00:00Z','2026-12-10T13:00:00Z')<>req_am
 THEN RAISE EXCEPTION 'PARTIAL_IDEMPOTENCY_FAILED';END IF;
 PERFORM public.leave_advance_approval(org,req_am,hr,'APPROVE',null,gen_random_uuid());
 IF (SELECT status FROM public.tt_shifts_scheduled WHERE id=shift_am)<>'SCHEDULED'
 THEN RAISE EXCEPTION 'PARTIAL_ERRONEOUSLY_SET_FULL_ON_LEAVE';END IF;
 -- Approved partial leave freezes its associated shift identity and status.
 BEGIN
  UPDATE public.tt_shifts_scheduled SET status='CANCELLED' WHERE id=shift_am;
  RAISE EXCEPTION 'PARTIAL_SHIFT_STATUS_WAS_MUTABLE';
 EXCEPTION WHEN check_violation THEN
  IF sqlerrm NOT LIKE '%LEAVE_PARTIAL_SHIFT_LOCKED%' THEN RAISE;END IF;
 END;
 BEGIN
   INSERT INTO public.tt_work_sessions(organization_id,employee_id,scheduled_shift_id,
     state,clock_in_utc,work_date_local)
   VALUES(org,employee,shift_am,'WORKING','2026-12-10T10:00:00Z','2026-12-10');
   RAISE EXCEPTION 'PARTIAL_CLOCKIN_INSIDE_ALLOWED';
 EXCEPTION WHEN check_violation THEN
   IF sqlerrm NOT LIKE '%CLOCK_IN_BLOCKED_BY_PARTIAL_LEAVE%' THEN RAISE;END IF;
 END;
 INSERT INTO public.tt_work_sessions(organization_id,employee_id,scheduled_shift_id,
   state,clock_in_utc,work_date_local)
 VALUES(org,employee,shift_am,'WORKING','2026-12-10T14:00:00Z','2026-12-10')
 RETURNING id INTO sid;
 BEGIN
   INSERT INTO public.tt_time_punches_raw(organization_id,employee_id,work_session_id,
     client_punch_id,punch_type,recorded_at_utc,timezone_offset_minutes,iana_timezone,payload_sha256,verdict)
   VALUES(org,employee,sid,'QAPARTIAL918PUNCH001','CLOCK_IN','2026-12-10T11:00:00Z',
     0,'Etc/UTC',repeat('a',64),'ACCEPTED');
   RAISE EXCEPTION 'RAW_PUNCH_INSIDE_ALLOWED';
 EXCEPTION WHEN check_violation THEN
   IF sqlerrm NOT LIKE '%CLOCK_IN_BLOCKED_BY_PARTIAL_LEAVE%' THEN RAISE;END IF;
 END;
 INSERT INTO public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,expected_break_minutes)
 VALUES(org,employee,'2026-12-11T12:00:00Z','2026-12-11T20:00:00Z',0) RETURNING id INTO shift_hourly;
 req_hourly:=public.leave_submit_partial_request(org,employee,policy,hr,
 '2026-12-11','HOURLY',2,0.25,'QA two hours',null,null,null,
 jsonb_build_array(jsonb_build_object('bucketId',bucket,'units',0.25)),gen_random_uuid(),
 shift_hourly,'2026-12-11T12:00:00Z','2026-12-11T14:00:00Z');
 -- Interior hours are now approved with shift-level reconciliation and payroll review.
 INSERT INTO public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,expected_break_minutes)
 VALUES(org,employee,'2026-12-12T12:00:00Z','2026-12-12T20:00:00Z',0) RETURNING id INTO shift_interior;
 req_interior:=public.leave_submit_partial_request(org,employee,policy,hr,
   '2026-12-12','HOURLY',2,0.25,'QA interior leave',null,null,null,
   jsonb_build_array(jsonb_build_object('bucketId',bucket,'units',0.25)),gen_random_uuid(),
   shift_interior,'2026-12-12T13:00:00Z','2026-12-12T15:00:00Z');
 PERFORM public.leave_advance_approval(org,req_interior,hr,'APPROVE',null,gen_random_uuid());
 IF (SELECT status FROM public.tt_shifts_scheduled WHERE id=shift_interior)<>'SCHEDULED'
 THEN RAISE EXCEPTION 'INTERIOR_LEAVE_CHANGED_WHOLE_SHIFT';END IF;
 PERFORM public.leave_advance_approval(org,req_hourly,hr,'APPROVE',null,gen_random_uuid());
 IF (SELECT covered_units FROM public.leave_request_intervals WHERE request_id=req_hourly)<>0.25
 THEN RAISE EXCEPTION 'HOURLY_UNIT_WRONG';END IF;
 SELECT coalesce(sum(units_delta),0) INTO n FROM public.leave_ledger_entries WHERE bucket_id=bucket;
 IF n<>5 THEN RAISE EXCEPTION 'PARTIAL_LEDGER_INCORRECT %',n;END IF;
 PERFORM public.leave_cancel_request(org,req_hourly,hr,'QA cancel future partial',gen_random_uuid());
 SELECT coalesce(sum(units_delta),0) INTO n FROM public.leave_ledger_entries WHERE bucket_id=bucket;
 IF n<>5.25 THEN RAISE EXCEPTION 'PARTIAL_CANCELLATION_REFUND_BAD %',n;END IF;

 -- Unlocated meal break cannot be silently counted as payable leave.
 INSERT INTO public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,expected_break_minutes)
 VALUES(org,employee,'2026-12-13T09:00:00Z','2026-12-13T17:00:00Z',30) RETURNING id INTO shift_break;
 BEGIN
  PERFORM public.leave_submit_partial_request(org,employee,policy,hr,
   '2026-12-13','HALF_DAY_AM',null,0.5,'QA shift break denied',null,null,null,
   jsonb_build_array(jsonb_build_object('bucketId',bucket,'units',0.5)),gen_random_uuid(),
   shift_break,'2026-12-13T09:00:00Z','2026-12-13T13:00:00Z');
  RAISE EXCEPTION 'UNLOCATED_BREAK_ALLOWED';
 EXCEPTION WHEN check_violation THEN
  IF sqlerrm NOT LIKE '%LEAVE_PARTIAL_SHIFT_NOT_ELIGIBLE%' THEN RAISE;END IF;
 END;
 -- Entire 8-hour day must be requested as a FULL_DAY, not as partial time.
 INSERT INTO public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,expected_break_minutes)
 VALUES(org,employee,'2026-12-14T09:00:00Z','2026-12-14T17:00:00Z',0) RETURNING id INTO shift_full;
 BEGIN
  PERFORM public.leave_submit_partial_request(org,employee,policy,hr,
   '2026-12-14','HOURLY',8,1,'QA full shift as partial denied',null,null,null,
   jsonb_build_array(jsonb_build_object('bucketId',bucket,'units',1)),gen_random_uuid(),
   shift_full,'2026-12-14T09:00:00Z','2026-12-14T17:00:00Z');
  RAISE EXCEPTION 'FULL_SHIFT_HOURLY_ALLOWED';
 EXCEPTION WHEN check_violation THEN
  IF sqlerrm NOT LIKE '%LEAVE_PARTIAL_MINUTES_INVALID%' THEN RAISE;END IF;
 END;
 SET CONSTRAINTS ALL IMMEDIATE;
END $qa$;
ROLLBACK;
