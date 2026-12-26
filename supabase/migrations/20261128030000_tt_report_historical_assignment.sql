-- Enterprise 860 · bloque 10: filtros históricos. Con las transferencias (bloque 7) el departamento
-- y la sucursal de una persona cambian; el reporte ahora puede filtrar y mostrar el departamento
-- que tenía en la fecha de cada tarjeta, a partir de tt_employee_assignment_log.

-- Momento de una tarjeta: su entrada efectiva o, si no hay, el mediodía UTC de su fecha local.
create function public.tt_report_card_moment(p_start timestamptz, p_date date)
returns timestamptz language sql immutable set search_path='' as $$
 select coalesce(p_start,(p_date + time '12:00') at time zone 'UTC');
$$;

-- Sucursal y departamento de una persona en un momento dado. Sin cambios registrados, el actual.
create function public.tt_assignment_at(p_org uuid,p_employee uuid,p_at timestamptz)
returns table(branch_id uuid,department_id uuid) language sql stable set search_path='' as $$
 select
  case when last.id is not null then last.to_branch_id when first.id is not null then first.from_branch_id else e.branch_id end,
  case when last.id is not null then last.to_department_id when first.id is not null then first.from_department_id else e.department_id end
 from public.tt_employees e
 left join lateral (select l.id,l.to_branch_id,l.to_department_id from public.tt_employee_assignment_log l
   where l.organization_id=e.organization_id and l.employee_id=e.id and l.changed_at<=p_at order by l.changed_at desc,l.id desc limit 1) last on true
 left join lateral (select l.id,l.from_branch_id,l.from_department_id from public.tt_employee_assignment_log l
   where l.organization_id=e.organization_id and l.employee_id=e.id and l.changed_at>p_at order by l.changed_at,l.id limit 1) first on true
 where e.organization_id=p_org and e.id=p_employee;
$$;

-- Mismo alcance que tt_report_assignment_scope, filtrado por el departamento en la fecha.
create function public.tt_report_department_scope(p_organization uuid,p_from date,p_to date,p_department uuid,
 p_supervisor uuid,p_team uuid,p_verified_branch uuid,p_pending_incidents boolean default false)
returns setof public.tt_calculated_timecards language sql stable set search_path='' as $$
 select c.* from public.tt_report_assignment_scope(p_organization,p_from,p_to,p_supervisor,p_team,p_verified_branch,p_pending_incidents) c
 where (select a.department_id from public.tt_assignment_at(c.organization_id,c.employee_id,public.tt_report_card_moment(c.effective_start_utc,c.work_date_local)) a)=p_department;
$$;

-- Departamento en la fecha de cada tarjeta, para la columna del reporte (máximo 1000 tarjetas).
create function public.tt_report_departments_at(p_org uuid,p_cards uuid[])
returns table(card_id uuid,department_name text) language sql stable set search_path='' as $$
 select c.id,d.name from public.tt_calculated_timecards c
 left join lateral public.tt_assignment_at(c.organization_id,c.employee_id,public.tt_report_card_moment(c.effective_start_utc,c.work_date_local)) a on true
 left join public.tt_departments d on d.organization_id=c.organization_id and d.id=a.department_id
 where c.organization_id=p_org and c.id=any(p_cards[1:1000]);
$$;

revoke all on function public.tt_report_card_moment(timestamptz,date) from public,anon,authenticated;
revoke all on function public.tt_assignment_at(uuid,uuid,timestamptz) from public,anon,authenticated;
revoke all on function public.tt_report_department_scope(uuid,date,date,uuid,uuid,uuid,uuid,boolean) from public,anon,authenticated;
revoke all on function public.tt_report_departments_at(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.tt_report_card_moment(timestamptz,date) to service_role;
grant execute on function public.tt_assignment_at(uuid,uuid,timestamptz) to service_role;
grant execute on function public.tt_report_department_scope(uuid,date,date,uuid,uuid,uuid,uuid,boolean) to service_role;
grant execute on function public.tt_report_departments_at(uuid,uuid[]) to service_role;

create or replace function public.tt_capture_report_snapshot(p_job uuid, p_lease uuid)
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
  v_historical boolean;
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
  v_historical := coalesce(v_job.payload->>'departmentScope','') = 'historical';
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
      employee.display_name,employee.employee_number,department.name as department_name,branch.name as scheduled_branch,
      at_date.name as department_at_date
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
    left join lateral public.tt_assignment_at(c.organization_id,c.employee_id,public.tt_report_card_moment(c.effective_start_utc,c.work_date_local)) history on true
    left join public.tt_departments at_date
      on at_date.organization_id = c.organization_id and at_date.id = history.department_id
    where (v_employee_number is null or employee.employee_number = v_employee_number)
      and (v_rotation_plan is null or shift.rotation_plan_id = v_rotation_plan)
      and (v_status is null or c.status = v_status)
      and (v_branch is null or shift.branch_id = v_branch)
      and (v_department is null or (not v_historical and employee.department_id = v_department)
        or (v_historical and history.department_id = v_department))
    order by c.work_date_local,c.id
    limit 500001
  )
  insert into public.tt_report_snapshot_rows(job_id,ordinal,row_data)
  select p_job,row_number() over(order by c.work_date_local,c.id)::integer,
    jsonb_build_object(
      'employeeName',c.display_name,'employeeNumber',c.employee_number,'workDate',c.work_date_local,
      'effectiveStart',c.effective_start_utc,'effectiveEnd',c.effective_end_utc,'workedMinutes',c.worked_minutes,
      'regularMinutes',c.regular_minutes,'overtimeMinutes',c.overtime_minutes,'cardStatus',c.status,
      'scheduledBranch',c.scheduled_branch,'department',c.department_name,'departmentAtDate',c.department_at_date,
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

