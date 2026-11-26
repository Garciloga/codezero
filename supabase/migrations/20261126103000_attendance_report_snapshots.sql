-- Scratch data for attendance exports. Separate from original marks and historical inspection evidence.
create table public.tt_report_snapshots (
  job_id uuid primary key references public.ops_jobs(id),
  organization_id uuid not null references public.organizations(id),
  captured_at timestamptz not null default statement_timestamp(),
  row_count integer not null default 0 check (row_count between 0 and 500000)
);
create table public.tt_report_snapshot_rows (
  job_id uuid not null references public.tt_report_snapshots(job_id) on delete cascade,
  ordinal integer not null check (ordinal between 1 and 500000),
  row_data jsonb not null check (jsonb_typeof(row_data) = 'object'),
  primary key (job_id, ordinal)
);
alter table public.tt_report_snapshots enable row level security;
alter table public.tt_report_snapshot_rows enable row level security;
revoke all on public.tt_report_snapshots, public.tt_report_snapshot_rows from public, anon, authenticated, service_role;
grant select, insert on public.tt_report_snapshots, public.tt_report_snapshot_rows to service_role;
grant update (row_count) on public.tt_report_snapshots to service_role;

create index tt_exceptions_pending_timecard_idx
 on public.tt_attendance_exceptions(organization_id,timecard_id)
 where resolution = 'PENDING' and timecard_id is not null;

-- One service-only source for the same assignment filters in direct and queued reports.
create function public.tt_report_assignment_scope(
  p_organization uuid,p_from date,p_to date,p_supervisor uuid,p_team uuid,p_verified_branch uuid,
  p_pending_incidents boolean default false
)
returns setof public.tt_calculated_timecards
language sql stable security invoker
as $$
  select card.*
  from (
    select c.* from public.tt_calculated_timecards c
    where p_verified_branch is null and c.organization_id = p_organization
      and c.work_date_local between p_from and p_to
    union all
    select c.* from public.tt_report_verified_branch(p_organization,p_verified_branch,p_from,p_to) c
    where p_verified_branch is not null
  ) card
  where p_to - p_from between 0 and 61
    and (not p_pending_incidents or exists (
      select 1 from public.tt_attendance_exceptions incident
      where incident.organization_id = card.organization_id and incident.timecard_id = card.id
        and incident.employee_id = card.employee_id and incident.resolution = 'PENDING'
    ))
    and (
      (p_supervisor is null and p_team is null)
      or exists (
        select 1
        from public.tt_employees employee
        join public.organization_memberships member
          on member.organization_id = employee.organization_id and member.user_id = employee.user_id and member.active
        where employee.organization_id = card.organization_id and employee.id = card.employee_id
          and (p_supervisor is null or (
            member.reports_to = p_supervisor and exists (
              select 1 from public.organization_memberships supervisor
              where supervisor.organization_id = member.organization_id and supervisor.user_id = p_supervisor
                and supervisor.active and supervisor.role in ('owner','admin','manager','supervisor')
            )
          ))
          and (p_team is null or exists (
            select 1 from public.organization_team_members team_member
            where team_member.organization_id = member.organization_id and team_member.user_id = member.user_id
              and team_member.team_id = p_team
          ))
      )
    )
$$;

