-- Daily organization metrics use recorded events and count each person once per indicator.
create index tt_exceptions_dashboard_late_idx
 on public.tt_attendance_exceptions(organization_id,occurred_at_utc)
 where exception_type = 'LATE_ARRIVAL' and resolution not in ('REJECTED','EXCUSED');

create index tt_open_shifts_dashboard_absence_idx
 on public.tt_open_shifts(organization_id,start_utc)
 where origin_shift_id is not null and reason in ('ABSENCE','NO_SHOW') and status <> 'CANCELLED';

create index tt_shifts_dashboard_start_idx
 on public.tt_shifts_scheduled(organization_id,start_utc)
 where status in ('SCHEDULED','COVERED','OPEN_FOR_COVERAGE');

create index tt_sessions_dashboard_shift_idx
 on public.tt_work_sessions(organization_id,scheduled_shift_id)
 where scheduled_shift_id is not null;

create index tt_presence_dashboard_verified_idx
 on public.tt_presence_shield_evidence(organization_id,recorded_at_utc)
 where result = 'VERIFIED' and branch_id is not null;

create function public.tt_dashboard_daily_metrics(
  p_organization uuid,p_actor uuid,p_at timestamptz default statement_timestamp(),
  p_branch uuid default null,p_department uuid default null,p_team uuid default null,p_supervisor uuid default null
)
returns table(
  local_day date,time_zone text,late_people bigint,absence_coverage_people bigint,
  active_people bigint,open_sessions bigint,people_on_break bigint,pending_provisional bigint,
  pending_exceptions bigint,pending_corrections bigint,open_shifts bigint,
  shifts_started_today bigint,shifts_with_entry_today bigint,shifts_without_entry_today bigint,shifts_upcoming_today bigint,
  shifts_in_progress_without_entry bigint,shifts_ended_without_entry bigint,
  shifts_with_entry_and_exit bigint,shifts_ended_without_exit bigint,verified_entry_people bigint,verified_entries_by_branch jsonb
)
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_zone text;
  v_day date;
  v_start timestamptz;
  v_end timestamptz;
  v_filtered boolean := p_branch is not null or p_department is not null or p_team is not null or p_supervisor is not null;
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

  return query
  with cohort as materialized (
    select employee.id
    from public.tt_employees employee
    where v_filtered and employee.organization_id = p_organization
      and (p_branch is null or employee.branch_id = p_branch)
      and (p_department is null or employee.department_id = p_department)
      and ((p_team is null and p_supervisor is null) or exists (
        select 1 from public.organization_memberships member
        where member.organization_id = employee.organization_id and member.user_id = employee.user_id and member.active
          and (p_supervisor is null or (
            member.reports_to = p_supervisor and exists (
              select 1 from public.organization_memberships supervisor
              where supervisor.organization_id = member.organization_id and supervisor.user_id = p_supervisor
                and supervisor.active and supervisor.role in ('owner','admin','manager','supervisor')
            )
          ))
          and (p_team is null or exists (
            select 1 from public.organization_team_members membership
            where membership.organization_id = member.organization_id and membership.user_id = member.user_id
              and membership.team_id = p_team
          ))
      ))
  ), day_shifts as (
    select scheduled.start_utc <= p_at as started, scheduled.end_utc <= p_at as ended,
      scheduled.start_utc <= p_at and coalesce(marks.has_entry,false) as has_entry,
      scheduled.start_utc <= p_at and coalesce(marks.has_entry_and_exit,false) as has_entry_and_exit
    from public.tt_shifts_scheduled scheduled
    left join lateral (
      select bool_or(entry_at is not null) as has_entry,
        bool_or(exit_at > entry_at) as has_entry_and_exit
      from (
        select min(punch.recorded_at_utc) filter (where punch.punch_type = 'CLOCK_IN') as entry_at,
          max(punch.recorded_at_utc) filter (where punch.punch_type = 'CLOCK_OUT') as exit_at
        from public.tt_work_sessions session
        join public.tt_time_punches_raw punch
          on punch.organization_id = session.organization_id and punch.work_session_id = session.id
          and punch.employee_id = session.employee_id
        where session.organization_id = scheduled.organization_id and session.scheduled_shift_id = scheduled.id
          and session.employee_id = scheduled.employee_id
          and punch.punch_type in ('CLOCK_IN','CLOCK_OUT')
          and punch.verdict = 'ACCEPTED' and punch.recorded_at_utc <= p_at
        group by session.id
      ) session_marks
    ) marks on scheduled.start_utc <= p_at
    where scheduled.organization_id = p_organization
      and scheduled.status in ('SCHEDULED','COVERED','OPEN_FOR_COVERAGE')
      -- A scheduled shift is at most 24 hours. Bound the indexed start search but include overnight overlap.
      and scheduled.start_utc >= v_start - interval '24 hours'
      and scheduled.start_utc < v_end and scheduled.end_utc > v_start
      and (not v_filtered or scheduled.employee_id in (select id from cohort))
  ), coverage_counts as (
    select count(*) filter (where started) as started,
      count(*) filter (where has_entry) as with_entry,
      count(*) filter (where started and not has_entry) as without_entry,
      count(*) filter (where not started) as upcoming,
      count(*) filter (where started and not ended and not has_entry) as in_progress_without_entry,
      count(*) filter (where ended and not has_entry) as ended_without_entry,
      count(*) filter (where has_entry_and_exit) as with_entry_and_exit,
      count(*) filter (where ended and has_entry and not has_entry_and_exit) as ended_without_exit
    from day_shifts
  ), verified_people as materialized (
    select distinct evidence.employee_id,evidence.branch_id
     from public.tt_presence_shield_evidence evidence
     join public.tt_time_punches_raw punch
       on punch.organization_id = evidence.organization_id and punch.employee_id = evidence.employee_id
       and punch.client_punch_id = evidence.client_punch_id and punch.recorded_at_utc = evidence.recorded_at_utc
     where evidence.organization_id = p_organization and evidence.result = 'VERIFIED' and evidence.branch_id is not null
       and evidence.recorded_at_utc >= v_start and evidence.recorded_at_utc < v_end
       and evidence.recorded_at_utc <= p_at and punch.work_session_id is not null
       and punch.punch_type = 'CLOCK_IN' and punch.verdict = 'ACCEPTED'
       and punch.source in ('DEVICE','KIOSK') and not punch.is_offline_sync
       and (not v_filtered or evidence.employee_id in (select id from cohort))
       and not exists (
         select 1 from public.tt_time_punches_raw other
         where other.organization_id = punch.organization_id and other.employee_id = punch.employee_id
           and other.work_session_id = punch.work_session_id and other.punch_type = 'CLOCK_IN'
           and other.verdict = 'ACCEPTED' and other.source in ('DEVICE','KIOSK') and other.id <> punch.id
       )
  )
  select v_day,v_zone,
    (select count(distinct anomaly.employee_id)
     from public.tt_attendance_exceptions anomaly
     where anomaly.organization_id = p_organization and anomaly.exception_type = 'LATE_ARRIVAL'
       and anomaly.resolution not in ('REJECTED','EXCUSED')
       and anomaly.occurred_at_utc >= v_start and anomaly.occurred_at_utc < v_end
       and (not v_filtered or anomaly.employee_id in (select id from cohort))),
    (select count(distinct scheduled.employee_id)
     from public.tt_open_shifts coverage
     join public.tt_shifts_scheduled scheduled
       on scheduled.organization_id = coverage.organization_id and scheduled.id = coverage.origin_shift_id
     where coverage.organization_id = p_organization and coverage.reason in ('ABSENCE','NO_SHOW')
       and coverage.status <> 'CANCELLED' and coverage.origin_shift_id is not null
       and coverage.start_utc >= v_start and coverage.start_utc < v_end
       and (not v_filtered or scheduled.employee_id in (select id from cohort))),
    (select count(*) from public.tt_employees employee
     where employee.organization_id = p_organization and employee.active
       and (not v_filtered or employee.id in (select id from cohort))),
    sessions.open_count,sessions.break_count,
    (select count(*) from public.tt_presence_shield_evidence evidence
     where evidence.organization_id = p_organization and evidence.result = 'PROVISIONAL' and evidence.review_status = 'PENDING'
       and (not v_filtered or evidence.employee_id in (select id from cohort))),
    (select count(*) from public.tt_attendance_exceptions anomaly
     where anomaly.organization_id = p_organization and anomaly.resolution = 'PENDING'
       and (not v_filtered or anomaly.employee_id in (select id from cohort))),
    (select count(*) from public.tt_correction_requests correction
     where correction.organization_id = p_organization and correction.status = 'PENDING'
       and (not v_filtered or correction.employee_id in (select id from cohort))),
    (select count(*) from public.tt_open_shifts coverage
     where coverage.organization_id = p_organization and coverage.status = 'OPEN'
       and (not v_filtered or exists (
         select 1 from public.tt_shifts_scheduled scheduled
         where scheduled.organization_id = coverage.organization_id and scheduled.id = coverage.origin_shift_id
           and scheduled.employee_id in (select id from cohort)
       ))),
    coverage_counts.started,coverage_counts.with_entry,coverage_counts.without_entry,coverage_counts.upcoming,
    coverage_counts.in_progress_without_entry,coverage_counts.ended_without_entry,
    coverage_counts.with_entry_and_exit,coverage_counts.ended_without_exit,
    (select count(distinct employee_id) from verified_people),
    (select coalesce(jsonb_agg(jsonb_build_object('id',branch.id,'name',branch.name,'people',counts.people)
      order by counts.people desc,branch.name,branch.id),'[]'::jsonb)
     from (select branch_id,count(*) as people from verified_people group by branch_id) counts
     join public.tt_branches branch on branch.organization_id = p_organization and branch.id = counts.branch_id)
  from (
    select count(*) as open_count,count(*) filter (where session.state in ('ON_BREAK','ON_MEAL')) as break_count
    from public.tt_work_sessions session
    where session.organization_id = p_organization and session.state in ('WORKING','ON_BREAK','ON_MEAL')
      and (not v_filtered or session.employee_id in (select id from cohort))
  ) sessions cross join coverage_counts;
end
$$;
revoke all on function public.tt_dashboard_daily_metrics(uuid,uuid,timestamptz,uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.tt_dashboard_daily_metrics(uuid,uuid,timestamptz,uuid,uuid,uuid,uuid) to service_role;
