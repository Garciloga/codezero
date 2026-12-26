-- Contract/timesheet integrity: prevent direct writes to supervisor-approved
-- calculated cards and their child distributions, even through service-role APIs.
-- The signoff can be explicitly reopened (REJECTED) by the separate audited workflow.
create or replace function codezero_private.hr_assert_timecard_not_supervisor_approved(
 p_org uuid,p_employee uuid,p_period uuid,p_work_date date
) returns void
language plpgsql security invoker set search_path='' as $$
declare
 v_period uuid:=p_period;
 v_branch uuid;
 v_approved boolean:=false;
begin
 if p_org is null or p_employee is null then
   raise exception 'TIMECARD_MUTATION_SCOPE_INVALID' using errcode='23514';
 end if;
 if v_period is null and p_work_date is not null then
   select e.branch_id into v_branch from public.tt_employees e
    where e.organization_id=p_org and e.id=p_employee;
   select pp.id into v_period from public.tt_payroll_periods pp
    where pp.organization_id=p_org
      and pp.starts_on<=p_work_date and pp.ends_on>=p_work_date
      and (pp.branch_id is null or pp.branch_id=v_branch)
    order by (pp.branch_id is not null) desc limit 1;
 end if;
 if v_period is null then return;end if;
 select true into v_approved
 from public.tt_employee_period_signoffs s
 where s.organization_id=p_org and s.employee_id=p_employee
   and s.period_id=v_period and s.status='SUPERVISOR_APPROVED'
 for share;
 if coalesce(v_approved,false) then
   raise exception 'TIMESHEET_APPROVED_REQUIRES_REJECTION' using errcode='23514';
 end if;
end $$;
revoke all on function codezero_private.hr_assert_timecard_not_supervisor_approved(uuid,uuid,uuid,date)
from public,anon,authenticated;

create or replace function codezero_private.hr_guard_approved_timecard_mutation()
returns trigger
language plpgsql security invoker set search_path='' as $$
declare
 old_card record;
 new_card record;
begin
 if tg_table_name='tt_calculated_timecards' then
   if tg_op in ('UPDATE','DELETE') then
     perform codezero_private.hr_assert_timecard_not_supervisor_approved(
       old.organization_id,old.employee_id,old.period_id,old.work_date_local);
   end if;
   if tg_op in ('UPDATE','INSERT') then
     perform codezero_private.hr_assert_timecard_not_supervisor_approved(
       new.organization_id,new.employee_id,new.period_id,new.work_date_local);
   end if;
 else
   if tg_op in ('UPDATE','DELETE') then
     select c.organization_id,c.employee_id,c.period_id,c.work_date_local
     into old_card from public.tt_calculated_timecards c
     where c.id=old.timecard_id and c.organization_id=old.organization_id;
     if found then
       perform codezero_private.hr_assert_timecard_not_supervisor_approved(
         old_card.organization_id,old_card.employee_id,
         old_card.period_id,old_card.work_date_local);
     end if;
   end if;
   if tg_op in ('UPDATE','INSERT') then
     select c.organization_id,c.employee_id,c.period_id,c.work_date_local
     into new_card from public.tt_calculated_timecards c
     where c.id=new.timecard_id and c.organization_id=new.organization_id;
     if found then
       perform codezero_private.hr_assert_timecard_not_supervisor_approved(
         new_card.organization_id,new_card.employee_id,
         new_card.period_id,new_card.work_date_local);
     end if;
   end if;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
revoke all on function codezero_private.hr_guard_approved_timecard_mutation()
from public,anon,authenticated;

drop trigger if exists hr_timecard_approved_immutable on public.tt_calculated_timecards;
create trigger hr_timecard_approved_immutable
before insert or update or delete on public.tt_calculated_timecards
for each row execute function codezero_private.hr_guard_approved_timecard_mutation();

drop trigger if exists hr_timecard_buckets_approved_immutable on public.tt_timecard_pay_buckets;
create trigger hr_timecard_buckets_approved_immutable
before insert or update or delete on public.tt_timecard_pay_buckets
for each row execute function codezero_private.hr_guard_approved_timecard_mutation();

drop trigger if exists hr_timecard_allocations_approved_immutable on public.tt_project_time_allocations;
create trigger hr_timecard_allocations_approved_immutable
before insert or update or delete on public.tt_project_time_allocations
for each row execute function codezero_private.hr_guard_approved_timecard_mutation();
