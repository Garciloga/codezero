-- Split-shift work vs approved interior PTO: transactional QA, no lasting fixtures.
BEGIN;
DO $qa$
DECLARE
 org uuid; hr uuid; emp uuid; pol uuid; bucket uuid;
 middle_shift uuid; collision_shift uuid; rid uuid; collision_request uuid;
 before_session uuid; after_session uuid;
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
 values(org,emp,'2026-12-15T09:00:00Z','2026-12-15T17:00:00Z',0)
 returning id into collision_shift;
 insert into public.tt_work_sessions(organization_id,employee_id,scheduled_shift_id,
  state,clock_in_utc,clock_out_utc,work_date_local)
 values(org,emp,collision_shift,'COMPLETED','2026-12-15T12:00:00Z',
  '2026-12-15T15:00:00Z','2026-12-15');
 collision_request:=public.leave_submit_partial_request(org,emp,pol,hr,'2026-12-15',
   'HOURLY',2,0.25,'Should require HR reconciliation',null,null,null,
   jsonb_build_array(jsonb_build_object('bucketId',bucket,'units',0.25)),
   gen_random_uuid(),collision_shift,'2026-12-15T13:00:00Z','2026-12-15T15:00:00Z');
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
