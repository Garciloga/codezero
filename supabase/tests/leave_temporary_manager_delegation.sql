begin;
do $qa$
declare tenant uuid;hr uuid;manager_a uuid;manager_b uuid;employee_user uuid;
 employee_id uuid;policy_id uuid;rid uuid;second_id uuid;delegation jsonb;replay jsonb;
 revocation jsonb;inbox jsonb;start_at timestamptz:=clock_timestamp()-interval '1 minute';
 end_at timestamptz:=clock_timestamp()+interval '2 days';key_id uuid:=gen_random_uuid();
begin
 select id into hr from auth.users order by id limit 1;
 select id into manager_a from auth.users order by id offset 1 limit 1;
 select id into manager_b from auth.users order by id offset 2 limit 1;
 select id into employee_user from auth.users order by id offset 3 limit 1;
 if employee_user is null then raise exception 'QA_DELEGATION_REQUIRES_FOUR_USERS';end if;
 insert into public.organizations(name) values('QA Time Off Temporary Delegation') returning id into tenant;
 insert into public.organization_memberships(organization_id,user_id,role,display_name,active,reports_to)
 values(tenant,hr,'owner','QA HR',true,null),
 (tenant,manager_a,'manager','QA Manager',true,null),
 (tenant,manager_b,'manager','QA Delegate',true,null),
 (tenant,employee_user,'learner','QA Employee',true,manager_a);
 insert into public.tt_employees(organization_id,user_id,employee_number,display_name,timezone,hired_on)
 values(tenant,employee_user,'QA-TIMEOFF-DELEGATE','QA Worker','UTC','2025-01-01') returning id into employee_id;
 insert into public.time_off_policies(tenant_id,name,category,jurisdiction_code)
 values(tenant,'QA Time Off Unpaid','UNPAID_LEAVE','EU_STD') returning id into policy_id;
 perform public.leave_assign_policy(tenant,employee_id,policy_id,hr,'2026-01-01',null);
 rid:=public.leave_submit_request(tenant,employee_id,policy_id,employee_user,
 '2026-12-12','2026-12-12','FULL_DAY','FULL_DAY',null,1,1,'[]'::jsonb,
 'QA delegated permission',null,null,null,'[]'::jsonb,gen_random_uuid());
 inbox:=public.leave_list_actionable_approval_steps(tenant,manager_b,50);
 if jsonb_array_length(inbox)<>0 then raise exception 'QA_DELEGATE_SEES_BEFORE_GRANT';end if;
 delegation:=public.leave_create_manager_delegation(tenant,manager_a,manager_b,manager_a,
 start_at,end_at,'Cover manager while on vacation',key_id);
 if delegation->>'delegationId' is null then raise exception 'QA_DELEGATION_MISSING';end if;
 replay:=public.leave_create_manager_delegation(tenant,manager_a,manager_b,manager_a,
 start_at,end_at,'Cover manager while on vacation',key_id);
 if replay->>'replayed'<>'true' or replay->>'delegationId'<>delegation->>'delegationId'
 then raise exception 'QA_DELEGATION_REPLAY_DUPLICATED';end if;
 begin
  perform public.leave_create_manager_delegation(tenant,manager_a,hr,manager_a,
   start_at,end_at,'Concurrent delegation must not work',gen_random_uuid());
  raise exception 'QA_OVERLAP_NOT_BLOCKED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_DELEGATION_OVERLAP%' then raise;end if;
 end;
 begin
  perform public.leave_create_manager_delegation(tenant,manager_a,employee_user,manager_a,
  start_at,end_at,'Cannot delegate to worker',gen_random_uuid());
  raise exception 'QA_LEARNER_AS_APPROVER';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_DELEGATION_TARGET_INVALID%' then raise;end if;
 end;
 inbox:=public.leave_list_actionable_approval_steps(tenant,manager_b,50);
 if jsonb_array_length(inbox)<>1 then raise exception 'QA_ACTIVE_DELEGATE_INBOX_MISSING:%',inbox;end if;
 if (public.leave_advance_approval(tenant,rid,manager_b,'APPROVE',null,gen_random_uuid())->>'status')<>'APPROVED'
 then raise exception 'QA_DELEGATE_CANNOT_APPROVE';end if;
 second_id:=public.leave_submit_request(tenant,employee_id,policy_id,employee_user,
 '2026-12-13','2026-12-13','FULL_DAY','FULL_DAY',null,1,1,'[]'::jsonb,
 'QA revoked permission',null,null,null,'[]'::jsonb,gen_random_uuid());
 revocation:=public.leave_revoke_manager_delegation(tenant,(delegation->>'delegationId')::uuid,
 manager_a,'The primary manager has returned',gen_random_uuid());
 if revocation->>'revocationId' is null then raise exception 'QA_REVOCATION_MISSING';end if;
 inbox:=public.leave_list_actionable_approval_steps(tenant,manager_b,50);
 if jsonb_array_length(inbox)<>0 then raise exception 'QA_REVOKED_DELEGATE_STILL_HAS_INBOX';end if;
 begin
  perform public.leave_advance_approval(tenant,second_id,manager_b,'APPROVE',null,gen_random_uuid());
  raise exception 'QA_REVOKED_APPROVAL_ALLOWED';
 exception when insufficient_privilege then null;end;
 if (public.leave_advance_approval(tenant,second_id,manager_a,'APPROVE',null,gen_random_uuid())->>'status')<>'APPROVED'
 then raise exception 'QA_PRIMARY_MANAGER_BLOCKED';end if;
 -- A future delegation is stored but must not authorize current approvals.
 second_id:=public.leave_submit_request(tenant,employee_id,policy_id,employee_user,
 '2026-12-14','2026-12-14','FULL_DAY','FULL_DAY',null,1,1,'[]'::jsonb,
 'QA future delegation not yet active',null,null,null,'[]'::jsonb,gen_random_uuid());
 delegation:=public.leave_create_manager_delegation(tenant,manager_a,manager_b,manager_a,
 clock_timestamp()+interval '1 day',clock_timestamp()+interval '2 days',
 'Future absence coverage not yet active',gen_random_uuid());
 inbox:=public.leave_list_actionable_approval_steps(tenant,manager_b,50);
 if jsonb_array_length(inbox)<>0 then raise exception 'QA_FUTURE_DELEGATION_GRANTED_EARLY';end if;
 begin
  perform public.leave_create_manager_delegation(tenant,manager_a,manager_b,manager_a,
  clock_timestamp()+interval '3 days',clock_timestamp()+interval '50 days',
  'Overlong delegation should be denied',gen_random_uuid());
  raise exception 'QA_OVERLONG_DELEGATION_ACCEPTED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_DELEGATION_INVALID%' then raise;end if;
 end;
 begin
  update public.leave_manager_delegations set delegate_id=hr where tenant_id=tenant;
  raise exception 'QA_DELEGATION_MUTABLE';
 exception when sqlstate '55000' then null;end;
 begin
  perform public.leave_list_manager_delegations(gen_random_uuid(),manager_a);
  raise exception 'QA_CROSS_TENANT_LIST';
 exception when insufficient_privilege then null;end;
 if (select count(*) from public.leave_payroll_packets where tenant_id=tenant)<>0
 then raise exception 'QA_DELEGATION_TOUCHED_PAYROLL';end if;
 set constraints all immediate;
end $qa$;
rollback;