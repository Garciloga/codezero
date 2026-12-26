-- Read-only detailed inventory of immutable events between old and proposed
-- employment-start dates. This is NOT an accrual engine or compensation writer.
-- The grouped counts are exact; displayed date rows are limited explicitly.
create or replace function public.hr_preview_contract_boundary_impact(
 p_org uuid,p_case uuid,p_actor uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_contract public.hr_employee_contracts%rowtype;
 v_role text;v_active boolean;
 v_employee uuid;
 v_base jsonb;
 v_start date;v_end date;
 v_ledger jsonb:='[]'::jsonb;
 v_ledger_count bigint:=0;
 v_ledger_group_count bigint:=0;
 v_buckets jsonb:='[]'::jsonb;
 v_bucket_count bigint:=0;
 v_requests jsonb:='[]'::jsonb;
 v_days jsonb:='[]'::jsonb;
 v_day_count bigint:=0;
 v_sessions bigint:=0;
 v_timecards bigint:=0;
 v_accepted_punches bigint:=0;
begin
 if p_org is null or p_case is null or p_actor is null then
  raise exception 'HR_BOUNDARY_ARGUMENT_INVALID' using errcode='23514';
 end if;
 select m.role,m.active into v_role,v_active
 from public.organization_memberships m
 where m.organization_id=p_org and m.user_id=p_actor;
 if not coalesce(v_active,false) or v_role not in ('owner','admin') then
  raise exception 'HR_CONTRACT_ADMIN_REQUIRED' using errcode='42501';
 end if;
 select * into v_case from public.hr_contract_reconciliation_cases c
 where c.organization_id=p_org and c.id=p_case for update;
 if not found then raise exception 'HR_RECON_NOT_FOUND' using errcode='22023';end if;
 if v_case.status<>'OPEN' then return jsonb_build_object(
    'status','ALREADY_CLOSED','caseId',p_case);end if;

 select * into v_contract from public.hr_employee_contracts c
 where c.organization_id=p_org and c.id=v_case.contract_id
   and c.user_id=v_case.employee_user_id for update;
 if not found or v_contract.started_on is distinct from v_case.old_start then
  return jsonb_build_object('status','START_DATE_CHANGED','caseId',p_case);
 end if;
 v_base:=public.hr_preview_contract_correction_impact(
   p_org,v_case.contract_id,p_actor,v_case.proposed_start);
 v_start:=least(v_case.old_start,v_case.proposed_start);
 v_end:=greatest(v_case.old_start,v_case.proposed_start)-1;
 select e.id into v_employee from public.tt_employees e
 where e.organization_id=p_org and e.user_id=v_case.employee_user_id;

 if v_employee is not null then
   select count(*) into v_ledger_count from public.leave_ledger_entries l
   where l.tenant_id=p_org and l.employee_id=v_employee
     and l.effective_date between v_start and v_end;

   select count(*) into v_ledger_group_count from (
     select l.policy_id,l.bucket_id,l.transaction_type
     from public.leave_ledger_entries l
     where l.tenant_id=p_org and l.employee_id=v_employee
       and l.effective_date between v_start and v_end
     group by l.policy_id,l.bucket_id,l.transaction_type
   ) grouped;

   select coalesce(jsonb_agg(jsonb_build_object(
      'policyId',x.policy_id,'bucketId',x.bucket_id,
      'transactionType',x.transaction_type,'recordCount',x.record_count,
      'netUnits',x.net_units,'absoluteUnits',x.absolute_units)
      order by x.policy_id,x.bucket_id,x.transaction_type),'[]'::jsonb)
   into v_ledger from (
     select l.policy_id,l.bucket_id,l.transaction_type::text transaction_type,
       count(*) record_count,sum(l.units_delta) net_units,
       sum(abs(l.units_delta)) absolute_units
     from public.leave_ledger_entries l
     where l.tenant_id=p_org and l.employee_id=v_employee
       and l.effective_date between v_start and v_end
     group by l.policy_id,l.bucket_id,l.transaction_type
     order by l.policy_id,l.bucket_id,l.transaction_type limit 100
   ) x;

   select count(*) into v_bucket_count
   from public.employee_accrual_buckets b
   where b.tenant_id=p_org and b.employee_id=v_employee
     and (b.effective_from between v_start and v_end
          or b.expires_at between v_start and v_end);
   select coalesce(jsonb_agg(jsonb_build_object(
      'policyId',x.policy_id,'bucketId',x.id,'effectiveFrom',x.effective_from,
      'expiresAt',x.expires_at,'cycleLabel',x.cycle_label)
      order by x.effective_from,x.id),'[]'::jsonb)
   into v_buckets from (
     select b.id,b.policy_id,b.effective_from,b.expires_at,b.cycle_label
     from public.employee_accrual_buckets b
     where b.tenant_id=p_org and b.employee_id=v_employee
       and (b.effective_from between v_start and v_end
            or b.expires_at between v_start and v_end)
     order by b.effective_from,b.id limit 100
   ) x;

   select coalesce(jsonb_agg(jsonb_build_object(
      'status',x.status,'requests',x.request_count,'firstStart',x.first_start,
      'lastEnd',x.last_end)
      order by x.status),'[]'::jsonb)
   into v_requests from (
     select r.status::text status,count(*) request_count,
       min(r.start_date) first_start,max(r.end_date) last_end
     from public.leave_requests r
     where r.tenant_id=p_org and r.employee_id=v_employee
       and r.start_date<=v_end and r.end_date>=v_start
     group by r.status
   ) x;

   select count(*) into v_sessions from public.tt_work_sessions s
   where s.organization_id=p_org and s.employee_id=v_employee
     and s.work_date_local between v_start and v_end;
   select count(*) into v_timecards from public.tt_calculated_timecards t
   where t.organization_id=p_org and t.employee_id=v_employee
     and t.work_date_local between v_start and v_end;
   select count(*) into v_accepted_punches from public.tt_time_punches_raw p
   join public.tt_work_sessions s on s.organization_id=p.organization_id
     and s.id=p.work_session_id and s.employee_id=p.employee_id
   where p.organization_id=p_org and p.employee_id=v_employee
     and p.verdict='ACCEPTED'
     and s.work_date_local between v_start and v_end;

   select count(*) into v_day_count from (
     select s.work_date_local from public.tt_work_sessions s
     where s.organization_id=p_org and s.employee_id=v_employee
       and s.work_date_local between v_start and v_end
     union
     select t.work_date_local from public.tt_calculated_timecards t
     where t.organization_id=p_org and t.employee_id=v_employee
       and t.work_date_local between v_start and v_end
   ) days;

   select coalesce(jsonb_agg(jsonb_build_object(
      'date',d.work_day,'sessions',(
         select count(*) from public.tt_work_sessions s
          where s.organization_id=p_org and s.employee_id=v_employee
          and s.work_date_local=d.work_day),
      'timecards',(
         select count(*) from public.tt_calculated_timecards t
          where t.organization_id=p_org and t.employee_id=v_employee
          and t.work_date_local=d.work_day),
      'workedMinutes',(
         select coalesce(sum(t.worked_minutes),0) from public.tt_calculated_timecards t
          where t.organization_id=p_org and t.employee_id=v_employee
          and t.work_date_local=d.work_day),
      'approvedCards',(
         select count(*) from public.tt_calculated_timecards t
          where t.organization_id=p_org and t.employee_id=v_employee
          and t.work_date_local=d.work_day and t.status='APPROVED'),
      'lockedCards',(
         select count(*) from public.tt_calculated_timecards t
          join public.tt_payroll_periods pp
           on pp.organization_id=t.organization_id and pp.id=t.period_id
          where t.organization_id=p_org and t.employee_id=v_employee
          and t.work_date_local=d.work_day and pp.status in ('LOCKED','EXPORTED'))
      ) order by d.work_day),'[]'::jsonb)
   into v_days from (
     select work_day from (
       select s.work_date_local work_day from public.tt_work_sessions s
       where s.organization_id=p_org and s.employee_id=v_employee
         and s.work_date_local between v_start and v_end
       union
       select t.work_date_local from public.tt_calculated_timecards t
       where t.organization_id=p_org and t.employee_id=v_employee
         and t.work_date_local between v_start and v_end
     ) all_days order by work_day limit 90
   ) d;
 end if;

 return jsonb_build_object(
   'status','PREVIEW_ONLY','caseId',p_case,
   'oldStart',v_case.old_start,'proposedStart',v_case.proposed_start,
   'direction',case when v_case.proposed_start<v_case.old_start
        then 'EARLIER_HIRE_DATE' else 'LATER_HIRE_DATE' end,
   'affectedDateRange',jsonb_build_object('from',v_start,'to',v_end),
   'currentImpact',v_base,
   'ledger',jsonb_build_object('recordCount',v_ledger_count,
     'groupCount',v_ledger_group_count,'groups',v_ledger,
     'truncated',v_ledger_group_count>100),
   'buckets',jsonb_build_object('recordCount',v_bucket_count,
     'items',v_buckets,'truncated',v_bucket_count>100),
   'leaveRequestsByStatus',v_requests,
   'attendance',jsonb_build_object('sessionCount',v_sessions,
     'timecardCount',v_timecards,'acceptedPunchCount',v_accepted_punches,
     'dayCount',v_day_count,'days',v_days,'truncated',v_day_count>90),
   'proposedCompensationUnits',null,
   'automaticPostingAllowed',false,
   'requiresPolicyAndLegalReview',true
 );
end $$;
revoke all on function public.hr_preview_contract_boundary_impact(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.hr_preview_contract_boundary_impact(uuid,uuid,uuid)
 to service_role;
