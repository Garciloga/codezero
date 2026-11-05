-- Split-shift work vs approved interior PTO: transactional QA, no lasting fixtures.
BEGIN;
DO $qa$
DECLARE
 org uuid; hr uuid; emp uuid; pol uuid; bucket uuid;
 middle_shift uuid; collision_shift uuid; rid uuid; collision_request uuid;
 before_session uuid; after_session uuid;alert_id uuid;observed jsonb;review jsonb;balance_before numeric;balance_after numeric;
BEGIN
 select id into hr from auth.users order by id limit 1;
 insert into public.organizations(name) values('QA Leave Split 921 Rollback') returning id into org;
 insert into public.organization_memberships(organization_id,user_id,display_name,role)
 values(org,hr,'QA HR','admin');
 insert into public.tt_employees(organization_id,employee_number,display_name,timezone,hired_on)
 values(org,'QA-LEAVE-INTERIOR-921','Temporary Interior PTO','UTC','2023-01-01') returning id into emp;
 insert into public.time_off_policies(tenant_id,name,category,jurisdiction_code)
 values(org,'QA Interior PTO','PERSONAL_PTO','US_CA') returning id into pol;
 update public.time_off_policies set policy_config=jsonb_set(
   jsonb_set(policy_config,'{unit_settings,allow_hourly_requests}','true'::jsonb),
   '{request_constraints,min_consecutive_days_per_request}','0.25'::jsonb)
 where id=pol;
 perform public.leave_assign_policy(org,emp,pol,hr,'2026-11-01',null);
 bucket:=public.leave_grant_bucket(org,emp,pol,hr,gen_random_uuid(),
   'QA Split 2026',6,'2026-11-05',null,'ACCRUAL_GRANT');

 insert into public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,expected_break_minutes)
 values(org,emp,'2026-12-12T09:00:00Z','2026-12-12T17:00:00Z',0) returning id into middle_shift;
 rid:=public.leave_submit_partial_request(org,emp,pol,hr,'2026-12-12',
   'HOURLY',2,0.25,'Interior hours',null,null,null,
   jsonb_build_array(jsonb_build_object('bucketId',bucket,'units',0.25)),
   gen_random_uuid(),middle_shift,'2026-12-12T11:00:00Z','2026-12-12T13:00:00Z');
 perform public.leave_advance_approval(org,rid,hr,'APPROVE',null,gen_random_uuid());
 if (select status from public.tt_shifts_scheduled where id=middle_shift)<>'SCHEDULED'
 then raise exception 'INTERIOR_CHANGED_WHOLE_SHIFT';end if;
 if (select covered_units from public.leave_request_intervals where request_id=rid)<>0.25
 then raise exception 'INTERIOR_ACCOUNTING_WRONG';end if;

 -- Do not silently recalculate a previously approved absence after a shift edit.
 select sum(units_delta) into balance_before from public.leave_ledger_entries
 where tenant_id=org and employee_id=emp and policy_id=pol;
 -- An already approved partial shift is frozen. The direct update is rejected.
 begin
  update public.tt_shifts_scheduled set end_utc='2026-12-12T17:30:00Z'
  where organization_id=org and id=middle_shift;
  raise exception 'QA_LOCKED_APPROVED_SHIFT_MUTABLE';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_PARTIAL_SHIFT_LOCKED%' then raise;end if;
 end;
 review:=public.leave_propose_locked_shift_change(org,rid,middle_shift,hr,
  '2026-12-12T09:00:00Z','2026-12-12T17:30:00Z',0,
  'Manager proposes a later shift end, HR must assess the leave impact',gen_random_uuid());
 if review->>'shiftChanged'<>'false' or review->>'reviewRequired'<>'true'
 then raise exception 'QA_UNSAFE_SHIFT_PROPOSAL:%',review;end if;
 alert_id:=(review->>'alertId')::uuid;
 if alert_id is null then raise exception 'QA_SHIFT_PROPOSAL_NOT_STORED';end if;
 observed:=public.leave_list_shift_change_alerts(org,hr,100);
 if jsonb_array_length(observed)<>1 or observed->0->>'requestId'<>rid::text
   or observed->0->>'changeType'<>'PROPOSED'
 then raise exception 'QA_SHIFT_REVIEW_INBOX_FAILED:%',observed;end if;
 if (select end_utc from public.tt_shifts_scheduled where id=middle_shift)
   <>'2026-12-12T17:00:00Z'::timestamptz
 then raise exception 'QA_PROPOSAL_CHANGED_APPROVED_SHIFT';end if;
 select sum(units_delta) into balance_after from public.leave_ledger_entries
 where tenant_id=org and employee_id=emp and policy_id=pol;
 if balance_after is distinct from balance_before then
  raise exception 'QA_SHIFT_EDIT_CHANGED_LEAVE_LEDGER';end if;
 review:=public.leave_review_shift_change(org,alert_id,hr,
  'ACKNOWLEDGED_FOR_MANUAL_REVIEW','HR has reviewed the changed shift and leave overlap',
  gen_random_uuid());
 if review->>'ledgerChanged'<>'false' then raise exception 'QA_REVIEW_MOVED_BALANCE';end if;
 begin
  update public.leave_shift_change_alerts set old_shift='{}'::jsonb
  where tenant_id=org and id=alert_id;
  raise exception 'QA_SHIFT_ALERT_MUTABLE';
 exception when sqlstate '55000' then null;end;
 -- A real punch in the granted interval is forbidden.
 begin
  insert into public.tt_work_sessions(organization_id,employee_id,scheduled_shift_id,
    state,clock_in_utc,work_date_local)
  values(org,emp,middle_shift,'WORKING','2026-12-12T12:00:00Z','2026-12-12');
  raise exception 'INTERIOR_CLOCK_IN_ACCEPTED';
 exception when check_violation then
  if sqlerrm not like '%CLOCK_IN_BLOCKED_BY_PARTIAL_LEAVE%' then raise;end if;
 end;

 -- Separate work sessions on either side of the approved leave stay valid.
 insert into public.tt_work_sessions(organization_id,employee_id,scheduled_shift_id,
  state,clock_in_utc,clock_out_utc,work_date_local)
 values(org,emp,middle_shift,'COMPLETED','2026-12-12T09:00:00Z',
  '2026-12-12T11:00:00Z','2026-12-12') returning id into before_session;
 insert into public.tt_work_sessions(organization_id,employee_id,scheduled_shift_id,
  state,clock_in_utc,clock_out_utc,work_date_local)
 values(org,emp,middle_shift,'COMPLETED','2026-12-12T13:00:00Z',
  '2026-12-12T17:00:00Z','2026-12-12') returning id into after_session;
 if before_session is null or after_session is null then
   raise exception 'SPLIT_SESSIONS_NOT_CREATED';end if;

 -- A request cannot be approved over work already recorded for the same interval.
 insert into public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,expected_break_minutes)
 values(org,emp,'2026-12-28T09:00:00Z','2026-12-28T17:00:00Z',0)
 returning id into collision_shift;
 insert into public.tt_work_sessions(organization_id,employee_id,scheduled_shift_id,
  state,clock_in_utc,clock_out_utc,work_date_local)
 values(org,emp,collision_shift,'COMPLETED','2026-12-28T12:00:00Z',
  '2026-12-28T15:00:00Z','2026-12-28');
 collision_request:=public.leave_submit_partial_request(org,emp,pol,hr,'2026-12-28',
   'HOURLY',2,0.25,'Should require HR reconciliation',null,null,null,
   jsonb_build_array(jsonb_build_object('bucketId',bucket,'units',0.25)),
   gen_random_uuid(),collision_shift,'2026-12-28T13:00:00Z','2026-12-28T15:00:00Z');
 begin
  perform public.leave_advance_approval(org,collision_request,hr,'APPROVE',null,gen_random_uuid());
  raise exception 'PREEXISTING_WORK_APPROVED_OVER_PTO';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_PARTIAL_EXISTING_WORK_REQUIRES_RECONCILIATION%' then raise;end if;
 end;
 if (select status from public.leave_requests where id=collision_request)<>'PENDING_APPROVAL'
 then raise exception 'FAILED_APPROVAL_CHANGED_STATUS';end if;
 set constraints all immediate;
END $qa$;
ROLLBACK;
