-- QA-only HR review and payroll handoff. Must stay in BEGIN/ROLLBACK.
begin;
do $qa$
declare
 tenant uuid; hr uuid; worker uuid; outsider uuid;
 employee uuid; policy uuid; bucket uuid; shift_id uuid;
 leave_id uuid; receipt jsonb; decision jsonb; idem uuid:=gen_random_uuid();
 decision_id uuid; handoff_id uuid; v_payroll_period uuid; error_code text;
 other_shift uuid; other_receipt jsonb; handoffs jsonb; refreshed_receipt jsonb;
begin
 select id into hr from auth.users order by id limit 1;
 select id into worker from auth.users order by id offset 1 limit 1;
 select id into outsider from auth.users order by id offset 2 limit 1;
 if hr is null or worker is null or outsider is null then
  raise exception 'QA_REQUIRES_THREE_AUTH_USERS';end if;
 insert into public.organizations(name) values('QA HR PTO Approval') returning id into tenant;
 insert into public.organization_memberships(organization_id,user_id,role,display_name,active)
 values(tenant,hr,'admin','QA HR',true),
       (tenant,worker,'learner','QA Worker',true),
       (tenant,outsider,'supervisor','QA Supervisor',true);
 insert into public.tt_employees(organization_id,user_id,employee_number,display_name,timezone,hired_on)
 values(tenant,worker,'QA-HR-RECONCILIATION','QA Worker','UTC','2023-01-01')
 returning id into employee;
 insert into public.time_off_policies(tenant_id,name,category,jurisdiction_code)
 values(tenant,'QA Unpaid Partial Leave','UNPAID_LEAVE','EU_STD') returning id into policy;
 update public.time_off_policies set policy_config=jsonb_set(
 jsonb_set(policy_config,'{unit_settings,allow_hourly_requests}','true'::jsonb),
 '{request_constraints,min_consecutive_days_per_request}','0.25'::jsonb)
 where id=policy;
 perform public.leave_assign_policy(tenant,employee,policy,hr,'2026-01-01',null);
 insert into public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,expected_break_minutes)
 values(tenant,employee,'2026-10-20T09:00:00Z','2026-10-20T17:00:00Z',0)
 returning id into shift_id;
 leave_id:=public.leave_submit_partial_request(tenant,employee,policy,worker,
 '2026-10-20','HOURLY',2,0.25,'QA middle shift',null,null,null,
 '[]'::jsonb,
 gen_random_uuid(),shift_id,'2026-10-20T11:00:00Z','2026-10-20T13:00:00Z');
 perform public.leave_advance_approval(tenant,leave_id,hr,'APPROVE',null,gen_random_uuid());
 insert into public.tt_work_sessions(
 organization_id,employee_id,scheduled_shift_id,clock_in_utc,clock_out_utc,state,work_date_local)
 values
 (tenant,employee,shift_id,'2026-10-20T09:00:00Z','2026-10-20T11:00:00Z','COMPLETED','2026-10-20'),
 (tenant,employee,shift_id,'2026-10-20T13:00:00Z','2026-10-20T17:00:00Z','COMPLETED','2026-10-20');
 receipt:=public.leave_capture_shift_reconciliation(tenant,shift_id,hr);
 if receipt->>'state'<>'COVERED' then raise exception 'QA_RECEIPT_NOT_COVERED:%',receipt;end if;
 begin
  perform public.leave_review_reconciliation(tenant,(receipt->>'id')::uuid,outsider,
   'VALIDATE_EVIDENCE','Outsider approval attempt',gen_random_uuid());
  raise exception 'QA_OUTSIDER_APPROVAL_ALLOWED';
 exception when insufficient_privilege then
  if sqlerrm not like '%LEAVE_REVIEW_HR_ADMIN_REQUIRED%' then raise;end if;
 end;
 update public.organization_memberships set role='admin'
 where organization_id=tenant and user_id=worker;
 begin
  perform public.leave_review_reconciliation(tenant,(receipt->>'id')::uuid,worker,
   'VALIDATE_EVIDENCE','Self approval attempt',gen_random_uuid());
  raise exception 'QA_SELF_APPROVAL_ALLOWED';
 exception when insufficient_privilege then
  if sqlerrm not like '%LEAVE_REVIEW_SELF_APPROVAL_FORBIDDEN%' then raise;end if;
 end;
 update public.organization_memberships set role='learner'
 where organization_id=tenant and user_id=worker;
 decision:=public.leave_review_reconciliation(tenant,(receipt->>'id')::uuid,hr,
   'VALIDATE_EVIDENCE','Confirmed full shift presence and approved leave',idem);
 if decision->>'decision'<>'VALIDATE_EVIDENCE' or decision->>'handoffDraftId' is null
 then raise exception 'QA_HR_DRAFT_MISSING:%',decision;end if;
 decision_id:=(decision->>'decisionId')::uuid;
 handoff_id:=(decision->>'handoffDraftId')::uuid;
 if (select count(*) from public.leave_payroll_handoff_drafts where id=handoff_id)<>1
 then raise exception 'QA_HR_HANDOFF_ROW_NOT_SAVED';end if;
 if (select approved_leave_minutes from public.leave_payroll_handoff_drafts where id=handoff_id)<>120
 then raise exception 'QA_HR_HANDOFF_MINUTES_WRONG';end if;
 decision:=public.leave_review_reconciliation(tenant,(receipt->>'id')::uuid,hr,
   'VALIDATE_EVIDENCE','Confirmed full shift presence and approved leave',idem);
 if decision->>'replayed'<>'true' or (decision->>'decisionId')::uuid<>decision_id
 then raise exception 'QA_HR_IDEMPOTENCY_FAILED';end if;
 if (select count(*) from public.leave_reconciliation_hr_decisions where tenant_id=tenant)<>1
 then raise exception 'QA_HR_DUPLICATE_DECISION';end if;
 if (select count(*) from public.tt_calculated_timecards where organization_id=tenant)<>0
 then raise exception 'QA_HR_AUTOMATIC_PAYROLL_WRITE';end if;
 handoffs:=public.leave_list_payroll_handoff_candidates(tenant,hr,100);
 if jsonb_array_length(handoffs)<>1 or handoffs->0->>'handoffStatus'<>'READY_FOR_MANUAL_MAPPING'
 then raise exception 'QA_HANDOFF_NOT_READY_FOR_MANUAL_MAPPING:%',handoffs;end if;
 -- A locked payroll period cannot be silently reopened by the handoff adapter.
 insert into public.tt_payroll_periods(
  organization_id,starts_on,ends_on,status,locked_at,locked_by)
 values(tenant,'2026-10-01','2026-10-31','LOCKED',clock_timestamp(),hr)
 returning id into v_payroll_period;
 update public.tt_work_sessions set period_id=v_payroll_period
 where organization_id=tenant and scheduled_shift_id=shift_id;
 handoffs:=public.leave_list_payroll_handoff_candidates(tenant,hr,100);
 if handoffs->0->>'handoffStatus'<>'PAYROLL_PERIOD_LOCKED'
 then raise exception 'QA_LOCKED_PAYROLL_PERIOD_HANDOFF_ALLOWED:%',handoffs;end if;
 -- Removing the session's period_id must NOT bypass the locked payroll date.
 update public.tt_work_sessions set period_id=null
 where organization_id=tenant and scheduled_shift_id=shift_id;
 handoffs:=public.leave_list_payroll_handoff_candidates(tenant,hr,100);
 if handoffs->0->>'handoffStatus'<>'PAYROLL_PERIOD_LOCKED'
 then raise exception 'QA_CLOSED_PAYROLL_DATE_BYPASSED:%',handoffs;end if;
 begin
  perform public.leave_list_payroll_handoff_candidates(tenant,outsider,100);
  raise exception 'QA_OUTSIDER_ACCESS_TO_HANDOFF';
 exception when insufficient_privilege then
  if sqlerrm not like '%LEAVE_HANDOFF_ADMIN_REQUIRED%' then raise;end if;
 end;
 -- A new session invalidates the old accepted snapshot even before recapture.
 insert into public.tt_work_sessions(
 organization_id,employee_id,scheduled_shift_id,clock_in_utc,clock_out_utc,state,work_date_local)
 values(tenant,employee,shift_id,
 '2026-10-20T10:00:00Z','2026-10-20T10:30:00Z','COMPLETED','2026-10-20');
 handoffs:=public.leave_list_payroll_handoff_candidates(tenant,hr,100);
 if handoffs->0->>'handoffStatus'<>'STALE_SOURCE'
 then raise exception 'QA_LIVE_SNAPSHOT_INVALIDATION_FAILED:%',handoffs;end if;
 refreshed_receipt:=public.leave_capture_shift_reconciliation(tenant,shift_id,hr);
 if refreshed_receipt->>'state'<>'REQUIRES_REVIEW' then
  raise exception 'QA_NEW_OVERLAP_RECEIPT_NOT_FLAGGED';end if;
 handoffs:=public.leave_list_payroll_handoff_candidates(tenant,hr,100);
 if handoffs->0->>'handoffStatus'<>'SUPERSEDED'
 then raise exception 'QA_SUPERSEDED_RECEIPT_NOT_BLOCKED:%',handoffs;end if;
 begin
  update public.leave_payroll_handoff_drafts set presence_minutes=5 where id=handoff_id;
  raise exception 'QA_HR_HANDOFF_MUTABLE';
 exception when sqlstate '55000' then null;end;

 -- Separate missed shift: return for correction without a handoff draft.
 insert into public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,expected_break_minutes)
 values(tenant,employee,'2026-10-21T09:00:00Z','2026-10-21T17:00:00Z',0)
 returning id into other_shift;
 other_receipt:=public.leave_capture_shift_reconciliation(tenant,other_shift,hr);
 if other_receipt->>'state'<>'REQUIRES_REVIEW' then raise exception 'QA_UNCOVERED_SHIFT_WAS_COVERED';end if;
 begin
  perform public.leave_review_reconciliation(tenant,(other_receipt->>'id')::uuid,hr,
   'VALIDATE_EVIDENCE','Cannot validate missed shift',gen_random_uuid());
  raise exception 'QA_UNCOVERED_REVIEW_ACCEPTED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_REVIEW_REQUIRES_CORRECTION%' then raise;end if;
 end;
 -- Changing a source session after capture invalidates the old snapshot.
 insert into public.tt_work_sessions(
 organization_id,employee_id,scheduled_shift_id,clock_in_utc,clock_out_utc,state,work_date_local)
 values(tenant,employee,other_shift,
 '2026-10-21T09:00:00Z','2026-10-21T10:00:00Z','COMPLETED','2026-10-21');
 begin
  perform public.leave_review_reconciliation(tenant,(other_receipt->>'id')::uuid,hr,
   'RETURN_FOR_CORRECTION','Evidence was changed after capture',gen_random_uuid());
  raise exception 'QA_STALE_SOURCE_APPROVED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_REVIEW_SOURCE_CHANGED%' then raise;end if;
 end;
 other_receipt:=public.leave_capture_shift_reconciliation(tenant,other_shift,hr);
 decision:=public.leave_review_reconciliation(tenant,(other_receipt->>'id')::uuid,hr,
   'RETURN_FOR_CORRECTION','Shift has incomplete attendance; investigate',gen_random_uuid());
 if decision->>'handoffDraftId' is not null then raise exception 'QA_BAD_SHIFT_GENERATED_DRAFT';end if;

 set constraints all immediate;
end $qa$;
rollback;