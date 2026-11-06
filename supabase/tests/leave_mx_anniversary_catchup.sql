begin;
do $qa$
declare
  t uuid; user_ids uuid[]; admin_user uuid; ordinary_user uuid;
  employee uuid; stale_employee uuid; late_assignment_employee uuid; policy uuid;
  granted jsonb; repeated jsonb; credited numeric;
begin
 select array_agg(id order by id) into user_ids from (select id from auth.users order by id limit 2) x;
 if array_length(user_ids,1)<2 then raise exception 'QA_TWO_USERS_REQUIRED';end if;
 admin_user:=user_ids[1];ordinary_user:=user_ids[2];
 insert into public.organizations(name) values('QA LFT Anniversary Catchup') returning id into t;
 insert into public.organization_memberships(organization_id,user_id,role,display_name,active)
 values(t,admin_user,'admin','QA HR',true),(t,ordinary_user,'learner','QA Normal',true);
 insert into public.tt_employees(organization_id,employee_number,display_name,timezone,hired_on)
 values(t,'QA-LFT-CATCHUP','QA within 30 days','America/Mexico_City','2025-10-20') returning id into employee;
 insert into public.tt_employees(organization_id,employee_number,display_name,timezone,hired_on)
 values(t,'QA-LFT-OLD','QA old anniversary','America/Mexico_City','2025-08-01') returning id into stale_employee;
 insert into public.tt_employees(organization_id,employee_number,display_name,timezone,hired_on)
 values(t,'QA-LFT-UNASSIGNED-ON-ANNIV','QA later assignment','America/Mexico_City','2025-10-23')
 returning id into late_assignment_employee;
 insert into public.time_off_policies(tenant_id,name,category,jurisdiction_code)
 values(t,'QA Annual Legal Credit','VACATION_STATUTORY','MX_LFT') returning id into policy;
 perform public.leave_assign_policy(t,employee,policy,admin_user,'2026-01-01',null);
 perform public.leave_assign_policy(t,stale_employee,policy,admin_user,'2026-01-01',null);
 perform public.leave_assign_policy(t,late_assignment_employee,policy,admin_user,'2026-10-25',null);
 begin
  perform public.leave_accrue_mx_anniversaries(t,ordinary_user,500,null);
  raise exception 'NON_ADMIN_GRANT_ALLOWED';
 exception when insufficient_privilege then
   if sqlerrm not like '%LEAVE_ACCRUAL_ADMIN_REQUIRED%' then raise;end if;
 end;
 granted:=public.leave_accrue_mx_anniversaries(t,admin_user,500,null);
 if (granted->>'granted')::integer<>1 then raise exception 'CATCHUP_UNEXPECTED_COUNT:%',granted;end if;
 repeated:=public.leave_accrue_mx_anniversaries(t,admin_user,500,null);
 if (repeated->>'granted')::integer<>0 then raise exception 'CATCHUP_DUPLICATED_GRANT:%',repeated;end if;
 if (select effective_from from public.employee_accrual_buckets
   where employee_id=employee and cycle_label like 'MX-ANV-%')<>'2026-10-20'
 then raise exception 'CATCHUP_EFFECTIVE_DATE_WRONG';end if;
 select coalesce(sum(units_delta),0) into credited from public.leave_ledger_entries
 where employee_id=employee and bucket_id in (
   select id from public.employee_accrual_buckets where employee_id=employee and cycle_label like 'MX-ANV-%');
 if credited<>12 then raise exception 'CATCHUP_LEGAL_DAYS_WRONG:%',credited;end if;
 if exists(select 1 from public.employee_accrual_buckets
  where employee_id in (stale_employee,late_assignment_employee) and cycle_label like 'MX-ANV-%')
 then raise exception 'CATCHUP_GRANTED_INELIGIBLE_EMPLOYEE';end if;
 set constraints all immediate;
end $qa$;
rollback;