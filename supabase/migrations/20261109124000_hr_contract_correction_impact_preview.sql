-- Read-only, company-scoped impact inventory for proposed employee hire-date changes.
-- Does not mutate contracts, accruals, punches, timesheets, or signed evidence.
create or replace function public.hr_preview_contract_correction_impact(
 p_org uuid,p_contract uuid,p_actor uuid,p_new_start date
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_contract record;
 v_employee uuid;
 preview jsonb;
 leave_buckets bigint:=0;
 ledger_entries bigint:=0;
 leave_requests bigint:=0;
 sessions bigint:=0;
 timecards bigint:=0;
 punches bigint:=0;
 shifts bigint:=0;
 signed_periods bigint:=0;
 approved_periods bigint:=0;
 closed_periods bigint:=0;
 documents bigint:=0;
 leave_assignments bigint:=0;
 tracking_assignments bigint:=0;
 boundary_sessions bigint:=0;
 boundary_leave_requests bigint:=0;
 affected_start date;
 affected_end date;
begin
 if p_org is null or p_contract is null or p_actor is null or p_new_start is null then
   raise exception 'HR_IMPACT_ARGUMENT_INVALID' using errcode='23514';
 end if;

 -- Reuse the existing owner/admin authorization, uniqueness and chronology
 -- checks; p_dry_run=true guarantees the date remains unchanged.
 preview:=public.hr_correct_first_contract_start(
   p_org,p_contract,p_actor,p_new_start,'Vista previa del impacto contractual',true);
 select c.user_id,c.started_on into v_contract
 from public.hr_employee_contracts c
 where c.organization_id=p_org and c.id=p_contract;
 if not found then raise exception 'HR_CONTRACT_NOT_FOUND' using errcode='22023';end if;
 select e.id into v_employee from public.tt_employees e
 where e.organization_id=p_org and e.user_id=v_contract.user_id;

 select count(*) into documents
 from public.hr_employee_contract_documents d
 where d.organization_id=p_org and d.contract_id=p_contract;

 affected_start:=least(v_contract.started_on,p_new_start);
 affected_end:=greatest(v_contract.started_on,p_new_start)-1;

 if v_employee is not null then
   select
      (select count(*) from public.employee_accrual_buckets b
       where b.tenant_id=p_org and b.employee_id=v_employee),
      (select count(*) from public.leave_ledger_entries l
       where l.tenant_id=p_org and l.employee_id=v_employee),
      (select count(*) from public.leave_requests r
       where r.tenant_id=p_org and r.employee_id=v_employee),
      (select count(*) from public.tt_work_sessions w
       where w.organization_id=p_org and w.employee_id=v_employee),
      (select count(*) from public.tt_calculated_timecards t
       where t.organization_id=p_org and t.employee_id=v_employee),
      (select count(*) from public.tt_time_punches_raw p
       where p.organization_id=p_org and p.employee_id=v_employee),
      (select count(*) from public.tt_shifts_scheduled sh
       where sh.organization_id=p_org and sh.employee_id=v_employee),
      (select count(*) from public.tt_employee_period_signoffs s
       where s.organization_id=p_org and s.employee_id=v_employee
        and s.status='EMPLOYEE_SIGNED'),
      (select count(*) from public.tt_employee_period_signoffs s
       where s.organization_id=p_org and s.employee_id=v_employee
        and s.status='SUPERVISOR_APPROVED'),
      (select count(distinct t.period_id)
       from public.tt_calculated_timecards t
       join public.tt_payroll_periods pp
        on pp.id=t.period_id and pp.organization_id=t.organization_id
       where t.organization_id=p_org and t.employee_id=v_employee
        and pp.status in ('LOCKED','EXPORTED')),
      (select count(*) from public.employee_time_off_policy_assignments a
       where a.tenant_id=p_org and a.employee_id=v_employee),
      (select count(*) from public.tt_policy_assignments a
       where a.organization_id=p_org and a.employee_id=v_employee
        and a.level='EMPLOYEE'),
      (select count(*) from public.tt_work_sessions w
       where w.organization_id=p_org and w.employee_id=v_employee
        and w.work_date_local between affected_start and affected_end),
      (select count(*) from public.leave_requests r
       where r.tenant_id=p_org and r.employee_id=v_employee
        and r.start_date<=affected_end and r.end_date>=affected_start)
   into leave_buckets,ledger_entries,leave_requests,sessions,timecards,punches,
        shifts,signed_periods,approved_periods,closed_periods,
        leave_assignments,tracking_assignments,boundary_sessions,boundary_leave_requests;
 end if;

 return jsonb_build_object(
   'status',preview->>'status',
   'oldStart',v_contract.started_on,'newStart',p_new_start,
   'requiresReview',preview->>'status'='REVIEW_REQUIRED',
   'blockers',coalesce(preview->'blockers','{}'::jsonb),
   'affectedDateRange',case when p_new_start<>v_contract.started_on
      then jsonb_build_object('from',affected_start,'to',affected_end) else null end,
   'counts',jsonb_build_object(
      'leaveBuckets',leave_buckets,'leaveLedgerEntries',ledger_entries,
      'leaveRequests',leave_requests,'workSessions',sessions,
      'timecards',timecards,'rawPunches',punches,'scheduledShifts',shifts,
      'employeeSignedPeriods',signed_periods,'supervisorApprovedPeriods',approved_periods,
      'closedPeriods',closed_periods,'contractDocuments',documents,
      'leavePolicyAssignments',leave_assignments,'trackingPolicyAssignments',tracking_assignments,
      'sessionsAtDateBoundary',boundary_sessions,
      'leaveRequestsAtDateBoundary',boundary_leave_requests)
 );
end $$;
revoke all on function public.hr_preview_contract_correction_impact(uuid,uuid,uuid,date)
 from public,anon,authenticated;
grant execute on function public.hr_preview_contract_correction_impact(uuid,uuid,uuid,date)
 to service_role;
