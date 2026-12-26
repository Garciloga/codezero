-- Existing Time Tracking employee without protected history must rebase its
-- hired_on date together with the HR contract/initial version. QA only.
begin;
do $qa$
declare v record;vc uuid;vcase uuid;res jsonb;
begin
 select e.organization_id,e.id employee_id,e.user_id employee_user,
  e.hired_on original_hire,m.user_id actor
 into v from public.tt_employees e
 join public.organization_memberships m on m.organization_id=e.organization_id
  and m.active and m.role in ('owner','admin')
 where e.hired_on is not null and e.active
 and not exists(select 1 from public.hr_employee_contracts c
  where c.organization_id=e.organization_id and c.user_id=e.user_id)
 and not exists(select 1 from public.tt_work_sessions s
  where s.organization_id=e.organization_id and s.employee_id=e.id)
 and not exists(select 1 from public.tt_time_punches_raw p
  where p.organization_id=e.organization_id and p.employee_id=e.id)
 and not exists(select 1 from public.tt_calculated_timecards t
  where t.organization_id=e.organization_id and t.employee_id=e.id)
 and not exists(select 1 from public.tt_shifts_scheduled t
  where t.organization_id=e.organization_id and t.employee_id=e.id)
 and not exists(select 1 from public.employee_accrual_buckets b
  where b.tenant_id=e.organization_id and b.employee_id=e.id)
 and not exists(select 1 from public.leave_requests r
  where r.tenant_id=e.organization_id and r.employee_id=e.id)
 and not exists(select 1 from public.employee_time_off_policy_assignments a
  where a.tenant_id=e.organization_id and a.employee_id=e.id)
 and not exists(select 1 from public.tt_policy_assignments a
  where a.organization_id=e.organization_id and a.employee_id=e.id)
 limit 1;
 if not found then raise exception 'QA_CLEAN_TT_EMPLOYEE_NOT_FOUND';end if;
 insert into public.hr_employee_contracts(
  organization_id,user_id,tt_employee_id,started_on,created_by)
 values(v.organization_id,v.employee_user,v.employee_id,v.original_hire,v.actor)
 returning id into vc;
 insert into public.hr_employee_contract_versions(
  organization_id,contract_id,version_no,effective_date,change_type,job_title,created_by)
 values(v.organization_id,vc,1,v.original_hire,'INITIAL','QA Clean Employee',v.actor);
 insert into public.hr_contract_reconciliation_cases(
  organization_id,contract_id,employee_user_id,old_start,proposed_start,
  reason,requested_by,blockers)
 values(v.organization_id,vc,v.employee_user,v.original_hire,v.original_hire+7,
  'QA safe original employee hire date correction',v.actor,'{}'::jsonb)
 returning id into vcase;
 res:=public.hr_process_contract_reconciliation_case(
  v.organization_id,vcase,v.actor,'RETRY_SAFE',
  'Revalidación segura de fecha de ingreso con empleado sin historial');
 if res->>'status'<>'RESOLVED' then
  raise exception 'QA_TT_EMPLOYEE_CORRECTION_NOT_RESOLVED: %',res;end if;
 if (select hired_on from public.tt_employees where id=v.employee_id)
  <>v.original_hire+7 then
  raise exception 'QA_TT_EMPLOYEE_HIRE_NOT_UPDATED';end if;
 if (select started_on from public.hr_employee_contracts where id=vc)
  <>v.original_hire+7 then
  raise exception 'QA_HR_CONTRACT_HIRE_NOT_UPDATED';end if;
 if (select effective_date from public.hr_employee_contract_versions
     where contract_id=vc and version_no=1)<>v.original_hire+7 then
  raise exception 'QA_HR_INITIAL_VERSION_NOT_UPDATED';end if;
 if (select status from public.hr_contract_reconciliation_cases where id=vcase)
  <>'RESOLVED' then raise exception 'QA_TT_CASE_NOT_CLOSED';end if;
 raise notice 'QA_SAFE_TT_EMPLOYEE_HIRE_REBASE_PASS';
end $qa$;
rollback;