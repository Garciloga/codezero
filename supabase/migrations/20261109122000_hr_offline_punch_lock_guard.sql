-- Extend the approved-period guard to device/offline punches as well as corrections.
-- All original records stay append-only; existing approved timecards are not rewritten.
create or replace function codezero_private.hr_guard_user_punch_into_approved_period()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
  local_work_date date;
  recorded_period_id uuid;
  active_period_id uuid;
  active_period_status public.tt_period_status;
  emp_branch uuid;
  approval text;
begin
  if new.source not in ('DEVICE','CORRECTION') or new.verdict is distinct from 'ACCEPTED'
  then return new;end if;

  select s.work_date_local,s.period_id,e.branch_id
  into local_work_date,recorded_period_id,emp_branch
  from public.tt_work_sessions s
  join public.tt_employees e
    on e.id=s.employee_id and e.organization_id=s.organization_id
  where s.id=new.work_session_id and s.employee_id=new.employee_id
    and s.organization_id=new.organization_id;
  if not found or local_work_date is null then
    raise exception 'PUNCH_SESSION_UNAVAILABLE' using errcode='23514';
  end if;
  if recorded_period_id is not null then
    select p.id,p.status into active_period_id,active_period_status
    from public.tt_payroll_periods p
    where p.organization_id=new.organization_id and p.id=recorded_period_id;
  else
    select p.id,p.status into active_period_id,active_period_status
    from public.tt_payroll_periods p
    where p.organization_id=new.organization_id
      and p.starts_on<=local_work_date and p.ends_on>=local_work_date
      and (p.branch_id is null or p.branch_id=emp_branch)
    order by (p.branch_id is not null) desc limit 1;
  end if;
  if active_period_id is null then return new;end if;
  if active_period_status in ('LOCKED','EXPORTED') then
    raise exception 'PERIOD_LOCKED' using errcode='23514';end if;
  select s.status into approval from public.tt_employee_period_signoffs s
  where s.organization_id=new.organization_id
    and s.period_id=active_period_id and s.employee_id=new.employee_id;
  if approval='SUPERVISOR_APPROVED' then
    raise exception 'TIMESHEET_APPROVED_REQUIRES_REJECTION' using errcode='23514';
  end if;
  return new;
end $$;

drop trigger if exists hr_correction_approved_period_guard on public.tt_time_punches_raw;
drop trigger if exists hr_user_punch_approved_period_guard on public.tt_time_punches_raw;
create trigger hr_user_punch_approved_period_guard
before insert on public.tt_time_punches_raw
for each row execute function codezero_private.hr_guard_user_punch_into_approved_period();
revoke all on function codezero_private.hr_guard_user_punch_into_approved_period()
from public,anon,authenticated;
