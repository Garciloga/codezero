-- Explicit retroactive attendance compensation after independent owner approval.
-- Closed original timesheets are never mutated. No wage/payroll amounts are posted.
create table public.hr_contract_attendance_compensation_applications(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 proposal_id uuid not null,
 authorization_id uuid not null references public.hr_contract_compensation_authorizations(id),
 retroactive_adjustment_id uuid not null references public.tt_retroactive_adjustments(id),
 employee_id uuid not null,
 timecard_id uuid not null,
 original_period_id uuid not null,
 target_period_id uuid not null,
 bucket public.tt_pay_bucket not null,
 work_date date not null,
 delta_minutes integer not null check(delta_minutes<>0 and abs(delta_minutes)<=1440),
 applied_by uuid not null references auth.users(id),
 applied_at timestamptz not null default now(),
 constraint hr_tt_comp_app_proposal_fk foreign key(organization_id,proposal_id)
   references public.hr_contract_compensation_proposals(organization_id,id),
 constraint hr_tt_comp_app_employee_fk foreign key(organization_id,employee_id)
   references public.tt_employees(organization_id,id),
 constraint hr_tt_comp_app_timecard_fk foreign key(organization_id,timecard_id)
   references public.tt_calculated_timecards(organization_id,id),
 constraint hr_tt_comp_app_original_period_fk foreign key(organization_id,original_period_id)
   references public.tt_payroll_periods(organization_id,id),
 constraint hr_tt_comp_app_target_period_fk foreign key(organization_id,target_period_id)
   references public.tt_payroll_periods(organization_id,id),
 unique(organization_id,proposal_id),
 unique(organization_id,retroactive_adjustment_id),
 unique(organization_id,case_id,timecard_id,bucket)
);
create index hr_tt_comp_app_case_idx on public.hr_contract_attendance_compensation_applications
 (organization_id,case_id,applied_at desc);

alter table public.hr_contract_attendance_compensation_applications enable row level security;
revoke all on public.hr_contract_attendance_compensation_applications from public,anon,authenticated;
grant select,insert on public.hr_contract_attendance_compensation_applications to service_role;

create or replace function codezero_private.hr_tt_comp_app_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
 v_prop public.hr_contract_compensation_proposals%rowtype;
 v_auth public.hr_contract_compensation_authorizations%rowtype;
 v_retro public.tt_retroactive_adjustments%rowtype;
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_card public.tt_calculated_timecards%rowtype;
 v_source public.tt_payroll_periods%rowtype;
 v_dest public.tt_payroll_periods%rowtype;
 v_role text;v_active boolean;
