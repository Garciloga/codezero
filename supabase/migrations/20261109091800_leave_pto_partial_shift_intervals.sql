-- Safe first slice: one scheduled shift / one calendar day, exact interval in UTC.
-- Payable shifts with unknown break placement are not eligible for partial approval.
create table public.leave_request_intervals(
 id uuid primary key default uuid_generate_v4(),
 tenant_id uuid not null,
 employee_id uuid not null,
 request_id uuid not null,
 shift_id uuid not null,
 start_utc timestamptz not null,
 end_utc timestamptz not null,
 covered_units numeric(8,4) not null,
 created_at timestamptz not null default now(),
 constraint leave_partial_positive check(end_utc>start_utc and covered_units>0),
 constraint leave_partial_one_interval unique(tenant_id,request_id),
 foreign key(tenant_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(tenant_id,request_id) references public.leave_requests(tenant_id,id),
 foreign key(tenant_id,shift_id) references public.tt_shifts_scheduled(organization_id,id)
);
create index leave_partial_overlap_idx on public.leave_request_intervals(tenant_id,employee_id,start_utc,end_utc);
create index leave_partial_shift_idx on public.leave_request_intervals(tenant_id,shift_id);
alter table public.leave_request_intervals enable row level security;
revoke all on public.leave_request_intervals from public,anon,authenticated,service_role;
grant select on public.leave_request_intervals to service_role;
create trigger leave_partial_immutable before update or delete on public.leave_request_intervals
 for each row execute function codezero_private.leave_immutable();
create trigger leave_partial_no_truncate before truncate on public.leave_request_intervals
 for each statement execute function codezero_private.leave_immutable();

create function codezero_private.leave_validate_partial_interval()
returns trigger language plpgsql set search_path='' as $$
declare
 r public.leave_requests%rowtype; s public.tt_shifts_scheduled%rowtype;
 tz text; port public.day_portion_type; shift_mins integer; interval_mins integer;
 units_expected numeric(8,4); unit text; mid timestamptz;
begin
 select * into r from public.leave_requests
 where id=new.request_id and tenant_id=new.tenant_id and employee_id=new.employee_id for key share;
 if not found or r.status<>'PENDING_APPROVAL' or r.start_date<>r.end_date
 then raise exception 'LEAVE_PARTIAL_REQUEST_INVALID' using errcode='23514';end if;
 port:=case when r.start_day_portion<>'FULL_DAY' then r.start_day_portion else r.end_day_portion end;
 if port not in ('HALF_DAY_AM','HALF_DAY_PM','HOURLY') or
   (r.start_day_portion<>'FULL_DAY' and r.end_day_portion<>'FULL_DAY' and r.start_day_portion<>r.end_day_portion)
 then raise exception 'LEAVE_PARTIAL_PORTION_INVALID' using errcode='23514';end if;
 select * into s from public.tt_shifts_scheduled
 where id=new.shift_id and organization_id=new.tenant_id and employee_id=new.employee_id for key share;
 if not found or s.status not in ('SCHEDULED','COVERED') or s.expected_break_minutes<>0
 then raise exception 'LEAVE_PARTIAL_SHIFT_NOT_ELIGIBLE' using errcode='23514';end if;
 select coalesce(e.timezone,b.timezone,o.default_timezone,'UTC') into tz
 from public.tt_employees e
 left join public.tt_branches b on b.id=e.branch_id and b.organization_id=e.organization_id
 left join public.tt_organization_settings o on o.organization_id=e.organization_id
 where e.id=new.employee_id and e.organization_id=new.tenant_id;
 if (s.start_utc at time zone tz)::date<>r.start_date or
     new.start_utc<s.start_utc or new.end_utc>s.end_utc
 then raise exception 'LEAVE_PARTIAL_OUTSIDE_SHIFT' using errcode='23514';end if;
 shift_mins:=extract(epoch from (s.end_utc-s.start_utc))::integer/60;
 interval_mins:=extract(epoch from (new.end_utc-new.start_utc))::integer/60;
 if shift_mins<2 or shift_mins>1440 or interval_mins<1 or
   (s.end_utc-s.start_utc)<>make_interval(mins=>shift_mins) or
   (new.end_utc-new.start_utc)<>make_interval(mins=>interval_mins)
 then raise exception 'LEAVE_PARTIAL_MINUTES_INVALID' using errcode='23514';end if;
 if port in ('HALF_DAY_AM','HALF_DAY_PM') then
   if shift_mins%2<>0 then raise exception 'LEAVE_UNEVEN_HALF_SHIFT' using errcode='23514';end if;
   mid:=s.start_utc+make_interval(mins=>shift_mins/2);
   if (port='HALF_DAY_AM' and (new.start_utc<>s.start_utc or new.end_utc<>mid))
     or (port='HALF_DAY_PM' and (new.start_utc<>mid or new.end_utc<>s.end_utc))
   then raise exception 'LEAVE_HALF_DAY_INTERVAL_INVALID' using errcode='23514';end if;
 elsif port='HOURLY' then
   if r.requested_hours_per_day is null or r.requested_hours_per_day<=0 or
     interval_mins::numeric/60<>r.requested_hours_per_day
   then raise exception 'LEAVE_HOURLY_DURATION_MISMATCH' using errcode='23514';end if;
 end if;
 select p.policy_config#>>'{unit_settings,tracking_unit}' into unit
 from public.time_off_policies p where p.id=r.policy_id and p.tenant_id=r.tenant_id;
 if unit='HOURS' then units_expected:=round(interval_mins::numeric/60,4);
 elsif unit='DAYS' then units_expected:=round(interval_mins::numeric/shift_mins,4);
 else raise exception 'LEAVE_PARTIAL_UNIT_INVALID' using errcode='23514';end if;
 if new.covered_units<>units_expected or r.net_deductible_units<>units_expected
 then raise exception 'LEAVE_PARTIAL_UNITS_MISMATCH' using errcode='23514';end if;
 if exists(select 1 from public.leave_request_intervals x
   join public.leave_requests other on other.tenant_id=x.tenant_id and other.id=x.request_id
   where x.tenant_id=new.tenant_id and x.employee_id=new.employee_id and x.request_id<>new.request_id
     and other.status in ('PENDING_APPROVAL','APPROVED') and
     x.start_utc<new.end_utc and x.end_utc>new.start_utc)
 then raise exception 'LEAVE_PARTIAL_INTERVAL_OVERLAP' using errcode='23514';end if;
 return new;
end $$;
create trigger leave_partial_interval_validate before insert on public.leave_request_intervals
 for each row execute function codezero_private.leave_validate_partial_interval();

create function public.leave_submit_partial_request(
 p_tenant uuid,p_employee uuid,p_policy uuid,p_actor uuid,p_date date,
 p_portion public.day_portion_type,p_hours numeric,p_units numeric,p_reason text,
 p_attachment text,p_certificate text,p_delegate uuid,p_allocations jsonb,
 p_idempotency uuid,p_shift uuid,p_interval_start timestamptz,p_interval_end timestamptz
) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid; old_interval public.leave_request_intervals%rowtype;
begin
 if p_date is null or p_portion not in ('HALF_DAY_AM','HALF_DAY_PM','HOURLY')
   or p_shift is null or p_interval_start is null or p_interval_end is null
   or p_units is null or p_units<=0 or p_idempotency is null
 then raise exception 'LEAVE_PARTIAL_ARGS_INVALID' using errcode='23514';end if;
 rid:=public.leave_submit_request(p_tenant,p_employee,p_policy,p_actor,p_date,p_date,
   p_portion,p_portion,p_hours,1,p_units,'[]'::jsonb,p_reason,p_attachment,
   p_certificate,p_delegate,p_allocations,p_idempotency);
 select * into old_interval from public.leave_request_intervals
 where tenant_id=p_tenant and request_id=rid;
 if found then
   if old_interval.shift_id is distinct from p_shift
     or old_interval.start_utc is distinct from p_interval_start
     or old_interval.end_utc is distinct from p_interval_end
     or old_interval.covered_units is distinct from p_units
   then raise exception 'LEAVE_PARTIAL_IDEMPOTENCY_MISMATCH' using errcode='23514';end if;
   return rid;
 end if;
 insert into public.leave_request_intervals(
 tenant_id,employee_id,request_id,shift_id,start_utc,end_utc,covered_units
 ) values(p_tenant,p_employee,rid,p_shift,p_interval_start,p_interval_end,p_units);
 return rid;
end $$;
revoke all on function public.leave_submit_partial_request(
 uuid,uuid,uuid,uuid,date,public.day_portion_type,numeric,numeric,text,text,text,uuid,jsonb,uuid,uuid,timestamptz,timestamptz
) from public,anon,authenticated;
grant execute on function public.leave_submit_partial_request(
 uuid,uuid,uuid,uuid,date,public.day_portion_type,numeric,numeric,text,text,text,uuid,jsonb,uuid,uuid,timestamptz,timestamptz
) to service_role;

create or replace function codezero_private.leave_reject_unreconciled_partial_approval()
returns trigger language plpgsql set search_path='' as $$
declare partial boolean; intervals integer; covered numeric(8,4);
begin
 partial:=new.start_day_portion<>'FULL_DAY' or new.end_day_portion<>'FULL_DAY' or new.requested_hours_per_day is not null;
 if new.status='APPROVED' and partial then
  select count(*),sum(covered_units) into intervals,covered
  from public.leave_request_intervals
  where tenant_id=new.tenant_id and request_id=new.id and employee_id=new.employee_id;
  if intervals<>1 or covered is distinct from new.net_deductible_units
   then raise exception 'PARTIAL_LEAVE_INTERVAL_REQUIRED' using errcode='23514';end if;
 end if;
 return new;
end $$;

-- A scheduled shift's identity cannot move while an allocated interval references it.
create function codezero_private.leave_partial_shift_freeze() returns trigger language plpgsql set search_path='' as $$
begin
 if row(new.employee_id,new.start_utc,new.end_utc,new.expected_break_minutes) is distinct from
    row(old.employee_id,old.start_utc,old.end_utc,old.expected_break_minutes)
  and exists(select 1 from public.leave_request_intervals i
    join public.leave_requests r on r.id=i.request_id and r.tenant_id=i.tenant_id
    where i.tenant_id=old.organization_id and i.shift_id=old.id
      and r.status in ('PENDING_APPROVAL','APPROVED'))
 then raise exception 'LEAVE_PARTIAL_SHIFT_LOCKED' using errcode='23514';end if;
 return new;
end $$;
create trigger leave_partial_shift_freeze before update of employee_id,start_utc,end_utc,expected_break_minutes
 on public.tt_shifts_scheduled for each row execute function codezero_private.leave_partial_shift_freeze();

-- Full-day functions retain ON_LEAVE behavior; partial dates remain scheduled.
create or replace function codezero_private.leave_sync_shifts() returns trigger language plpgsql set search_path='' as $$
declare zone text; was_approved boolean:=false;
begin
 if tg_op='UPDATE' then was_approved:=(old.status='APPROVED'); end if;
 select coalesce(e.timezone,b.timezone,o.default_timezone,'UTC') into zone
 from public.tt_employees e
 left join public.tt_branches b on b.id=e.branch_id and b.organization_id=e.organization_id
 left join public.tt_organization_settings o on o.organization_id=e.organization_id
 where e.id=new.employee_id and e.organization_id=new.tenant_id;
 if new.status='APPROVED' and not was_approved and new.start_day_portion='FULL_DAY' and new.end_day_portion='FULL_DAY' and new.requested_hours_per_day is null then
   update public.tt_shifts_scheduled s set status='ON_LEAVE'
   where s.organization_id=new.tenant_id and s.employee_id=new.employee_id
     and s.status='SCHEDULED'
     and (s.start_utc at time zone zone)::date between new.start_date and new.end_date
     and not exists (select 1 from jsonb_array_elements(new.excluded_dates_breakdown) ex(value)
       where ex.value->>'date'=(s.start_utc at time zone zone)::date::text);
 elsif was_approved and new.status<>'APPROVED' and old.start_day_portion='FULL_DAY' and old.end_day_portion='FULL_DAY' and old.requested_hours_per_day is null then
   update public.tt_shifts_scheduled s set status='SCHEDULED'
   where s.organization_id=new.tenant_id and s.employee_id=new.employee_id
     and s.status='ON_LEAVE'
     and (s.start_utc at time zone zone)::date between new.start_date and new.end_date
     and not exists(
       select 1 from public.leave_requests r where r.id<>new.id and r.tenant_id=new.tenant_id
       and r.employee_id=new.employee_id and r.status='APPROVED'
       and r.start_day_portion='FULL_DAY' and r.end_day_portion='FULL_DAY' and r.requested_hours_per_day is null
       and (s.start_utc at time zone zone)::date between r.start_date and r.end_date
       and not exists (select 1 from jsonb_array_elements(r.excluded_dates_breakdown) ex(value)
       where ex.value->>'date'=(s.start_utc at time zone zone)::date::text)
     );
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
    and r.start_day_portion='FULL_DAY' and r.end_day_portion='FULL_DAY' and r.requested_hours_per_day is null
    and (new.start_utc at time zone zone)::date between r.start_date and r.end_date
    and not exists (select 1 from jsonb_array_elements(r.excluded_dates_breakdown) ex(value)
       where ex.value->>'date'=(new.start_utc at time zone zone)::date::text)
 ) then new.status:='ON_LEAVE';end if;
 return new;
