-- Defense in depth: approved Time Tracking cards and closed payroll dates
-- block handoff preparation even if no period_id was attached to a session.
create function codezero_private.leave_shift_payroll_closed(
 p_tenant uuid,p_shift uuid,p_employee uuid
) returns boolean language sql stable set search_path='' as $$
 select
 exists(
   select 1 from public.tt_calculated_timecards card
   join public.tt_work_sessions sess
    on sess.id=card.work_session_id and sess.organization_id=card.organization_id
   where card.organization_id=p_tenant and card.employee_id=p_employee
    and sess.scheduled_shift_id=p_shift and card.status='APPROVED'
 )
 or exists(
   select 1 from public.tt_work_sessions sess
   join public.tt_payroll_periods payroll
    on payroll.id=sess.period_id and payroll.organization_id=sess.organization_id
   where sess.organization_id=p_tenant and sess.employee_id=p_employee
    and sess.scheduled_shift_id=p_shift and payroll.status in ('LOCKED','EXPORTED')
 )
 or exists(
   select 1 from public.tt_payroll_periods payroll
   join public.tt_shifts_scheduled shift
    on shift.organization_id=payroll.organization_id and shift.id=p_shift
   join public.tt_employees emp
    on emp.organization_id=shift.organization_id and emp.id=shift.employee_id
   where payroll.organization_id=p_tenant and shift.employee_id=p_employee
    and payroll.status in ('LOCKED','EXPORTED')
    and (payroll.branch_id is null or payroll.branch_id=emp.branch_id)
    and (shift.start_utc at time zone coalesce(emp.timezone,'UTC'))::date
      between payroll.starts_on and payroll.ends_on
 )
$$;
revoke all on function codezero_private.leave_shift_payroll_closed(uuid,uuid,uuid)
 from public,anon,authenticated,service_role;

