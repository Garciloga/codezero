-- Partial requests cannot impersonate full-day coverage or lose their assigned schedule.
create or replace function codezero_private.leave_validate_partial_interval()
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
 if shift_mins<2 or shift_mins>1440 or interval_mins<1 or interval_mins>=shift_mins or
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
   -- Interior hourly gaps need multi-session no-show/payroll reconciliation.
   -- Keep this first release to leave at the shift start or shift end.
   if new.start_utc<>s.start_utc and new.end_utc<>s.end_utc
   then raise exception 'LEAVE_INTERIOR_INTERVAL_NOT_YET_SUPPORTED' using errcode='23514';end if;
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
create or replace function codezero_private.leave_partial_shift_freeze() returns trigger language plpgsql set search_path='' as $$
begin
 if row(new.employee_id,new.start_utc,new.end_utc,new.expected_break_minutes,new.status) is distinct from
    row(old.employee_id,old.start_utc,old.end_utc,old.expected_break_minutes,old.status)
  and exists(select 1 from public.leave_request_intervals i
    join public.leave_requests r on r.id=i.request_id and r.tenant_id=i.tenant_id
    where i.tenant_id=old.organization_id and i.shift_id=old.id
      and r.status in ('PENDING_APPROVAL','APPROVED'))
 then raise exception 'LEAVE_PARTIAL_SHIFT_LOCKED' using errcode='23514';end if;
 return new;
end $$;
drop trigger if exists leave_partial_shift_freeze on public.tt_shifts_scheduled;
create trigger leave_partial_shift_freeze before update of employee_id,start_utc,end_utc,expected_break_minutes,status on public.tt_shifts_scheduled
 for each row execute function codezero_private.leave_partial_shift_freeze();
