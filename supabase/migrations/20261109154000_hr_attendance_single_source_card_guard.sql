-- Require an unambiguous original timecard for retroactive compensation.
create or replace function public.hr_apply_contract_attendance_compensation(
 p_org uuid,p_proposal uuid,p_actor uuid,p_target_period uuid,p_bucket text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_prop public.hr_contract_compensation_proposals%rowtype;
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_auth public.hr_contract_compensation_authorizations%rowtype;
 v_previous public.hr_contract_attendance_compensation_applications%rowtype;
 v_card public.tt_calculated_timecards%rowtype;
 v_source public.tt_payroll_periods%rowtype;
 v_target public.tt_payroll_periods%rowtype;
 v_role text;v_active boolean;
 v_card_bucket public.tt_pay_bucket;
 v_employee_branch uuid;
 v_original_minutes integer;
 v_adjusted_minutes integer;
 v_latest_evidence uuid;
 v_latest_review uuid;
 v_hire date;
 v_ret uuid;v_id uuid;
begin
 if p_org is null or p_proposal is null or p_actor is null
  or p_target_period is null or p_bucket is null or
  p_bucket not in ('REGULAR','OVERTIME_150','OVERTIME_200','OVERTIME_300',
   'NIGHT_DIFFERENTIAL','SUNDAY_PREMIUM','HOLIDAY_WORKED','PAID_BREAK',
   'UNPAID_MEAL_DEDUCTION','TARDINESS_DEDUCTION','COMP_TIME_ACCRUED')
 then raise exception 'HR_TT_COMP_INVALID_ARGS' using errcode='23514';end if;
 v_card_bucket:=p_bucket::public.tt_pay_bucket;
 select m.role,m.active into v_role,v_active
 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor;
 if not coalesce(v_active,false) or v_role<>'owner' then
  raise exception 'HR_TT_COMP_OWNER_REQUIRED' using errcode='42501';end if;
 select * into v_prop from public.hr_contract_compensation_proposals p
 where p.organization_id=p_org and p.id=p_proposal;
 if not found or v_prop.kind<>'ATTENDANCE_MINUTES' then
  raise exception 'HR_TT_COMP_PROPOSAL_NOT_FOUND' using errcode='22023';end if;
 select * into v_case from public.hr_contract_reconciliation_cases c
 where c.organization_id=p_org and c.id=v_prop.case_id for update;
 if not found or v_case.status<>'OPEN' then
  return jsonb_build_object('status','CASE_CLOSED','posted',false);end if;
 select * into v_previous from public.hr_contract_attendance_compensation_applications a
 where a.organization_id=p_org and a.proposal_id=p_proposal;
 if found then
  if v_previous.target_period_id<>p_target_period or
     v_previous.bucket<>v_card_bucket or v_previous.applied_by<>p_actor then
   return jsonb_build_object('status','ALREADY_APPLIED_WITH_OTHER_PARAMETERS',
     'posted',true,'applicationId',v_previous.id);end if;
  return jsonb_build_object('status','ALREADY_APPLIED','posted',true,
   'applicationId',v_previous.id,'retroactiveAdjustmentId',v_previous.retroactive_adjustment_id);
 end if;
 if p_actor=v_prop.proposed_by or p_actor=v_case.requested_by then
  raise exception 'HR_TT_COMP_INDEPENDENCE_REQUIRED' using errcode='23514';end if;
 select * into v_auth from public.hr_contract_compensation_authorizations a
 where a.organization_id=p_org and a.proposal_id=p_proposal;
 if not found or v_auth.decision<>'APPROVE'
  or v_auth.decided_by<>p_actor or v_auth.proposal_sha256<>v_prop.proposal_sha256 then
  return jsonb_build_object('status','INDEPENDENT_APPROVAL_REQUIRED','posted',false);end if;
 select c.started_on into v_hire from public.hr_employee_contracts c
 where c.organization_id=p_org and c.id=v_case.contract_id
  and c.user_id=v_case.employee_user_id for share;
 if not found or v_hire is distinct from v_case.old_start then
  return jsonb_build_object('status','CONTRACT_DATE_STALE','posted',false);end if;
 select e.id into v_latest_evidence from public.hr_contract_reconciliation_evidence e
 where e.organization_id=p_org and e.case_id=v_case.id
 order by e.captured_at desc,e.id desc limit 1;
 if v_latest_evidence is distinct from v_prop.evidence_id then
  return jsonb_build_object('status','EVIDENCE_STALE','posted',false);end if;
 select r.id into v_latest_review from public.hr_contract_reconciliation_action_reviews r
 where r.organization_id=p_org and r.case_id=v_case.id
  and r.evidence_id=v_prop.evidence_id and r.action_code='REVIEW_ATTENDANCE_ADJUSTMENTS'
 order by r.reviewed_at desc,r.id desc limit 1;
 if v_latest_review is distinct from v_prop.review_id then
  return jsonb_build_object('status','REVIEW_STALE','posted',false);end if;
 if v_prop.attendance_date not between
   least(v_case.old_start,v_case.proposed_start) and
   greatest(v_case.old_start,v_case.proposed_start)-1 then
  return jsonb_build_object('status','OUTSIDE_CONTRACT_BOUNDARY','posted',false);end if;
 select e.branch_id into v_employee_branch from public.tt_employees e
 where e.organization_id=p_org and e.id=v_prop.employee_id
   and e.user_id=v_case.employee_user_id and e.active;
 if not found then return jsonb_build_object('status','EMPLOYEE_INACTIVE','posted',false);end if;

 -- Fail closed when several cards exist for a single day. Without this,
 -- the original timecard and category would depend on an arbitrary row order.
 if (select count(*) from public.tt_calculated_timecards t
       where t.organization_id=p_org and t.employee_id=v_prop.employee_id
        and t.work_date_local=v_prop.attendance_date)<>1 then
   return jsonb_build_object('status','UNIQUE_SOURCE_CARD_REQUIRED','posted',false);
 end if;
 select * into v_card from public.tt_calculated_timecards t
 where t.organization_id=p_org and t.employee_id=v_prop.employee_id
  and t.work_date_local=v_prop.attendance_date and t.period_id is not null
 for share;
 if not found then return jsonb_build_object('status','TIMECARD_WITH_ORIGINAL_PERIOD_REQUIRED','posted',false);end if;
 select * into v_source from public.tt_payroll_periods p
 where p.organization_id=p_org and p.id=v_card.period_id for share;
 select * into v_target from public.tt_payroll_periods p
 where p.organization_id=p_org and p.id=p_target_period for update;
 if v_source.id is null or v_source.status not in ('LOCKED','EXPORTED') then
  return jsonb_build_object('status','ORIGINAL_PERIOD_NOT_LOCKED','posted',false);end if;
 if v_target.id is null or v_target.status<>'OPEN'
  or v_target.starts_on<=v_source.ends_on
  or current_date not between v_target.starts_on and v_target.ends_on
  or (v_target.branch_id is not null and
      v_target.branch_id is distinct from v_employee_branch) then
  return jsonb_build_object('status','TARGET_PERIOD_NOT_ELIGIBLE','posted',false);end if;
 perform pg_advisory_xact_lock(
  hashtextextended(p_org::text||':'||v_card.id::text||':'||p_bucket,0));

 select coalesce(sum(b.minutes),0)::integer into v_original_minutes
 from public.tt_timecard_pay_buckets b
 where b.organization_id=p_org and b.timecard_id=v_card.id
   and b.bucket=v_card_bucket;
 if v_original_minutes<=0 then
  return jsonb_build_object('status','CATEGORY_NOT_IN_ORIGINAL_CARD','posted',false);end if;
 if exists(select 1 from public.hr_contract_attendance_compensation_applications a
  where a.organization_id=p_org and a.case_id=v_case.id
   and a.timecard_id=v_card.id and a.bucket=v_card_bucket) then
  return jsonb_build_object('status','DAY_CATEGORY_ALREADY_RECONCILED','posted',false);end if;
 select coalesce(sum(r.delta_minutes),0)::integer into v_adjusted_minutes
 from public.tt_retroactive_adjustments r
 where r.organization_id=p_org and r.employee_id=v_prop.employee_id
  and r.timecard_id=v_card.id and r.bucket=v_card_bucket;
 if v_original_minutes+v_adjusted_minutes+v_prop.delta_minutes<0 then
  return jsonb_build_object('status','INSUFFICIENT_CATEGORY_MINUTES','posted',false);end if;

 insert into public.tt_retroactive_adjustments(
  organization_id,original_period_id,target_period_id,employee_id,timecard_id,
  bucket,delta_minutes,delta_amount_cents,reason,created_by,exported)
 values(p_org,v_source.id,v_target.id,v_prop.employee_id,v_card.id,
  v_card_bucket,v_prop.delta_minutes,null,
  'HR_CONTRACT_COMPENSATION proposal='||v_prop.id::text,p_actor,false)
 returning id into v_ret;
 insert into public.hr_contract_attendance_compensation_applications(
  organization_id,case_id,proposal_id,authorization_id,retroactive_adjustment_id,
  employee_id,timecard_id,original_period_id,target_period_id,bucket,work_date,
  delta_minutes,applied_by)
 values(p_org,v_case.id,v_prop.id,v_auth.id,v_ret,
  v_prop.employee_id,v_card.id,v_source.id,v_target.id,v_card_bucket,
  v_prop.attendance_date,v_prop.delta_minutes,p_actor)
 returning id into v_id;
 insert into public.hr_employee_contract_activity(
  organization_id,contract_id,actor_id,action,detail)
 values(p_org,v_case.contract_id,p_actor,'RECONCILIATION_ATTENDANCE_COMPENSATION_APPLIED',
  jsonb_build_object('caseId',v_case.id,'proposalId',v_prop.id,
   'authorizationId',v_auth.id,'applicationId',v_id,
   'retroactiveAdjustmentId',v_ret,'sourcePeriodId',v_source.id,
   'targetPeriodId',v_target.id,'bucket',v_card_bucket,'deltaMinutes',v_prop.delta_minutes,
   'payrollUnaffected',true));
 return jsonb_build_object('status','POSTED','posted',true,'applicationId',v_id,
  'retroactiveAdjustmentId',v_ret,'sourcePeriodId',v_source.id,
  'targetPeriodId',v_target.id,'bucket',v_card_bucket,'deltaMinutes',v_prop.delta_minutes,
  'payrollUnaffected',true);
end $$;
revoke all on function public.hr_apply_contract_attendance_compensation(
 uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.hr_apply_contract_attendance_compensation(
 uuid,uuid,uuid,uuid,text) to service_role;