revoke all on function public.tt_report_assignment_scope(uuid,date,date,uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.tt_report_assignment_scope(uuid,date,date,uuid,uuid,uuid,boolean) to service_role;

create function public.tt_capture_report_snapshot(p_job uuid, p_lease uuid)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  v_job public.ops_jobs;
  v_org uuid;
  v_from date;
  v_to date;
  v_status text;
  v_branch uuid;
  v_department uuid;
  v_verified_branch uuid;
  v_employee_number text;
  v_rotation_plan uuid;
  v_supervisor uuid;
  v_team uuid;
  v_pending_incidents boolean;
  v_count integer;
begin
  -- Serialize attempts for the same job. The queue gives a new lease when a retry is claimed.
  select * into v_job from public.ops_jobs job
  where job.id = p_job and job.kind = 'attendance.report' and job.state = 'running'
    and job.lease = p_lease and job.lease_until > clock_timestamp()
  for update;
  if not found then raise exception 'ATTENDANCE_REPORT_LEASE_LOST'; end if;

  v_org := (v_job.payload->>'organizationId')::uuid;
  v_from := (v_job.payload->>'from')::date;
  v_to := (v_job.payload->>'to')::date;
  v_status := nullif(v_job.payload->>'status','');
  v_branch := nullif(v_job.payload->>'branchId','')::uuid;
  v_department := nullif(v_job.payload->>'departmentId','')::uuid;
  v_verified_branch := nullif(v_job.payload->>'verifiedBranchId','')::uuid;
  v_employee_number := nullif(v_job.payload->>'employeeNumber','');
  v_rotation_plan := nullif(v_job.payload->>'rotationPlanId','')::uuid;
  v_supervisor := nullif(v_job.payload->>'supervisorId','')::uuid;
  v_team := nullif(v_job.payload->>'teamId','')::uuid;
  v_pending_incidents := coalesce(v_job.payload->>'incidents','') = 'PENDING';
  if v_org is null or v_from is null or v_to is null or v_to - v_from not between 0 and 61
     or (v_employee_number is not null and v_employee_number !~ '^[A-Za-z0-9_.-]{1,40}$')
     or (v_status is not null and v_status not in ('CALCULATED','NEEDS_REVIEW','APPROVED'))
  then raise exception 'ATTENDANCE_REPORT_INVALID_SCOPE'; end if;

  if v_job.created_by is null or coalesce(codezero_private.tt_role(v_org,v_job.created_by),'') not in ('owner','admin') then
    raise exception 'ATTENDANCE_REPORT_PERMISSION_REVOKED';
  end if;

  select snapshot.row_count into v_count from public.tt_report_snapshots snapshot
  where snapshot.job_id = p_job and snapshot.organization_id = v_org;
  if found then return v_count; end if;

  insert into public.tt_report_snapshots(job_id,organization_id) values (p_job,v_org);
  -- One statement reads the entire source selection under a single MVCC snapshot.
  with candidates as (
    select * from public.tt_report_assignment_scope(v_org,v_from,v_to,v_supervisor,v_team,v_verified_branch,v_pending_incidents)
  ), selected as materialized (
    select c.id,c.organization_id,c.employee_id,c.work_session_id,c.work_date_local,c.effective_start_utc,
      c.effective_end_utc,c.worked_minutes,c.regular_minutes,c.overtime_minutes,c.status,
      employee.display_name,employee.employee_number,department.name as department_name,branch.name as scheduled_branch
    from candidates c
    join public.tt_employees employee
      on employee.organization_id = c.organization_id and employee.id = c.employee_id
    left join public.tt_departments department
      on department.organization_id = employee.organization_id and department.id = employee.department_id
    left join public.tt_work_sessions session
      on session.organization_id = c.organization_id and session.id = c.work_session_id
    left join public.tt_shifts_scheduled shift
      on shift.organization_id = session.organization_id and shift.id = session.scheduled_shift_id
    left join public.tt_branches branch
      on branch.organization_id = shift.organization_id and branch.id = shift.branch_id
    where (v_employee_number is null or employee.employee_number = v_employee_number)
      and (v_rotation_plan is null or shift.rotation_plan_id = v_rotation_plan)
      and (v_status is null or c.status = v_status)
      and (v_branch is null or shift.branch_id = v_branch)
      and (v_department is null or employee.department_id = v_department)
    order by c.work_date_local,c.id
    limit 500001
  )
  insert into public.tt_report_snapshot_rows(job_id,ordinal,row_data)
  select p_job,row_number() over(order by c.work_date_local,c.id)::integer,
    jsonb_build_object(
      'employeeName',c.display_name,'employeeNumber',c.employee_number,'workDate',c.work_date_local,
      'effectiveStart',c.effective_start_utc,'effectiveEnd',c.effective_end_utc,'workedMinutes',c.worked_minutes,
      'regularMinutes',c.regular_minutes,'overtimeMinutes',c.overtime_minutes,'cardStatus',c.status,
      'scheduledBranch',c.scheduled_branch,'department',c.department_name,
      'entryCapturedAt',case when original.entries = 1 then original.entry_at end,
      'entryReceivedAt',case when original.entries = 1 then original.entry_received end,
      'entryTimezone',case when original.entries = 1 then original.entry_zone end,
      'exitCapturedAt',case when original.exits = 1 then original.exit_at end,
      'exitReceivedAt',case when original.exits = 1 then original.exit_received end,
      'exitTimezone',case when original.exits = 1 then original.exit_zone end,
      'entryPresence',case when original.entries > 1 then 'AMBIGUOUS'
        when evidence.result = 'VERIFIED' and not original.entry_offline then 'VERIFIED'
        when evidence.result = 'PROVISIONAL' then 'PROVISIONAL' else 'MISSING' end,
      'presenceReview',case when evidence.result = 'PROVISIONAL' then evidence.review_status end,
      'verifiedBranch',case when evidence.result = 'VERIFIED' and not original.entry_offline then verified.name end
    )
  from selected c
  left join lateral (
    select
      count(*) filter (where punch_type = 'CLOCK_IN') as entries,
      count(*) filter (where punch_type = 'CLOCK_OUT') as exits,
      min(client_punch_id) filter (where punch_type = 'CLOCK_IN') as entry_id,
      min(recorded_at_utc) filter (where punch_type = 'CLOCK_IN') as entry_at,
      min(received_at_utc) filter (where punch_type = 'CLOCK_IN') as entry_received,
      min(iana_timezone) filter (where punch_type = 'CLOCK_IN') as entry_zone,
      bool_or(is_offline_sync) filter (where punch_type = 'CLOCK_IN') as entry_offline,
      min(recorded_at_utc) filter (where punch_type = 'CLOCK_OUT') as exit_at,
      min(received_at_utc) filter (where punch_type = 'CLOCK_OUT') as exit_received,
      min(iana_timezone) filter (where punch_type = 'CLOCK_OUT') as exit_zone
    from public.tt_time_punches_raw punch
    where punch.organization_id = c.organization_id and punch.employee_id = c.employee_id
      and punch.work_session_id = c.work_session_id and punch.verdict = 'ACCEPTED'
      and punch.source in ('DEVICE','KIOSK') and punch.punch_type in ('CLOCK_IN','CLOCK_OUT')
  ) original on true
  left join public.tt_presence_shield_evidence evidence
    on original.entries = 1 and evidence.organization_id = c.organization_id and evidence.employee_id = c.employee_id
   and evidence.client_punch_id = original.entry_id and evidence.recorded_at_utc = original.entry_at
  left join public.tt_branches verified
    on verified.organization_id = evidence.organization_id and verified.id = evidence.branch_id;
  get diagnostics v_count = row_count;

  if v_job.lease_until <= clock_timestamp() then raise exception 'ATTENDANCE_REPORT_LEASE_LOST'; end if;
  update public.tt_report_snapshots set row_count = v_count where job_id = p_job;
  return v_count;
end $$;

revoke all on function public.tt_capture_report_snapshot(uuid,uuid) from public, anon, authenticated;
grant execute on function public.tt_capture_report_snapshot(uuid,uuid) to service_role;

-- Reuse the common retry and audit logic after fencing completion by kind and lease expiry.
create function public.tt_finish_report_job(
  p_job uuid, p_lease uuid, p_ok boolean, p_error text, p_retryable boolean,
  p_result jsonb, p_duration_ms integer
)
returns text language plpgsql security invoker set search_path = '' as $$
declare v_until timestamptz;
begin
  select lease_until into v_until from public.ops_jobs
  where id = p_job and lease = p_lease and kind = 'attendance.report' and state = 'running'
  for update;
  if not found or v_until is null or v_until <= clock_timestamp() then return 'lease_lost'; end if;
  return public.ops_finish(p_job,p_lease,p_ok,p_error,p_retryable,p_result,p_duration_ms);
end $$;
revoke all on function public.tt_finish_report_job(uuid,uuid,boolean,text,boolean,jsonb,integer) from public,anon,authenticated;
grant execute on function public.tt_finish_report_job(uuid,uuid,boolean,text,boolean,jsonb,integer) to service_role;

-- A worker interrupted on its final attempt leaves a lease that the common claim cannot reclaim.
create function public.tt_expire_report_jobs()
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  v_job record;
  v_count integer := 0;
  v_now timestamptz := clock_timestamp();
begin
  for v_job in
    select id,lease from public.ops_jobs
    where kind = 'attendance.report' and state = 'running'
      and lease_until <= v_now and attempts >= max_attempts
    order by lease_until,id
    limit 50 for update skip locked
  loop
    if public.ops_finish(v_job.id,v_job.lease,false,'ATTENDANCE_REPORT_FINAL_LEASE_EXPIRED',false,null,null) = 'dead' then
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end $$;
revoke all on function public.tt_expire_report_jobs() from public,anon,authenticated;
grant execute on function public.tt_expire_report_jobs() to service_role;
