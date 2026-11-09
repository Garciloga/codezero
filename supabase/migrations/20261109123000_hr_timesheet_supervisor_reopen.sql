-- Reopen a supervisor-approved attendance period only on an OPEN/IN_REVIEW period.
-- No original time punch or timecard is deleted; signature changes are audited.
alter table public.tt_employee_period_signoffs
  drop constraint if exists tt_employee_period_signoffs_status_check;
alter table public.tt_employee_period_signoffs
  add constraint tt_employee_period_signoffs_status_check check(
    status in ('PENDING','EMPLOYEE_SIGNED','SUPERVISOR_APPROVED','DISPUTED','REJECTED')
  );

create or replace function public.tt_reopen_approved_period_for_correction(
  p_org uuid,p_period uuid,p_employee uuid,p_actor uuid,p_reason text
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  role_name text;role_active boolean;
  actor_employee uuid;
  period_status public.tt_period_status;
  old_row public.tt_employee_period_signoffs%rowtype;
begin
  if p_org is null or p_period is null or p_employee is null or p_actor is null
    or length(btrim(coalesce(p_reason,''))) not between 10 and 500 then
    raise exception 'TIMESHEET_REOPEN_REASON_INVALID' using errcode='23514';
  end if;
  select m.role,m.active into role_name,role_active
  from public.organization_memberships m
  where m.organization_id=p_org and m.user_id=p_actor;
  if not coalesce(role_active,false) or role_name not in ('owner','admin','manager','supervisor') then
    raise exception 'TIMESHEET_REOPEN_FORBIDDEN' using errcode='42501';
  end if;
  select e.id into actor_employee from public.tt_employees e
  where e.organization_id=p_org and e.user_id=p_actor;
  if actor_employee=p_employee then
    raise exception 'TIMESHEET_SELF_REOPEN_FORBIDDEN' using errcode='42501';
  end if;
  perform 1 from public.tt_employees e
    where e.organization_id=p_org and e.id=p_employee;
  if not found then raise exception 'TIMESHEET_EMPLOYEE_NOT_FOUND' using errcode='22023';end if;
  select p.status into period_status from public.tt_payroll_periods p
    where p.organization_id=p_org and p.id=p_period for update;
  if not found then raise exception 'TIMESHEET_PERIOD_NOT_FOUND' using errcode='22023';end if;
  if period_status in ('LOCKED','EXPORTED') then
    raise exception 'PERIOD_LOCKED' using errcode='23514';end if;
  select * into old_row from public.tt_employee_period_signoffs s
    where s.organization_id=p_org and s.period_id=p_period and s.employee_id=p_employee
    for update;
  if not found or old_row.status<>'SUPERVISOR_APPROVED' then
    raise exception 'TIMESHEET_NOT_APPROVED' using errcode='23514';end if;

  update public.tt_employee_period_signoffs
     set status='REJECTED',supervisor_id=null,supervisor_approved_at=null,
         employee_signed_at=null,employee_signature_sha256=null
     where organization_id=p_org and period_id=p_period and employee_id=p_employee;
  insert into public.tt_punch_audit_logs
     (organization_id,entity,entity_id,action,actor_id,previous_value_json,new_value_json,comment)
  values(p_org,'SIGNOFF',p_period,'SUPERVISOR_REOPEN',p_actor,
    jsonb_build_object('employeeId',p_employee,'status',old_row.status,
      'employeeSignature',old_row.employee_signature_sha256),
    jsonb_build_object('employeeId',p_employee,'status','REJECTED'),
    btrim(p_reason));
  return jsonb_build_object('status','REJECTED','periodId',p_period,'employeeId',p_employee);
end $$;

revoke all on function public.tt_reopen_approved_period_for_correction(uuid,uuid,uuid,uuid,text)
  from public,anon,authenticated;
grant execute on function public.tt_reopen_approved_period_for_correction(uuid,uuid,uuid,uuid,text)
  to service_role;
