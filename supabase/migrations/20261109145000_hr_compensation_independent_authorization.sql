-- Independent owner authorization for immutable, evidence-bound contract
-- compensation proposals. Authorization is NOT posting, and never changes
-- leave journals, punches, approved cards or retroactive time corrections.
alter table public.hr_contract_compensation_proposals
 add constraint hr_compensation_proposal_tenant_id_unique unique(organization_id,id);

create table public.hr_contract_compensation_authorizations(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 proposal_id uuid not null,
 case_id uuid not null,
 evidence_id uuid not null,
 decision text not null check(decision in ('APPROVE','REJECT')),
 reason text not null check(length(btrim(reason)) between 10 and 500),
 decided_by uuid not null references auth.users(id),
 decided_at timestamptz not null default now(),
 proposal_sha256 text not null check(proposal_sha256 ~ '^[a-f0-9]{64}$'),
 decision_sha256 text not null check(decision_sha256 ~ '^[a-f0-9]{64}$'),
 constraint hr_comp_auth_proposal_fk foreign key(organization_id,proposal_id)
  references public.hr_contract_compensation_proposals(organization_id,id),
 constraint hr_comp_auth_evidence_fk foreign key(organization_id,case_id,evidence_id)
  references public.hr_contract_reconciliation_evidence(organization_id,case_id,id),
 unique(organization_id,proposal_id)
);
create index hr_comp_auth_case_idx
 on public.hr_contract_compensation_authorizations(organization_id,case_id,decided_at desc);

alter table public.hr_contract_compensation_authorizations enable row level security;
revoke all on public.hr_contract_compensation_authorizations from public,anon,authenticated;
grant select,insert on public.hr_contract_compensation_authorizations to service_role;

create or replace function codezero_private.hr_comp_authorization_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
 v_proposal public.hr_contract_compensation_proposals%rowtype;
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_review public.hr_contract_reconciliation_action_reviews%rowtype;
 v_role text;v_active boolean;
 v_contract_start date;
 v_latest_evidence uuid;
 v_latest_review uuid;
 v_hash text;
 v_action_code text;
begin
 if tg_op<>'INSERT' then
  raise exception 'HR_COMP_AUTH_IMMUTABLE' using errcode='23514';
 end if;
 select * into v_proposal from public.hr_contract_compensation_proposals p
  where p.organization_id=new.organization_id and p.id=new.proposal_id for share;
 if not found or v_proposal.case_id<>new.case_id or
   v_proposal.evidence_id<>new.evidence_id or
   v_proposal.proposal_sha256<>new.proposal_sha256 then
   raise exception 'HR_COMP_AUTH_PROPOSAL_SCOPE' using errcode='23514';
 end if;
 select m.role,m.active into v_role,v_active from public.organization_memberships m
 where m.organization_id=new.organization_id and m.user_id=new.decided_by;
 if not coalesce(v_active,false) or v_role<>'owner' then
   raise exception 'HR_COMP_AUTH_OWNER_REQUIRED' using errcode='42501';
 end if;
 select * into v_case from public.hr_contract_reconciliation_cases c
 where c.organization_id=new.organization_id and c.id=new.case_id for share;
 if not found or v_case.status<>'OPEN' then
   raise exception 'HR_COMP_AUTH_CASE_CLOSED' using errcode='23514';
 end if;
 if new.decided_by=v_proposal.proposed_by or new.decided_by=v_case.requested_by then
   raise exception 'HR_COMP_AUTH_INDEPENDENCE_REQUIRED' using errcode='23514';
 end if;
 select c.started_on into v_contract_start from public.hr_employee_contracts c
 where c.organization_id=new.organization_id and c.id=v_case.contract_id
  and c.user_id=v_case.employee_user_id for share;
 if not found or v_contract_start is distinct from v_case.old_start then
   raise exception 'HR_COMP_AUTH_CONTRACT_STALE' using errcode='23514';
 end if;
 select e.id into v_latest_evidence from public.hr_contract_reconciliation_evidence e
 where e.organization_id=new.organization_id and e.case_id=new.case_id
 order by e.captured_at desc,e.id desc limit 1;
 if v_latest_evidence is distinct from new.evidence_id then
   raise exception 'HR_COMP_AUTH_EVIDENCE_STALE' using errcode='23514';
 end if;
 v_action_code:=case when v_proposal.kind='LEAVE_BALANCE' then
  'REVIEW_LEAVE_LEDGER_COMPENSATION' else 'REVIEW_ATTENDANCE_ADJUSTMENTS' end;
 select r.id into v_latest_review from public.hr_contract_reconciliation_action_reviews r
 where r.organization_id=new.organization_id and r.case_id=new.case_id
 and r.evidence_id=new.evidence_id and r.action_code=v_action_code
 order by r.reviewed_at desc,r.id desc limit 1;
 select * into v_review from public.hr_contract_reconciliation_action_reviews r
 where r.organization_id=new.organization_id and r.case_id=new.case_id
 and r.evidence_id=new.evidence_id and r.id=v_proposal.review_id;
 if not found or v_review.id is distinct from v_latest_review or
  v_review.decision<>'ADJUSTMENT_REQUIRED' then
   raise exception 'HR_COMP_AUTH_REVIEW_STALE' using errcode='23514';
 end if;
 if new.reason<>btrim(new.reason) then
  raise exception 'HR_COMP_AUTH_REASON_NOT_NORMALIZED' using errcode='23514';
 end if;
 v_hash:=encode(sha256(convert_to(jsonb_build_object(
  'org',new.organization_id,'proposalId',new.proposal_id,
  'proposalSha256',new.proposal_sha256,'decision',new.decision,
  'actor',new.decided_by,'reason',new.reason)::text,'UTF8')),'hex');
 if new.decision_sha256<>v_hash then
  raise exception 'HR_COMP_AUTH_DIGEST_INVALID' using errcode='23514';
 end if;
 return new;