end $$;
create or replace function codezero_private.leave_reject_clock_in() returns trigger language plpgsql set search_path='' as $$
begin
 if new.state='WORKING' and exists(
  select 1 from public.leave_requests r
  join public.time_off_policies p on p.id=r.policy_id and p.tenant_id=r.tenant_id
  where r.tenant_id=new.organization_id and r.employee_id=new.employee_id
   and r.status='APPROVED' 
   and r.start_day_portion='FULL_DAY' and r.end_day_portion='FULL_DAY' and r.requested_hours_per_day is null
   and coalesce(new.work_date_local,current_date) between r.start_date and r.end_date
   and not exists (select 1 from jsonb_array_elements(r.excluded_dates_breakdown) ex(value)
       where ex.value->>'date'=coalesce(new.work_date_local,current_date)::text)
   and coalesce((p.policy_config#>>'{payroll_and_compliance,block_clock_in_during_leave}')::boolean,false)
 ) then
  raise exception 'CLOCK_IN_BLOCKED_BY_APPROVED_LEAVE' using errcode='23514';
 end if;
 if new.state='WORKING' and exists(
   select 1 from public.leave_request_intervals i
   join public.leave_requests r on r.id=i.request_id and r.tenant_id=i.tenant_id
   join public.time_off_policies p on p.id=r.policy_id and p.tenant_id=r.tenant_id
   where i.tenant_id=new.organization_id and i.employee_id=new.employee_id
     and r.status='APPROVED'
     and coalesce((p.policy_config#>>'{payroll_and_compliance,block_clock_in_during_leave}')::boolean,false)
     and coalesce(new.clock_in_utc,now())>=i.start_utc
     and coalesce(new.clock_in_utc,now())<i.end_utc
 ) then raise exception 'CLOCK_IN_BLOCKED_BY_PARTIAL_LEAVE' using errcode='23514';end if;
 return new;
end $$;

-- If an offline clock-in occurred inside a protected leave interval, refuse
-- the accepted punch even if a session was opened before this trigger executes.
create function codezero_private.leave_partial_punch_gate() returns trigger language plpgsql set search_path='' as $$
begin
 if new.punch_type='CLOCK_IN' and new.verdict='ACCEPTED' and exists(
  select 1 from public.leave_request_intervals i
  join public.leave_requests r on r.id=i.request_id and r.tenant_id=i.tenant_id
  join public.time_off_policies p on p.id=r.policy_id and p.tenant_id=r.tenant_id
  where i.tenant_id=new.organization_id and i.employee_id=new.employee_id
    and r.status='APPROVED' and new.recorded_at_utc>=i.start_utc and new.recorded_at_utc<i.end_utc
    and coalesce((p.policy_config#>>'{payroll_and_compliance,block_clock_in_during_leave}')::boolean,false)
 ) then raise exception 'CLOCK_IN_BLOCKED_BY_PARTIAL_LEAVE' using errcode='23514';end if;
 return new;
end $$;
create trigger leave_partial_punch_gate before insert on public.tt_time_punches_raw
 for each row execute function codezero_private.leave_partial_punch_gate();
