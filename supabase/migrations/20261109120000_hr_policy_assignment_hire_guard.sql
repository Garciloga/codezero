-- Enforce hire-date lower bound when assigning either leave or attendance policy.
-- Legacy rows remain unchanged; this trigger protects NEW assignments or edits.
create or replace function codezero_private.hr_assignment_not_before_hire()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
  org_id uuid;emp_id uuid;
  first_hire date;
begin
  if tg_table_name='employee_time_off_policy_assignments' then
    org_id:=new.tenant_id;emp_id:=new.employee_id;
  elsif tg_table_name='tt_policy_assignments' then
    if new.level::text<>'EMPLOYEE' then return new;end if;
    org_id:=new.organization_id;emp_id:=new.employee_id;
  else
    raise exception 'HR_POLICY_ASSIGNMENT_TABLE_UNSUPPORTED' using errcode='23514';
  end if;
  if emp_id is null then return new;end if;
  select coalesce((
    select min(c.started_on)
    from public.hr_employee_contracts c
    where c.organization_id=org_id
      and (c.user_id=e.user_id or c.tt_employee_id=e.id)
      and c.contract_status<>'DRAFT'
  ),e.hired_on)
  into first_hire
  from public.tt_employees e
  where e.organization_id=org_id and e.id=emp_id;
  if not found then raise exception 'HR_ASSIGNMENT_EMPLOYEE_UNAVAILABLE' using errcode='23514';end if;
  if first_hire is not null and new.effective_from<first_hire then
    raise exception 'HR_ASSIGNMENT_BEFORE_CONTRACT_START' using errcode='23514';
  end if;
  return new;
end $$;

drop trigger if exists hr_leave_assignment_hire_guard on public.employee_time_off_policy_assignments;
create trigger hr_leave_assignment_hire_guard
before insert or update of effective_from,employee_id,tenant_id
on public.employee_time_off_policy_assignments
for each row execute function codezero_private.hr_assignment_not_before_hire();

drop trigger if exists hr_tracking_assignment_hire_guard on public.tt_policy_assignments;
create trigger hr_tracking_assignment_hire_guard
before insert or update of effective_from,employee_id,organization_id,level
on public.tt_policy_assignments
for each row execute function codezero_private.hr_assignment_not_before_hire();

revoke all on function codezero_private.hr_assignment_not_before_hire()
from public,anon,authenticated;