end $$;
create trigger hr_comp_authorization_validate_insert before insert
 on public.hr_contract_compensation_authorizations for each row
 execute function codezero_private.hr_comp_authorization_guard();
create trigger hr_comp_authorization_immutable before update or delete
 on public.hr_contract_compensation_authorizations for each row
 execute function codezero_private.hr_comp_authorization_guard();
create trigger hr_comp_authorization_no_truncate before truncate
 on public.hr_contract_compensation_authorizations for each statement
 execute function codezero_private.hr_comp_authorization_guard();
revoke all on function codezero_private.hr_comp_authorization_guard()
 from public,anon,authenticated;

alter table public.hr_employee_contract_activity
 drop constraint hr_employee_contract_activity_action_check;
alter table public.hr_employee_contract_activity
 add constraint hr_employee_contract_activity_action_check
 check(action in ('CREATED','PROMOTED','CONDITIONS_UPDATED','DOCUMENT_UPLOADED',
   'START_DATE_CORRECTION_REQUESTED','RECONCILIATION_APPLIED','RECONCILIATION_REJECTED',
   'RECONCILIATION_EVIDENCE_CAPTURED','RECONCILIATION_ACTION_REVIEWED',
   'RECONCILIATION_PROPOSAL_CREATED','RECONCILIATION_COMPENSATION_AUTHORIZED'));

create or replace function public.hr_authorize_contract_compensation(
 p_org uuid,p_proposal uuid,p_actor uuid,p_decision text,p_reason text
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 v_proposal public.hr_contract_compensation_proposals%rowtype;
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_prior public.hr_contract_compensation_authorizations%rowtype;
 v_role text;v_active boolean;
 v_hash text;
 v_id uuid;
begin
 if p_org is null or p_proposal is null or p_actor is null
 or p_decision not in ('APPROVE','REJECT')
 or length(btrim(coalesce(p_reason,''))) not between 10 and 500 then
   raise exception 'HR_COMP_AUTH_INVALID_ARGUMENTS' using errcode='23514';
 end if;
 select m.role,m.active into v_role,v_active from public.organization_memberships m
 where m.organization_id=p_org and m.user_id=p_actor;
 if not coalesce(v_active,false) or v_role<>'owner' then
  raise exception 'HR_COMP_AUTH_OWNER_REQUIRED' using errcode='42501';
 end if;
 select * into v_proposal from public.hr_contract_compensation_proposals p
 where p.organization_id=p_org and p.id=p_proposal for share;
 if not found then raise exception 'HR_COMP_PROPOSAL_NOT_FOUND' using errcode='22023';end if;
 select * into v_case from public.hr_contract_reconciliation_cases c
 where c.organization_id=p_org and c.id=v_proposal.case_id for update;
 if not found or v_case.status<>'OPEN' then
   return jsonb_build_object('status','CASE_CLOSED','posted',false);
 end if;
 if p_actor=v_proposal.proposed_by or p_actor=v_case.requested_by then
   raise exception 'HR_COMP_AUTH_INDEPENDENCE_REQUIRED' using errcode='23514';
 end if;
 select * into v_prior from public.hr_contract_compensation_authorizations a
 where a.organization_id=p_org and a.proposal_id=p_proposal;
 if found then
   if v_prior.decision=p_decision and v_prior.decided_by=p_actor and
       v_prior.reason=btrim(p_reason) and
       v_prior.proposal_sha256=v_proposal.proposal_sha256 then
     return jsonb_build_object('status','EXISTING','authorizationId',v_prior.id,
       'decision',v_prior.decision,'posted',false);
   end if;
   return jsonb_build_object('status','ALREADY_DECIDED','authorizationId',v_prior.id,
     'decision',v_prior.decision,'posted',false);
 end if;
 v_hash:=encode(sha256(convert_to(jsonb_build_object(
   'org',p_org,'proposalId',p_proposal,
   'proposalSha256',v_proposal.proposal_sha256,'decision',p_decision,
   'actor',p_actor,'reason',btrim(p_reason))::text,'UTF8')),'hex');
 insert into public.hr_contract_compensation_authorizations(
    organization_id,proposal_id,case_id,evidence_id,decision,reason,
    decided_by,proposal_sha256,decision_sha256)
 values(p_org,p_proposal,v_proposal.case_id,v_proposal.evidence_id,p_decision,
    btrim(p_reason),p_actor,v_proposal.proposal_sha256,v_hash)
 returning id into v_id;
 insert into public.hr_employee_contract_activity(
   organization_id,contract_id,actor_id,action,detail)
 values(p_org,v_case.contract_id,p_actor,'RECONCILIATION_COMPENSATION_AUTHORIZED',
   jsonb_build_object('caseId',v_case.id,'proposalId',p_proposal,
    'authorizationId',v_id,'decision',p_decision,
    'sha256',v_hash,'posted',false));
 return jsonb_build_object('status',
   case when p_decision='APPROVE' then 'AUTHORIZED_FOR_SEPARATE_POSTING' else 'REJECTED' end,
   'authorizationId',v_id,'decision',p_decision,'posted',false,
   'requiresPostingWorkflow',p_decision='APPROVE');
end $$;
revoke all on function public.hr_authorize_contract_compensation(
 uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.hr_authorize_contract_compensation(
 uuid,uuid,uuid,text,text) to service_role;
