-- Reconcile interior hourly leave across split work sessions, retaining payroll review guards.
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
   -- Interior hourly spans are now eligible; the aggregate shift reconciler
   -- evaluates the two worked segments without manufacturing paid hours.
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

-- If a worker has already recorded time overlapping an interior PTO interval,
-- reject approval; require HR to reconcile the timecard before granting leave.
create function codezero_private.leave_reject_preexisting_partial_work()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.status='APPROVED' and old.status<>'APPROVED' and
   (new.start_day_portion<>'FULL_DAY' or new.end_day_portion<>'FULL_DAY'
    or new.requested_hours_per_day is not null) and exists(
     select 1 from public.leave_request_intervals i
     join public.tt_work_sessions sess
       on sess.organization_id=i.tenant_id and sess.employee_id=i.employee_id
       and sess.scheduled_shift_id=i.shift_id
     where i.tenant_id=new.tenant_id and i.request_id=new.id
       and sess.clock_in_utc is not null
       and sess.clock_in_utc<i.end_utc
       and coalesce(sess.clock_out_utc,clock_timestamp())>i.start_utc
   ) then
   raise exception 'LEAVE_PARTIAL_EXISTING_WORK_REQUIRES_RECONCILIATION' using errcode='23514';
 end if;
 return new;
end $$;
create trigger leave_partial_preexisting_work_guard
 before update of status on public.leave_requests
 for each row execute function codezero_private.leave_reject_preexisting_partial_work();

-- A new explicit exception type blocks automatic approval of recorded work
-- that crosses approved partial leave; actual worked time is never silently removed.
alter type public.tt_exception_type add value if not exists 'LEAVE_WORK_OVERLAP';
