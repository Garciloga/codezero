-- Read-only payroll adapter contract: no money, no payable hours, no export/posting.
-- Rechecks snapshot freshness and payroll period locks on EACH read.
create function public.leave_list_payroll_handoff_candidates(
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
       order by current_run.created_at desc,current_run.id desc limit 1)
       is distinct from d.reconciliation_id then 'SUPERSEDED'
      when codezero_private.leave_current_reconciliation_source(d.tenant_id,d.shift_id)
       is distinct from run.evidence->'source' then 'STALE_SOURCE'
      when exists(select 1 from public.tt_work_sessions session
       join public.tt_payroll_periods period
        on period.id=session.period_id and period.organization_id=session.organization_id
       where session.organization_id=d.tenant_id and session.employee_id=d.employee_id
        and session.scheduled_shift_id=d.shift_id
        and period.status in ('LOCKED','EXPORTED'))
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
revoke all on function public.leave_list_payroll_handoff_candidates(uuid,uuid,integer)
 from public,anon,authenticated;
grant execute on function public.leave_list_payroll_handoff_candidates(uuid,uuid,integer)
 to service_role;
