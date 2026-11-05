-- QA-only: approval pending under one supervisor, reassigned after reporting-line change.
-- No payroll effects; the whole scenario MUST roll back.
begin;
do $qa$
declare tenant uuid; hr uuid; manager_a uuid; manager_b uuid; employee_user uuid;
 employee_id uuid; policy_id uuid; v_request uuid; idempotency uuid:=gen_random_uuid();
 stage_id uuid; first_event jsonb; repeat_event jsonb;
 inbox jsonb; stale jsonb; approved jsonb;
begin
 select id into hr from auth.users order by id limit 1;
 select id into manager_a from auth.users order by id offset 1 limit 1;
 select id into manager_b from auth.users order by id offset 2 limit 1;
 select id into employee_user from auth.users order by id offset 3 limit 1;
 if employee_user is null then raise exception 'QA_REQUIRES_FOUR_USERS';end if;
 insert into public.organizations(name) values('QA Leave Manager Transfer') returning id into tenant;
 insert into public.organization_memberships(organization_id,user_id,role,display_name,active,reports_to)
 values
 (tenant,hr,'owner','QA HR',true,null),
 (tenant,manager_a,'manager','QA Old Supervisor',true,null),
 (tenant,manager_b,'manager','QA Current Supervisor',true,null),
 (tenant,employee_user,'learner','QA Employee',true,manager_a);
 insert into public.tt_employees(organization_id,user_id,employee_number,display_name,timezone,hired_on)
 values(tenant,employee_user,'QA-LEAVE-MGR-TRANSFER','QA Employee','UTC','2025-01-01')
 returning id into employee_id;
 insert into public.time_off_policies(tenant_id,name,category,jurisdiction_code)
 values(tenant,'QA unpaid absence','UNPAID_LEAVE','EU_STD') returning id into policy_id;
 perform public.leave_assign_policy(tenant,employee_id,policy_id,hr,'2026-01-01',null);
 v_request:=public.leave_submit_request(tenant,employee_id,policy_id,employee_user,
  '2026-12-12','2026-12-12','FULL_DAY','FULL_DAY',null,1,1,'[]'::jsonb,
  'QA leave request across a reporting change',null,null,null,'[]'::jsonb,gen_random_uuid());
 select id into stage_id from public.leave_approval_steps where tenant_id=tenant
  and request_id=v_request and status='PENDING' and approver_role='DIRECT_MANAGER';
 if stage_id is null then raise exception 'QA_MANAGER_STAGE_MISSING';end if;
 if (select approver_actor_id from public.leave_approval_steps where id=stage_id)<>manager_a
 then raise exception 'QA_WRONG_ORIGINAL_MANAGER';end if;
 inbox:=public.leave_list_actionable_approval_steps(tenant,manager_a,100);
 if jsonb_array_length(inbox)<>1 then raise exception 'QA_ORIGINAL_MANAGER_NOT_IN_INBOX:%',inbox;end if;
 -- HR can see stale assignments after an organizational change; old manager cannot.
 update public.organization_memberships set reports_to=manager_b
 where organization_id=tenant and user_id=employee_user;
 inbox:=public.leave_list_actionable_approval_steps(tenant,manager_a,100);
 if jsonb_array_length(inbox)<>0 then raise exception 'QA_OLD_MANAGER_SEES_REASSIGNMENT';end if;
 inbox:=public.leave_list_actionable_approval_steps(tenant,manager_b,100);
 if jsonb_array_length(inbox)<>0 then raise exception 'QA_UNASSIGNED_NEW_MANAGER_SEES_REQUEST';end if;
 stale:=public.leave_list_stale_manager_approval_steps(tenant,hr,100);
 if jsonb_array_length(stale)<>1 or stale->0->>'currentManagerId'<>manager_b::text
 then raise exception 'QA_HR_DID_NOT_DETECT_STALE_APPROVER:%',stale;end if;
 begin
  perform public.leave_advance_approval(tenant,v_request,manager_a,'APPROVE',null,gen_random_uuid());
  raise exception 'QA_OLD_MANAGER_APPROVED_AFTER_ORG_CHANGE';
 exception when insufficient_privilege then null;end;
 begin
  perform public.leave_advance_approval(tenant,v_request,manager_b,'APPROVE',null,gen_random_uuid());
  raise exception 'QA_NEW_MANAGER_APPROVED_BEFORE_HR_TRANSFER';
 exception when insufficient_privilege then null;end;
 begin
  perform public.leave_reassign_pending_manager(tenant,v_request,manager_b,
   'Attempt to self-assign without HR',gen_random_uuid());
  raise exception 'QA_MANAGER_SELF_ASSIGNED';
 exception when insufficient_privilege then null;end;
 first_event:=public.leave_reassign_pending_manager(tenant,v_request,hr,
 'Employee now reports to a different manager',idempotency);
 if first_event->>'fromActorId'<>manager_a::text or first_event->>'toActorId'<>manager_b::text
 then raise exception 'QA_TRANSFER_WRONG_ACTOR:%',first_event;end if;
 repeat_event:=public.leave_reassign_pending_manager(tenant,v_request,hr,
 'Employee now reports to a different manager',idempotency);
 if repeat_event->>'replayed'<>'true' or
    first_event->>'reassignmentId'<>repeat_event->>'reassignmentId'
 then raise exception 'QA_REASSIGN_DUPLICATED';end if;
 if (select count(*) from public.leave_manager_reassignment_events where tenant_id=tenant)<>1
 then raise exception 'QA_REASSIGN_EVENT_COUNT';end if;
 if (select approver_actor_id from public.leave_approval_steps where id=stage_id)<>manager_a
 then raise exception 'QA_ORIGINAL_STEP_OVERWRITTEN';end if;
 stale:=public.leave_list_stale_manager_approval_steps(tenant,hr,100);
 if jsonb_array_length(stale)<>0 then raise exception 'QA_REASSIGNED_REQUEST_STILL_STALE';end if;
 inbox:=public.leave_list_actionable_approval_steps(tenant,manager_b,100);
 if jsonb_array_length(inbox)<>1 or inbox->0->>'effectiveApproverId'<>manager_b::text
 then raise exception 'QA_NEW_MANAGER_INBOX_MISSING:%',inbox;end if;
 inbox:=public.leave_list_actionable_approval_steps(tenant,manager_a,100);
 if jsonb_array_length(inbox)<>0 then raise exception 'QA_OLD_MANAGER_STILL_VISIBLE';end if;
 begin
  perform public.leave_advance_approval(tenant,v_request,manager_a,'APPROVE',null,gen_random_uuid());
  raise exception 'QA_PREVIOUS_MANAGER_APPROVED_REASSIGNED_REQUEST';
 exception when insufficient_privilege then null;end;
 begin
  update public.leave_manager_reassignment_events set to_actor_id=manager_a where tenant_id=tenant;
  raise exception 'QA_REASSIGNMENT_HISTORY_MUTABLE';
 exception when sqlstate '55000' then null;end;
 -- A second organigram change must be independently reassigned, preserving both events.
 update public.organization_memberships set reports_to=manager_a
  where organization_id=tenant and user_id=employee_user;
 inbox:=public.leave_list_actionable_approval_steps(tenant,manager_b,100);
 if jsonb_array_length(inbox)<>0 then raise exception 'QA_FORMER_B_HAS_STALE_INBOX';end if;
 stale:=public.leave_list_stale_manager_approval_steps(tenant,hr,100);
 if jsonb_array_length(stale)<>1 then raise exception 'QA_SECOND_TRANSFER_NOT_DETECTED';end if;
 first_event:=public.leave_reassign_pending_manager(tenant,v_request,hr,
   'Employee returned to original supervisor',gen_random_uuid());
 if first_event->>'toActorId'<>manager_a::text or
    first_event->>'fromActorId'<>manager_b::text
 then raise exception 'QA_SECOND_TRANSFER_WRONG_HISTORY';end if;
 if (select count(*) from public.leave_manager_reassignment_events where tenant_id=tenant)<>2
 then raise exception 'QA_SECOND_TRANSFER_DID_NOT_APPEND';end if;
 inbox:=public.leave_list_actionable_approval_steps(tenant,manager_a,100);
 if jsonb_array_length(inbox)<>1 then raise exception 'QA_BACK_TO_A_INBOX_MISSING';end if;
 approved:=public.leave_advance_approval(tenant,v_request,manager_a,'APPROVE',null,gen_random_uuid());
 if approved->>'status'<>'APPROVED' or
  (select status from public.leave_requests where id=v_request)<>'APPROVED'
 then raise exception 'QA_NEW_MANAGER_CANNOT_APPROVE:%',approved;end if;
 if (select count(*) from public.leave_approval_actions where request_id=v_request)<>1
 then raise exception 'QA_APPROVAL_ACTION_AUDIT_MISSING';end if;
 if (select count(*) from public.leave_payroll_packets where tenant_id=tenant)<>0
 then raise exception 'QA_LEAVE_MANAGER_TRANSFER_TOUCHED_PAYROLL';end if;
 set constraints all immediate;
end $qa$;
rollback;