create or replace function public.leave_review_reconciliation(
 p_tenant uuid,p_reconciliation uuid,p_actor uuid,p_decision text,p_reason text,p_idempotency uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 run_row public.leave_shift_reconciliation_runs%rowtype;
 shift_row public.tt_shifts_scheduled%rowtype;
 actor_role text; actor_active boolean; subject_user uuid;
 existing public.leave_reconciliation_hr_decisions%rowtype;
 latest_id uuid; decision_id uuid; handoff_id uuid;
 latest_source jsonb;
begin
 if p_tenant is null or p_reconciliation is null or p_actor is null or p_idempotency is null
  or p_decision not in ('VALIDATE_EVIDENCE','RETURN_FOR_CORRECTION')
  or char_length(btrim(coalesce(p_reason,''))) not between 6 and 2000
 then raise exception 'LEAVE_REVIEW_INVALID_ARGUMENTS' using errcode='23514';end if;
 select m.role,m.active into actor_role,actor_active
 from public.organization_memberships m
 where m.organization_id=p_tenant and m.user_id=p_actor;
 if not coalesce(actor_active,false) or actor_role not in ('admin','owner')
 then raise exception 'LEAVE_REVIEW_HR_ADMIN_REQUIRED' using errcode='42501';end if;
 select * into run_row from public.leave_shift_reconciliation_runs
 where tenant_id=p_tenant and id=p_reconciliation;
 if not found then raise exception 'LEAVE_REVIEW_RECEIPT_NOT_FOUND' using errcode='23514';end if;
 select * into shift_row from public.tt_shifts_scheduled
 where organization_id=p_tenant and id=run_row.shift_id for update;
 if not found then raise exception 'LEAVE_REVIEW_SHIFT_NOT_FOUND' using errcode='23514';end if;
 select user_id into subject_user from public.tt_employees
 where organization_id=p_tenant and id=run_row.employee_id;
 if subject_user=p_actor then raise exception 'LEAVE_REVIEW_SELF_APPROVAL_FORBIDDEN' using errcode='42501';end if;
 select * into existing from public.leave_reconciliation_hr_decisions
 where tenant_id=p_tenant and idempotency_key=p_idempotency;
 if found then
  if existing.reconciliation_id is distinct from p_reconciliation or existing.actor_id is distinct from p_actor
   or existing.decision is distinct from p_decision or existing.reason is distinct from p_reason
  then raise exception 'LEAVE_REVIEW_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('decisionId',existing.id,'decision',existing.decision,'replayed',true);
 end if;
 if exists(select 1 from public.leave_reconciliation_hr_decisions
  where tenant_id=p_tenant and reconciliation_id=p_reconciliation)
 then raise exception 'LEAVE_REVIEW_ALREADY_DECIDED' using errcode='23514';end if;
 select id into latest_id from public.leave_shift_reconciliation_runs
 where tenant_id=p_tenant and shift_id=run_row.shift_id
 order by capture_sequence desc limit 1;
 if latest_id is distinct from p_reconciliation
 then raise exception 'LEAVE_REVIEW_STALE_RECEIPT' using errcode='23514';end if;
 latest_source:=codezero_private.leave_current_reconciliation_source(p_tenant,run_row.shift_id);
 if latest_source is distinct from run_row.evidence->'source'
 then raise exception 'LEAVE_REVIEW_SOURCE_CHANGED' using errcode='23514';end if;
 if p_decision='VALIDATE_EVIDENCE' and
    (run_row.state<>'COVERED' or run_row.has_overlap or
     run_row.has_leave_work_collision or run_row.unresolved_breaks or run_row.uncovered_minutes<>0
     or run_row.approved_leave_minutes<=0)
 then raise exception 'LEAVE_REVIEW_REQUIRES_CORRECTION' using errcode='23514';end if;
 if p_decision='VALIDATE_EVIDENCE'
  and codezero_private.leave_shift_payroll_closed(p_tenant,run_row.shift_id,run_row.employee_id)
 then raise exception 'LEAVE_REVIEW_PAYROLL_PERIOD_LOCKED' using errcode='23514';end if;
 insert into public.leave_reconciliation_hr_decisions(
 tenant_id,reconciliation_id,actor_id,decision,reason,idempotency_key)
 values(p_tenant,p_reconciliation,p_actor,p_decision,p_reason,p_idempotency)
 returning id into decision_id;
 if p_decision='VALIDATE_EVIDENCE' then
  insert into public.leave_payroll_handoff_drafts(
    tenant_id,hr_decision_id,reconciliation_id,employee_id,shift_id,evidence_hash,
    scheduled_minutes,approved_leave_minutes,presence_minutes)
  values(p_tenant,decision_id,p_reconciliation,run_row.employee_id,run_row.shift_id,
    run_row.source_hash,run_row.scheduled_minutes,run_row.approved_leave_minutes,run_row.presence_minutes)
  returning id into handoff_id;
 end if;
 return jsonb_build_object('decisionId',decision_id,'decision',p_decision,
   'handoffDraftId',handoff_id,'replayed',false);
end $$;
create or replace function public.leave_list_payroll_handoff_candidates(
 p_tenant uuid,p_actor uuid,p_limit integer default 100
) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_role text;actor_active boolean;rows jsonb;
begin
 if p_tenant is null or p_actor is null or p_limit is null or p_limit<1 or p_limit>200
 then raise exception 'LEAVE_HANDOFF_INVALID_ARGUMENTS' using errcode='23514';end if;
 select m.role,m.active into actor_role,actor_active
 from public.organization_memberships m
 where m.organization_id=p_tenant and m.user_id=p_actor;
 if not coalesce(actor_active,false) or actor_role not in ('admin','owner')
 then raise exception 'LEAVE_HANDOFF_ADMIN_REQUIRED' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',d.id,'employeeId',d.employee_id,'shiftId',d.shift_id,
  'reconciliationId',d.reconciliation_id,'evidenceHash',d.evidence_hash,
  'scheduledMinutes',d.scheduled_minutes,
  'approvedLeaveMinutes',d.approved_leave_minutes,
  'presenceMinutes',d.presence_minutes,'createdAt',d.created_at,
  'handoffStatus',
     case when
      (select current_run.id from public.leave_shift_reconciliation_runs current_run
       where current_run.tenant_id=d.tenant_id and current_run.shift_id=d.shift_id
       order by current_run.capture_sequence desc limit 1)
       is distinct from d.reconciliation_id then 'SUPERSEDED'
      when codezero_private.leave_current_reconciliation_source(d.tenant_id,d.shift_id)
       is distinct from run.evidence->'source' then 'STALE_SOURCE'
      when codezero_private.leave_shift_payroll_closed(d.tenant_id,d.shift_id,d.employee_id)
       then 'PAYROLL_PERIOD_LOCKED'
      else 'READY_FOR_MANUAL_MAPPING' end
 ) order by d.created_at desc,d.id desc),'[]'::jsonb)
 into rows
 from (select * from public.leave_payroll_handoff_drafts
       where tenant_id=p_tenant order by created_at desc,id desc limit p_limit) d
 join public.leave_shift_reconciliation_runs run
   on run.tenant_id=d.tenant_id and run.id=d.reconciliation_id;
 return rows;
end $$;
