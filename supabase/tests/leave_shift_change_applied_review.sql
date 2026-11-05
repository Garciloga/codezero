begin;
do $qa$
declare t uuid;actor uuid;emp uuid;pol uuid;sid uuid;rid uuid;
 rows jsonb;aid uuid;result jsonb;before_ledger numeric;after_ledger numeric;
begin
 select id into actor from auth.users order by id limit 1;
 insert into public.organizations(name) values('QA Full Day Leave Shift Change') returning id into t;
 insert into public.organization_memberships(organization_id,user_id,display_name,role,active)
 values(t,actor,'QA Human Resources','owner',true);
 insert into public.tt_employees(organization_id,employee_number,display_name,timezone,hired_on)
 values(t,'QA-SHIFT-CHANGED','QA Shift Employee','UTC','2025-01-01') returning id into emp;
 insert into public.time_off_policies(tenant_id,name,category,jurisdiction_code)
 values(t,'QA Full Day Unpaid','UNPAID_LEAVE','EU_STD') returning id into pol;
 perform public.leave_assign_policy(t,emp,pol,actor,'2026-01-01',null);
 insert into public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,expected_break_minutes)
 values(t,emp,'2026-12-20T09:00:00Z','2026-12-20T17:00:00Z',0) returning id into sid;
 rid:=public.leave_submit_request(t,emp,pol,actor,
 '2026-12-20','2026-12-20','FULL_DAY','FULL_DAY',null,1,1,'[]'::jsonb,
 'QA full day leave with later shift edit',null,null,null,'[]'::jsonb,gen_random_uuid());
 perform public.leave_advance_approval(t,rid,actor,'APPROVE',null,gen_random_uuid());
 select coalesce(sum(units_delta),0) into before_ledger from public.leave_ledger_entries
 where tenant_id=t and employee_id=emp and policy_id=pol;
 update public.tt_shifts_scheduled set end_utc='2026-12-20T17:30:00Z'
 where organization_id=t and id=sid;
 rows:=public.leave_list_shift_change_alerts(t,actor,100);
 if jsonb_array_length(rows)<>1 or rows->0->>'changeType'<>'APPLIED' or
    rows->0->>'requestId'<>rid::text
 then raise exception 'QA_APPLIED_CHANGE_ALERT_MISSING:%',rows;end if;
 aid:=(rows->0->>'id')::uuid;
 result:=public.leave_review_shift_change(t,aid,actor,'ESCALATED_FOR_CORRECTION',
 'The approved whole-day leave shift needs rechecking',gen_random_uuid());
 if result->>'ledgerChanged'<>'false' then raise exception 'QA_REVIEW_ADJUSTED_LEAVE';end if;
 select coalesce(sum(units_delta),0) into after_ledger from public.leave_ledger_entries
 where tenant_id=t and employee_id=emp and policy_id=pol;
 if before_ledger is distinct from after_ledger then
  raise exception 'QA_SHIFT_UPDATE_REBOOKED_LEAVE_UNSAFELY';end if;
 if (select count(*) from public.business_ops_notifications
 where organization_id=t and recipient_id=actor and kind='leave.schedule_review'
 and resource_id=rid)<>1 then raise exception 'QA_APPLIED_CHANGE_HR_NOTICE_MISSING';end if;
 set constraints all immediate;
end $qa$;
rollback;