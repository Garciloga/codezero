-- QA correction: never treat dates excluded by the leave net-day engine as actual leave.
create or replace function codezero_private.leave_sync_shifts() returns trigger language plpgsql set search_path='' as $$
declare zone text; was_approved boolean:=false;
begin
 if tg_op='UPDATE' then was_approved:=(old.status='APPROVED'); end if;
 select coalesce(e.timezone,b.timezone,o.default_timezone,'UTC') into zone
 from public.tt_employees e
 left join public.tt_branches b on b.id=e.branch_id and b.organization_id=e.organization_id
 left join public.tt_organization_settings o on o.organization_id=e.organization_id
 where e.id=new.employee_id and e.organization_id=new.tenant_id;
 if new.status='APPROVED' and not was_approved then
   update public.tt_shifts_scheduled s set status='ON_LEAVE'
   where s.organization_id=new.tenant_id and s.employee_id=new.employee_id
     and s.status='SCHEDULED'
     and (s.start_utc at time zone zone)::date between new.start_date and new.end_date
     and not exists (select 1 from jsonb_array_elements(new.excluded_dates_breakdown) ex(value)
       where ex.value->>'date'=(s.start_utc at time zone zone)::date::text);
 elsif was_approved and new.status<>'APPROVED' then
   update public.tt_shifts_scheduled s set status='SCHEDULED'
   where s.organization_id=new.tenant_id and s.employee_id=new.employee_id
     and s.status='ON_LEAVE'
     and (s.start_utc at time zone zone)::date between new.start_date and new.end_date
     and not exists(
       select 1 from public.leave_requests r where r.id<>new.id and r.tenant_id=new.tenant_id
       and r.employee_id=new.employee_id and r.status='APPROVED'
       and (s.start_utc at time zone zone)::date between r.start_date and r.end_date
       and not exists (select 1 from jsonb_array_elements(r.excluded_dates_breakdown) ex(value)
       where ex.value->>'date'=(s.start_utc at time zone zone)::date::text)
     );
 end if;
 return new;
end $$;

create or replace function codezero_private.leave_reject_clock_in() returns trigger language plpgsql set search_path='' as $$
begin
 if new.state='WORKING' and exists(
  select 1 from public.leave_requests r
  join public.time_off_policies p on p.id=r.policy_id and p.tenant_id=r.tenant_id
  where r.tenant_id=new.organization_id and r.employee_id=new.employee_id
   and r.status='APPROVED'
   and coalesce(new.work_date_local,current_date) between r.start_date and r.end_date
   and not exists (select 1 from jsonb_array_elements(r.excluded_dates_breakdown) ex(value)
       where ex.value->>'date'=coalesce(new.work_date_local,current_date)::text)
   and coalesce((p.policy_config#>>'{payroll_and_compliance,block_clock_in_during_leave}')::boolean,false)
 ) then
  raise exception 'CLOCK_IN_BLOCKED_BY_APPROVED_LEAVE' using errcode='23514';
 end if;
 return new;
end $$;

create or replace function codezero_private.leave_new_shift_guard() returns trigger language plpgsql set search_path='' as $$
declare zone text;
begin
 if new.status not in ('SCHEDULED','COVERED') then return new;end if;
 select coalesce(e.timezone,b.timezone,o.default_timezone,'UTC') into zone
 from public.tt_employees e
 left join public.tt_branches b on b.id=e.branch_id and b.organization_id=e.organization_id
 left join public.tt_organization_settings o on o.organization_id=e.organization_id
 where e.id=new.employee_id and e.organization_id=new.organization_id;
 if exists(
  select 1 from public.leave_requests r where r.tenant_id=new.organization_id
    and r.employee_id=new.employee_id and r.status='APPROVED'
    and (new.start_utc at time zone zone)::date between r.start_date and r.end_date
    and not exists (select 1 from jsonb_array_elements(r.excluded_dates_breakdown) ex(value)
       where ex.value->>'date'=(new.start_utc at time zone zone)::date::text)
 ) then new.status:='ON_LEAVE';end if;
 return new;
end $$;
