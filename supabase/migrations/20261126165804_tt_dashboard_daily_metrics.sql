-- Daily organization metrics use recorded events and count each person once per indicator.
create index tt_exceptions_dashboard_late_idx
 on public.tt_attendance_exceptions(organization_id,occurred_at_utc)
 where exception_type = 'LATE_ARRIVAL' and resolution not in ('REJECTED','EXCUSED');

create index tt_open_shifts_dashboard_absence_idx
 on public.tt_open_shifts(organization_id,start_utc)
 where origin_shift_id is not null and reason in ('ABSENCE','NO_SHOW') and status <> 'CANCELLED';

create function public.tt_dashboard_daily_metrics(
  p_organization uuid,p_actor uuid,p_at timestamptz default statement_timestamp()
)
returns table(local_day date,time_zone text,late_people bigint,absence_coverage_people bigint)
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_zone text;
  v_day date;
  v_start timestamptz;
  v_end timestamptz;
begin
  if coalesce(codezero_private.tt_role(p_organization,p_actor),'') not in ('owner','admin') then
    raise exception 'ATTENDANCE_DASHBOARD_FORBIDDEN' using errcode='42501';
  end if;
  select settings.default_timezone into v_zone
  from public.tt_organization_settings settings where settings.organization_id = p_organization;
  v_zone := coalesce(v_zone,'America/Mexico_City');
  v_day := (p_at at time zone v_zone)::date;
  v_start := v_day::timestamp at time zone v_zone;
  v_end := (v_day+1)::timestamp at time zone v_zone;

  return query select v_day,v_zone,
    (select count(distinct anomaly.employee_id)
     from public.tt_attendance_exceptions anomaly
     where anomaly.organization_id = p_organization and anomaly.exception_type = 'LATE_ARRIVAL'
       and anomaly.resolution not in ('REJECTED','EXCUSED')
       and anomaly.occurred_at_utc >= v_start and anomaly.occurred_at_utc < v_end),
    (select count(distinct scheduled.employee_id)
     from public.tt_open_shifts coverage
     join public.tt_shifts_scheduled scheduled
       on scheduled.organization_id = coverage.organization_id and scheduled.id = coverage.origin_shift_id
     where coverage.organization_id = p_organization and coverage.reason in ('ABSENCE','NO_SHOW')
       and coverage.status <> 'CANCELLED' and coverage.origin_shift_id is not null
       and coverage.start_utc >= v_start and coverage.start_utc < v_end);
end
$$;
revoke all on function public.tt_dashboard_daily_metrics(uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.tt_dashboard_daily_metrics(uuid,uuid,timestamptz) to service_role;
