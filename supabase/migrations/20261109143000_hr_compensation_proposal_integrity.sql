-- Direct-write protection for historical compensation proposals, even
-- when inserted through a privileged service client outside the HR RPC.
alter table public.hr_contract_reconciliation_action_reviews
 add constraint hr_compensation_review_tenant_case_unique
 unique(organization_id,case_id,evidence_id,id);

alter table public.hr_contract_compensation_proposals
 add constraint hr_compensation_review_scope_fk
 foreign key(organization_id,case_id,evidence_id,review_id)
 references public.hr_contract_reconciliation_action_reviews(organization_id,case_id,evidence_id,id);

create or replace function codezero_private.hr_validate_compensation_proposal_insert()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_evidence public.hr_contract_reconciliation_evidence%rowtype;
 v_review public.hr_contract_reconciliation_action_reviews%rowtype;
 v_employee uuid;
 v_start date;v_end date;v_actual_start date;
 v_latest_evidence uuid;
 v_latest_review uuid;
 v_role text;v_active boolean;
 v_policy uuid;
 v_code text;
 v_hash text;
begin
 select m.role,m.active into v_role,v_active from public.organization_memberships m
 where m.organization_id=new.organization_id and m.user_id=new.proposed_by;
 if not coalesce(v_active,false) or v_role not in ('owner','admin') then
   raise exception 'HR_COMPENSATION_ADMIN_REQUIRED' using errcode='42501';
 end if;
 select * into v_case from public.hr_contract_reconciliation_cases c
 where c.organization_id=new.organization_id and c.id=new.case_id for share;
 if not found or v_case.status<>'OPEN' then
  raise exception 'HR_COMPENSATION_CASE_NOT_OPEN' using errcode='23514';
 end if;
 select c.started_on into v_actual_start from public.hr_employee_contracts c
 where c.organization_id=new.organization_id and c.id=v_case.contract_id
 and c.user_id=v_case.employee_user_id for share;
 if not found or v_actual_start is distinct from v_case.old_start then
   raise exception 'HR_COMPENSATION_CONTRACT_STALE' using errcode='23514';
 end if;
 select id into v_latest_evidence from public.hr_contract_reconciliation_evidence e
 where e.organization_id=new.organization_id and e.case_id=new.case_id
 order by e.captured_at desc,e.id desc limit 1;
 if v_latest_evidence is null or v_latest_evidence<>new.evidence_id then
  raise exception 'HR_COMPENSATION_EVIDENCE_STALE' using errcode='23514';
 end if;
 select * into v_evidence from public.hr_contract_reconciliation_evidence e
 where e.organization_id=new.organization_id and e.case_id=new.case_id
 and e.id=new.evidence_id;
 if not found or v_evidence.contract_id<>v_case.contract_id then
   raise exception 'HR_COMPENSATION_EVIDENCE_SCOPE' using errcode='23514';
 end if;
 v_code:=case when new.kind='LEAVE_BALANCE' then 'REVIEW_LEAVE_LEDGER_COMPENSATION'
              else 'REVIEW_ATTENDANCE_ADJUSTMENTS' end;
 select r.id into v_latest_review from public.hr_contract_reconciliation_action_reviews r
 where r.organization_id=new.organization_id and r.case_id=new.case_id
 and r.evidence_id=new.evidence_id and r.action_code=v_code
 order by r.reviewed_at desc,r.id desc limit 1;
 select * into v_review from public.hr_contract_reconciliation_action_reviews r
 where r.organization_id=new.organization_id and r.case_id=new.case_id
 and r.evidence_id=new.evidence_id and r.id=new.review_id;
 if not found or v_latest_review is null or v_review.id<>v_latest_review
    or v_review.action_code<>v_code or v_review.decision<>'ADJUSTMENT_REQUIRED' then
   raise exception 'HR_COMPENSATION_REVIEW_REQUIRED' using errcode='23514';
 end if;
 select e.id into v_employee from public.tt_employees e
 where e.organization_id=new.organization_id and e.user_id=v_case.employee_user_id;
 if v_employee is null or v_employee<>new.employee_id then
    raise exception 'HR_COMPENSATION_WRONG_EMPLOYEE' using errcode='23514';
 end if;
 v_start:=least(v_case.old_start,v_case.proposed_start);
 v_end:=greatest(v_case.old_start,v_case.proposed_start)-1;

 if new.kind='LEAVE_BALANCE' then
   select b.policy_id into v_policy from public.employee_accrual_buckets b
   where b.tenant_id=new.organization_id and b.employee_id=v_employee
     and b.id=new.leave_bucket_id;
   if not found or v_policy is distinct from new.leave_policy_id then
     raise exception 'HR_COMPENSATION_WRONG_BUCKET' using errcode='23514';
   end if;
   if not exists(select 1 from public.leave_ledger_entries l
      where l.tenant_id=new.organization_id and l.employee_id=v_employee
       and l.bucket_id=new.leave_bucket_id
       and l.effective_date between v_start and v_end)
      and not exists(select 1 from public.employee_accrual_buckets b
      where b.tenant_id=new.organization_id and b.employee_id=v_employee
       and b.id=new.leave_bucket_id
       and (b.effective_from between v_start and v_end
        or b.expires_at between v_start and v_end)) then
      raise exception 'HR_COMPENSATION_BUCKET_OUTSIDE_PERIOD' using errcode='23514';
   end if;
 else
   if new.attendance_date not between v_start and v_end then
      raise exception 'HR_COMPENSATION_DAY_OUTSIDE_PERIOD' using errcode='23514';
   end if;
   if not exists(select 1 from public.tt_work_sessions s
        where s.organization_id=new.organization_id and s.employee_id=v_employee
          and s.work_date_local=new.attendance_date)
    and not exists(select 1 from public.tt_calculated_timecards t
        where t.organization_id=new.organization_id and t.employee_id=v_employee
          and t.work_date_local=new.attendance_date) then
     raise exception 'HR_COMPENSATION_NO_ATTENDANCE_EVIDENCE' using errcode='23514';
   end if;
 end if;
 if new.reason<>btrim(new.reason) then
   raise exception 'HR_COMPENSATION_REASON_NOT_NORMALIZED' using errcode='23514';
 end if;
 v_hash:=encode(sha256(convert_to(jsonb_build_object(
   'caseId',new.case_id,'evidenceId',new.evidence_id,'kind',new.kind,
   'employeeId',new.employee_id,'bucketId',new.leave_bucket_id,
   'policyId',new.leave_policy_id,'day',new.attendance_date,
   'units',new.delta_units,'minutes',new.delta_minutes,
   'reason',new.reason,'actor',new.proposed_by)::text,'UTF8')),'hex');
 if new.proposal_sha256<>v_hash then
   raise exception 'HR_COMPENSATION_PROPOSAL_HASH_INVALID' using errcode='23514';
 end if;
 return new;
end $$;

create trigger hr_compensation_proposal_validate_insert before insert
 on public.hr_contract_compensation_proposals for each row
 execute function codezero_private.hr_validate_compensation_proposal_insert();

revoke all on function codezero_private.hr_validate_compensation_proposal_insert()
 from public,anon,authenticated;