begin
 if tg_op<>'INSERT' then
  raise exception 'HR_TT_COMP_APPLICATION_IMMUTABLE' using errcode='23514';
 end if;
 select * into v_prop from public.hr_contract_compensation_proposals p
 where p.organization_id=new.organization_id and p.id=new.proposal_id;
 select * into v_case from public.hr_contract_reconciliation_cases c
 where c.organization_id=new.organization_id and c.id=new.case_id;
 if not found or v_case.status<>'OPEN' then
  raise exception 'HR_TT_COMP_CASE_MISSING_OR_CLOSED' using errcode='23514';
 end if;
 if v_prop.id is null or v_prop.case_id<>new.case_id or
  v_prop.kind<>'ATTENDANCE_MINUTES' or v_prop.employee_id<>new.employee_id or
  v_prop.attendance_date<>new.work_date or v_prop.delta_minutes<>new.delta_minutes then
  raise exception 'HR_TT_COMP_PROPOSAL_SCOPE' using errcode='23514';
 end if;
 select * into v_auth from public.hr_contract_compensation_authorizations a
 where a.organization_id=new.organization_id and a.id=new.authorization_id
  and a.proposal_id=new.proposal_id and a.decision='APPROVE';
 if not found or v_auth.decided_by<>new.applied_by or
   v_auth.proposal_sha256<>v_prop.proposal_sha256 then
  raise exception 'HR_TT_COMP_AUTHORIZATION_REQUIRED' using errcode='23514';
 end if;
 select m.role,m.active into v_role,v_active from public.organization_memberships m
 where m.organization_id=new.organization_id and m.user_id=new.applied_by;
 if not coalesce(v_active,false) or v_role<>'owner' or
   new.applied_by=v_prop.proposed_by or new.applied_by=v_case.requested_by then
  raise exception 'HR_TT_COMP_INDEPENDENT_OWNER_REQUIRED' using errcode='42501';
 end if;
 select * into v_card from public.tt_calculated_timecards c
 where c.organization_id=new.organization_id and c.id=new.timecard_id
 and c.employee_id=new.employee_id and c.work_date_local=new.work_date
 and c.period_id=new.original_period_id;
 if not found then raise exception 'HR_TT_COMP_TIMECARD_SCOPE' using errcode='23514';end if;
 select * into v_source from public.tt_payroll_periods p
 where p.organization_id=new.organization_id and p.id=new.original_period_id;
 select * into v_dest from public.tt_payroll_periods p
 where p.organization_id=new.organization_id and p.id=new.target_period_id;
 if v_source.id is null or v_source.status not in ('LOCKED','EXPORTED')
    or v_dest.id is null or v_dest.status<>'OPEN'
    or v_dest.starts_on<=v_source.ends_on
    or current_date not between v_dest.starts_on and v_dest.ends_on then
  raise exception 'HR_TT_COMP_PERIOD_SCOPE' using errcode='23514';
 end if;
 select * into v_retro from public.tt_retroactive_adjustments r
 where r.id=new.retroactive_adjustment_id and r.organization_id=new.organization_id;
 if not found or v_retro.employee_id<>new.employee_id
  or v_retro.timecard_id<>new.timecard_id or v_retro.original_period_id<>new.original_period_id
  or v_retro.target_period_id<>new.target_period_id
  or v_retro.bucket<>new.bucket or v_retro.delta_minutes<>new.delta_minutes
  or v_retro.delta_amount_cents is not null or v_retro.exported
  or v_retro.created_by<>new.applied_by
  or v_retro.reason<>'HR_CONTRACT_COMPENSATION proposal='||new.proposal_id::text then
  raise exception 'HR_TT_COMP_RETROACTIVE_SCOPE' using errcode='23514';
 end if;
 if not exists(select 1 from public.tt_timecard_pay_buckets b
   where b.organization_id=new.organization_id and b.timecard_id=new.timecard_id
    and b.bucket=new.bucket and b.minutes>0) then
  raise exception 'HR_TT_COMP_CATEGORY_NOT_GROUNDED' using errcode='23514';
 end if;
 return new;
end $$;
create trigger hr_tt_comp_app_validate before insert on public.hr_contract_attendance_compensation_applications
 for each row execute function codezero_private.hr_tt_comp_app_guard();
create trigger hr_tt_comp_app_immutable before update or delete on public.hr_contract_attendance_compensation_applications
 for each row execute function codezero_private.hr_tt_comp_app_guard();
create trigger hr_tt_comp_app_no_truncate before truncate on public.hr_contract_attendance_compensation_applications
 for each statement execute function codezero_private.hr_tt_comp_app_guard();
revoke all on function codezero_private.hr_tt_comp_app_guard() from public,anon,authenticated;

-- Once linked to a contract compensation, the underlying retroactive record
-- is append-only too. Existing non-HR retroactive workflows remain unaffected.
create or replace function codezero_private.hr_tt_guard_applied_retroactive()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.hr_contract_attendance_compensation_applications a
     where a.organization_id=old.organization_id
       and a.retroactive_adjustment_id=old.id) then
  raise exception 'HR_TT_COMP_RETROACTIVE_IMMUTABLE' using errcode='23514';
 end if;
 return case when tg_op='DELETE' then old else new end;
end $$;
create trigger hr_tt_guard_applied_retroactive before update or delete
 on public.tt_retroactive_adjustments for each row
 execute function codezero_private.hr_tt_guard_applied_retroactive();
revoke all on function codezero_private.hr_tt_guard_applied_retroactive()
 from public,anon,authenticated;

alter table public.hr_employee_contract_activity
 drop constraint hr_employee_contract_activity_action_check;
alter table public.hr_employee_contract_activity add constraint hr_employee_contract_activity_action_check
 check(action in ('CREATED','PROMOTED','CONDITIONS_UPDATED','DOCUMENT_UPLOADED',
 'START_DATE_CORRECTION_REQUESTED','RECONCILIATION_APPLIED','RECONCILIATION_REJECTED',
 'RECONCILIATION_EVIDENCE_CAPTURED','RECONCILIATION_ACTION_REVIEWED',
 'RECONCILIATION_PROPOSAL_CREATED','RECONCILIATION_COMPENSATION_AUTHORIZED',
 'RECONCILIATION_LEAVE_COMPENSATION_APPLIED','RECONCILIATION_ATTENDANCE_COMPENSATION_APPLIED'));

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
