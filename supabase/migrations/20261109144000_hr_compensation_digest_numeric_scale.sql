-- Normalize numeric scale before hashing the proposed delta.
-- PostgreSQL stores numeric(12,4) with fixed scale; hashes must match the persisted row.
create or replace function public.hr_propose_contract_compensation(
 p_org uuid,p_case uuid,p_evidence uuid,p_actor uuid,
 p_kind text,p_leave_bucket uuid,p_attendance_date date,
 p_delta_units numeric,p_delta_minutes integer,p_reason text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_evidence public.hr_contract_reconciliation_evidence%rowtype;
 v_review public.hr_contract_reconciliation_action_reviews%rowtype;
 v_role text;v_active boolean;
 v_contract_start date;
 v_employee uuid;
 v_leave_policy uuid;
 v_range_start date;v_range_end date;
 v_action_code text;
 v_latest_evidence uuid;
 v_digest text;
 v_new boolean:=false;
 v_id uuid;
begin
 if p_org is null or p_case is null or p_evidence is null or p_actor is null
   or p_kind not in ('LEAVE_BALANCE','ATTENDANCE_MINUTES')
   or length(btrim(coalesce(p_reason,''))) not between 10 and 500 then
   raise exception 'HR_COMPENSATION_PROPOSAL_INVALID' using errcode='23514';
 end if;
 if p_kind='LEAVE_BALANCE' and (p_leave_bucket is null or p_attendance_date is not null
      or p_delta_units is null or p_delta_units=0 or abs(p_delta_units)>366
      or p_delta_units<>round(p_delta_units,4) or p_delta_minutes is not null) then
   raise exception 'HR_COMPENSATION_UNITS_INVALID' using errcode='23514';
 end if;
 if p_kind='ATTENDANCE_MINUTES' and (p_leave_bucket is not null or
      p_attendance_date is null or p_delta_units is not null or
      p_delta_minutes is null or p_delta_minutes=0 or abs(p_delta_minutes)>1440) then
   raise exception 'HR_COMPENSATION_MINUTES_INVALID' using errcode='23514';
 end if;

 select m.role,m.active into v_role,v_active from public.organization_memberships m
 where m.organization_id=p_org and m.user_id=p_actor;
 if not coalesce(v_active,false) or v_role not in ('owner','admin') then
  raise exception 'HR_CONTRACT_ADMIN_REQUIRED' using errcode='42501';
 end if;
 select * into v_case from public.hr_contract_reconciliation_cases c
 where c.organization_id=p_org and c.id=p_case for update;
 if not found then raise exception 'HR_RECON_NOT_FOUND' using errcode='22023';end if;
 if v_case.status<>'OPEN' then return jsonb_build_object('status','CASE_CLOSED');end if;
 select c.started_on into v_contract_start from public.hr_employee_contracts c
 where c.organization_id=p_org and c.id=v_case.contract_id
 and c.user_id=v_case.employee_user_id for update;
 if not found or v_contract_start is distinct from v_case.old_start then
  return jsonb_build_object('status','CONTRACT_DATE_CHANGED');
 end if;
 select e.id into v_latest_evidence from public.hr_contract_reconciliation_evidence e
 where e.organization_id=p_org and e.case_id=p_case
 order by e.captured_at desc,e.id desc limit 1;
 if v_latest_evidence is null or v_latest_evidence<>p_evidence then
  return jsonb_build_object('status','EVIDENCE_STALE');
 end if;
 select * into v_evidence from public.hr_contract_reconciliation_evidence e
 where e.organization_id=p_org and e.case_id=p_case and e.id=p_evidence;
 if not found or v_evidence.contract_id<>v_case.contract_id then
   raise exception 'HR_COMPENSATION_EVIDENCE_SCOPE_INVALID' using errcode='42501';
 end if;
 v_action_code:=case when p_kind='LEAVE_BALANCE' then
  'REVIEW_LEAVE_LEDGER_COMPENSATION' else 'REVIEW_ATTENDANCE_ADJUSTMENTS' end;
 select * into v_review from public.hr_contract_reconciliation_action_reviews r
 where r.organization_id=p_org and r.case_id=p_case and r.evidence_id=p_evidence
 and r.action_code=v_action_code
 order by r.reviewed_at desc,r.id desc limit 1;
 if not found or v_review.decision<>'ADJUSTMENT_REQUIRED' then
  return jsonb_build_object('status','REVIEW_REQUIRED','actionCode',v_action_code);
 end if;
 select e.id into v_employee from public.tt_employees e
 where e.organization_id=p_org and e.user_id=v_case.employee_user_id;
 if v_employee is null then
   raise exception 'HR_COMPENSATION_EMPLOYEE_MISSING' using errcode='23514';end if;
 v_range_start:=least(v_case.old_start,v_case.proposed_start);
 v_range_end:=greatest(v_case.old_start,v_case.proposed_start)-1;

 if p_kind='LEAVE_BALANCE' then
  select b.policy_id into v_leave_policy
   from public.employee_accrual_buckets b
  where b.tenant_id=p_org and b.employee_id=v_employee
     and b.id=p_leave_bucket;
  if not found then raise exception 'HR_COMPENSATION_BUCKET_NOT_OWNED' using errcode='23514';end if;
  if not exists(select 1 from public.leave_ledger_entries l
      where l.tenant_id=p_org and l.employee_id=v_employee
       and l.bucket_id=p_leave_bucket
       and l.effective_date between v_range_start and v_range_end)
    and not exists(select 1 from public.employee_accrual_buckets b
      where b.tenant_id=p_org and b.employee_id=v_employee and b.id=p_leave_bucket
       and (b.effective_from between v_range_start and v_range_end
         or b.expires_at between v_range_start and v_range_end)) then
   raise exception 'HR_COMPENSATION_BUCKET_OUTSIDE_BOUNDARY' using errcode='23514';
  end if;
 else
  if p_attendance_date not between v_range_start and v_range_end then
   raise exception 'HR_COMPENSATION_DAY_OUTSIDE_BOUNDARY' using errcode='23514';
  end if;
  if not exists(select 1 from public.tt_work_sessions s
    where s.organization_id=p_org and s.employee_id=v_employee
      and s.work_date_local=p_attendance_date)
    and not exists(select 1 from public.tt_calculated_timecards t
    where t.organization_id=p_org and t.employee_id=v_employee
      and t.work_date_local=p_attendance_date) then
   raise exception 'HR_COMPENSATION_DAY_HAS_NO_EVIDENCE' using errcode='23514';
  end if;
 end if;
 v_digest:=encode(sha256(convert_to(jsonb_build_object(
  'caseId',p_case,'evidenceId',p_evidence,'kind',p_kind,'employeeId',v_employee,
  'bucketId',p_leave_bucket,'policyId',v_leave_policy,
  'day',p_attendance_date,'units',p_delta_units::numeric(12,4),'minutes',p_delta_minutes,
  'reason',btrim(p_reason),'actor',p_actor)::text,'UTF8')),'hex');

 insert into public.hr_contract_compensation_proposals(
   organization_id,case_id,evidence_id,review_id,employee_id,kind,
   leave_policy_id,leave_bucket_id,attendance_date,delta_units,delta_minutes,
   reason,proposal_sha256,proposed_by)
 values(p_org,p_case,p_evidence,v_review.id,v_employee,p_kind,
   v_leave_policy,p_leave_bucket,p_attendance_date,p_delta_units,p_delta_minutes,
   btrim(p_reason),v_digest,p_actor)
 on conflict(organization_id,case_id,evidence_id,proposal_sha256)
 do nothing returning id into v_id;
 if v_id is not null then v_new:=true;end if;
 if v_id is null then
  select x.id into v_id from public.hr_contract_compensation_proposals x
   where x.organization_id=p_org and x.case_id=p_case and x.evidence_id=p_evidence
     and x.proposal_sha256=v_digest;
 end if;
 if v_id is null then raise exception 'HR_COMPENSATION_PROPOSAL_NOT_SAVED' using errcode='23514';end if;
 if v_new then
  insert into public.hr_employee_contract_activity
   (organization_id,contract_id,actor_id,action,detail)
  values(p_org,v_case.contract_id,p_actor,'RECONCILIATION_PROPOSAL_CREATED',
    jsonb_build_object('caseId',p_case,'evidenceId',p_evidence,'proposalId',v_id,
     'kind',p_kind,'sha256',v_digest,'postingAllowed',false));
 end if;
 return jsonb_build_object('status',case when v_new then 'PROPOSED' else 'EXISTING' end,
   'proposalId',v_id,'kind',p_kind,'sha256',v_digest,
   'postingAllowed',false,'requiresSeparateApproval',true);
end $$;

