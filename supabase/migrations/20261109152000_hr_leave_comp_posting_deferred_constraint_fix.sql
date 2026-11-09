-- Resolve deferrable constraint trigger with its explicit schema under empty search_path.
create or replace function public.hr_apply_contract_leave_compensation(
 p_org uuid,p_proposal uuid,p_actor uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_p public.hr_contract_compensation_proposals%rowtype;
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_auth public.hr_contract_compensation_authorizations%rowtype;
 v_previous public.hr_contract_leave_compensation_applications%rowtype;
 v_bucket public.employee_accrual_buckets%rowtype;
 v_role text;v_active boolean;
 v_user_id uuid;
 v_start date;
 v_latest_evidence uuid;
 v_last_review uuid;
 v_effective date:=current_date;
 v_journal uuid;v_id uuid;
 v_postings jsonb;
begin
 if p_org is null or p_proposal is null or p_actor is null then
   raise exception 'HR_LEAVE_APPLICATION_INVALID_ARGS' using errcode='23514';
 end if;
 select m.role,m.active into v_role,v_active from public.organization_memberships m
 where m.organization_id=p_org and m.user_id=p_actor;
 if not coalesce(v_active,false) or v_role<>'owner' then
  raise exception 'HR_LEAVE_APPLICATION_OWNER_REQUIRED' using errcode='42501';
 end if;
 select * into v_p from public.hr_contract_compensation_proposals p
 where p.organization_id=p_org and p.id=p_proposal;
 if not found or v_p.kind<>'LEAVE_BALANCE' then
  raise exception 'HR_LEAVE_APPLICATION_PROPOSAL_MISSING' using errcode='22023';
 end if;
 select * into v_case from public.hr_contract_reconciliation_cases c
 where c.organization_id=p_org and c.id=v_p.case_id for update;
 if not found or v_case.status<>'OPEN' then
  return jsonb_build_object('status','CASE_CLOSED','posted',false);
 end if;
 select * into v_previous from public.hr_contract_leave_compensation_applications a
 where a.organization_id=p_org and a.proposal_id=p_proposal;
 if found then
   return jsonb_build_object('status','ALREADY_POSTED','posted',true,
     'applicationId',v_previous.id,'journalId',v_previous.journal_id);
 end if;
 if p_actor=v_p.proposed_by or p_actor=v_case.requested_by then
  raise exception 'HR_LEAVE_APPLICATION_INDEPENDENCE_REQUIRED' using errcode='23514';
 end if;
 select * into v_auth from public.hr_contract_compensation_authorizations a
 where a.organization_id=p_org and a.proposal_id=p_proposal;
 if not found or v_auth.decision<>'APPROVE' or
  v_auth.decided_by<>p_actor or v_auth.proposal_sha256<>v_p.proposal_sha256 then
  return jsonb_build_object('status','INDEPENDENT_APPROVAL_REQUIRED','posted',false);
 end if;
 select c.started_on,c.user_id into v_start,v_user_id
 from public.hr_employee_contracts c where c.organization_id=p_org
  and c.id=v_case.contract_id and c.user_id=v_case.employee_user_id for share;
 if not found or v_start is distinct from v_case.old_start then
  return jsonb_build_object('status','CONTRACT_DATE_STALE','posted',false);
 end if;
 select e.id into v_latest_evidence from public.hr_contract_reconciliation_evidence e
 where e.organization_id=p_org and e.case_id=v_case.id
 order by e.captured_at desc,e.id desc limit 1;
 if v_latest_evidence is distinct from v_p.evidence_id then
  return jsonb_build_object('status','EVIDENCE_STALE','posted',false);
 end if;
 select r.id into v_last_review from public.hr_contract_reconciliation_action_reviews r
 where r.organization_id=p_org and r.case_id=v_case.id and r.evidence_id=v_p.evidence_id
 and r.action_code='REVIEW_LEAVE_LEDGER_COMPENSATION'
 order by r.reviewed_at desc,r.id desc limit 1;
 if v_last_review is distinct from v_p.review_id then
  return jsonb_build_object('status','REVIEW_STALE','posted',false);
 end if;
 if not exists(select 1 from public.tt_employees e where e.organization_id=p_org
    and e.id=v_p.employee_id and e.user_id=v_user_id and e.active) then
  return jsonb_build_object('status','EMPLOYEE_INACTIVE','posted',false);
 end if;
 select * into v_bucket from public.employee_accrual_buckets b
 where b.tenant_id=p_org and b.employee_id=v_p.employee_id
  and b.id=v_p.leave_bucket_id and b.policy_id=v_p.leave_policy_id for update;
 if not found or v_bucket.is_closed or v_bucket.effective_from>v_effective
  or (v_bucket.expires_at is not null and v_bucket.expires_at<v_effective) then
  return jsonb_build_object('status','BUCKET_NOT_ELIGIBLE','posted',false);
 end if;
 if exists(select 1 from public.hr_contract_leave_compensation_applications a
  where a.organization_id=p_org and a.case_id=v_case.id and a.bucket_id=v_bucket.id) then
  return jsonb_build_object('status','BUCKET_ALREADY_RECONCILED','posted',false);
 end if;
 v_postings:=jsonb_build_array(
   jsonb_build_object('bucket_id',v_bucket.id,'account','AVAILABLE',
    'delta',v_p.delta_units,'effective',v_effective,
    'type','MANUAL_ADJUSTMENT',
    'description','HR_CONTRACT_COMPENSATION case='||v_case.id||' proposal='||v_p.id),
   jsonb_build_object('account','GRANT_SOURCE','delta',-v_p.delta_units,
    'effective',v_effective,'type','MANUAL_ADJUSTMENT',
    'description','HR_CONTRACT_COMPENSATION_CLEARING case='||v_case.id||' proposal='||v_p.id));
 v_journal:=public.leave_commit_journal(p_org,v_p.employee_id,v_p.leave_policy_id,
    p_actor,p_proposal,v_postings);
 -- Balance verification is synchronous before recording a successful application.
 execute 'set constraints public.leave_journal_double_entry immediate';
 insert into public.hr_contract_leave_compensation_applications(
   organization_id,case_id,proposal_id,authorization_id,journal_id,
   employee_id,policy_id,bucket_id,delta_units,posted_on,posted_by)
 values(p_org,v_case.id,v_p.id,v_auth.id,v_journal,
   v_p.employee_id,v_p.leave_policy_id,v_bucket.id,v_p.delta_units,v_effective,p_actor)
 returning id into v_id;
 insert into public.hr_employee_contract_activity(
   organization_id,contract_id,actor_id,action,detail)
 values(p_org,v_case.contract_id,p_actor,'RECONCILIATION_LEAVE_COMPENSATION_APPLIED',
   jsonb_build_object('caseId',v_case.id,'proposalId',v_p.id,
    'authorizationId',v_auth.id,'applicationId',v_id,'journalId',v_journal,
    'deltaUnits',v_p.delta_units,'postedOn',v_effective));
 return jsonb_build_object('status','POSTED','posted',true,
   'applicationId',v_id,'journalId',v_journal,'deltaUnits',v_p.delta_units);
end $$;
revoke all on function public.hr_apply_contract_leave_compensation(
 uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.hr_apply_contract_leave_compensation(
 uuid,uuid,uuid) to service_role;
