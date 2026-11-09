-- Administrative disposition for historical evidence that cannot be safely
-- re-dated. Does NOT correct hire dates or rewrite leave and attendance.
-- This is NOT legal certification or an "applied date correction".
alter table public.hr_contract_reconciliation_cases
 drop constraint hr_contract_reconciliation_cases_status_check;
alter table public.hr_contract_reconciliation_cases
 add constraint hr_contract_reconciliation_cases_status_check
 check(status in ('OPEN','RESOLVED','REJECTED','DOCUMENTED_EXCEPTION'));

create or replace function codezero_private.hr_recon_protect_history()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then
  raise exception 'HR_RECON_DELETE_FORBIDDEN' using errcode='23514';
 end if;
 if old.status<>'OPEN' or
   (new.organization_id,new.contract_id,new.employee_user_id,new.old_start,
    new.proposed_start,new.reason,new.blockers,new.requested_by,new.created_at)
    is distinct from
   (old.organization_id,old.contract_id,old.employee_user_id,old.old_start,
    old.proposed_start,old.reason,old.blockers,old.requested_by,old.created_at)
   or new.status='OPEN'
   or new.status not in ('RESOLVED','REJECTED','DOCUMENTED_EXCEPTION') then
   raise exception 'HR_RECON_IMMUTABLE_HISTORY' using errcode='23514';
 end if;
 return new;
end $$;

create table public.hr_contract_reconciliation_final_dispositions(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 evidence_id uuid not null,
 original_start date not null,
 proposed_start date not null,
 disposition text not null check(disposition='PRESERVE_ORIGINAL_DATE'),
 decided_by uuid not null references auth.users(id),
 decision_note text not null check(length(btrim(decision_note)) between 30 and 1000),
 reviewed_actions jsonb not null check(jsonb_typeof(reviewed_actions)='array'),
 outstanding_issues jsonb not null check(jsonb_typeof(outstanding_issues)='array'),
 evidence_sha256 text not null check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
 disposition_sha256 text not null check(disposition_sha256 ~ '^[a-f0-9]{64}$'),
 decided_at timestamptz not null default now(),
 constraint hr_recon_final_case_fk foreign key(organization_id,case_id)
   references public.hr_contract_reconciliation_cases(organization_id,id),
 constraint hr_recon_final_evidence_fk foreign key(organization_id,case_id,evidence_id)
   references public.hr_contract_reconciliation_evidence(organization_id,case_id,id),
 unique(organization_id,case_id)
);
create index hr_recon_final_org_created_idx on
 public.hr_contract_reconciliation_final_dispositions(organization_id,decided_at desc);
alter table public.hr_contract_reconciliation_final_dispositions enable row level security;
revoke all on public.hr_contract_reconciliation_final_dispositions from public,anon,authenticated;
grant select,insert on public.hr_contract_reconciliation_final_dispositions to service_role;

create or replace function codezero_private.hr_recon_final_disposition_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_evidence public.hr_contract_reconciliation_evidence%rowtype;
 v_latest uuid;
 v_current_start date;
 v_role text;v_active boolean;
 v_readiness jsonb;
 v_action jsonb;
 v_kind text;
 v_digest text;
begin
 if tg_op<>'INSERT' then
  raise exception 'HR_RECON_FINAL_DISPOSITION_IMMUTABLE' using errcode='23514';
 end if;
 select * into v_case from public.hr_contract_reconciliation_cases c
  where c.organization_id=new.organization_id and c.id=new.case_id for share;
 if not found or v_case.status<>'OPEN' then
  raise exception 'HR_RECON_FINAL_CASE_NOT_OPEN' using errcode='23514';
 end if;
 if new.original_start is distinct from v_case.old_start or
    new.proposed_start is distinct from v_case.proposed_start or
    new.disposition<>'PRESERVE_ORIGINAL_DATE' then
  raise exception 'HR_RECON_FINAL_DATE_SCOPE' using errcode='23514';
 end if;
 select m.role,m.active into v_role,v_active from public.organization_memberships m
 where m.organization_id=new.organization_id and m.user_id=new.decided_by;
 if not coalesce(v_active,false) or v_role<>'owner' or
    v_case.requested_by=new.decided_by then
  raise exception 'HR_RECON_FINAL_INDEPENDENT_OWNER_REQUIRED' using errcode='42501';
 end if;
 select c.started_on into v_current_start from public.hr_employee_contracts c
 where c.organization_id=new.organization_id and c.id=v_case.contract_id
  and c.user_id=v_case.employee_user_id for share;
 if not found or v_current_start is distinct from v_case.old_start then
  raise exception 'HR_RECON_FINAL_CONTRACT_CHANGED' using errcode='23514';
 end if;
 select e.id into v_latest from public.hr_contract_reconciliation_evidence e
 where e.organization_id=new.organization_id and e.case_id=new.case_id
 order by e.captured_at desc,e.id desc limit 1;
 if v_latest is null or v_latest<>new.evidence_id then
  raise exception 'HR_RECON_FINAL_EVIDENCE_STALE' using errcode='23514';
 end if;
 select * into v_evidence from public.hr_contract_reconciliation_evidence e
 where e.organization_id=new.organization_id and e.case_id=new.case_id
  and e.id=new.evidence_id;
 if not found or v_evidence.evidence_sha256<>new.evidence_sha256 then
  raise exception 'HR_RECON_FINAL_EVIDENCE_HASH' using errcode='23514';
 end if;
 if exists(select 1 from public.hr_contract_compensation_proposals p
   where p.organization_id=new.organization_id and p.case_id=new.case_id
    and (p.evidence_id<>new.evidence_id or p.proposed_by=new.decided_by)) then
  raise exception 'HR_RECON_FINAL_STALE_OR_SELF_PROPOSAL' using errcode='23514';
 end if;
 v_readiness:=public.hr_preview_contract_reconciliation_readiness(
  new.organization_id,new.case_id,new.decided_by);
 if v_readiness->>'status'<>'REVIEW_REQUIRED' or
   new.reviewed_actions is distinct from v_readiness->'actions' or
   new.outstanding_issues is distinct from v_readiness->'issues' then
  raise exception 'HR_RECON_FINAL_READINESS_MISMATCH' using errcode='23514';
 end if;
 for v_action in select value from jsonb_array_elements(new.reviewed_actions) loop
  if v_action->>'status' in ('PENDING_REVIEW','PENDING_APPLICATION') then
   raise exception 'HR_RECON_FINAL_PENDING_ACTIONS' using errcode='23514';
  end if;
 end loop;
 if not exists(select 1 from jsonb_array_elements(new.outstanding_issues) x
  where x->>'code' in (
   'SAFE_DATE_CHANGE_BLOCKED','RECORDED_WORK_BEFORE_NEW_HIRE_DATE',
   'CONTRACT_DOCUMENTS_REQUIRE_LEGAL_REVIEW')) then
  raise exception 'HR_RECON_FINAL_NO_HISTORICAL_CONFLICT' using errcode='23514';
 end if;
 -- A proposed adjustment is never silently abandoned by this disposition.
 if exists(select 1 from public.hr_contract_compensation_proposals p
   where p.organization_id=new.organization_id and p.case_id=new.case_id
     and not exists(
      select 1 from public.hr_contract_compensation_authorizations a
      where a.organization_id=p.organization_id and a.proposal_id=p.id
       and a.decision='APPROVE'
       and (exists(select 1 from public.hr_contract_leave_compensation_applications x
         where x.organization_id=p.organization_id and x.proposal_id=p.id
           and x.authorization_id=a.id)
        or exists(select 1 from public.hr_contract_attendance_compensation_applications x
         where x.organization_id=p.organization_id and x.proposal_id=p.id
           and x.authorization_id=a.id)))) then
  raise exception 'HR_RECON_FINAL_UNAPPLIED_PROPOSALS' using errcode='23514';
 end if;
 if new.decision_note<>btrim(new.decision_note) then
  raise exception 'HR_RECON_FINAL_NOTE_NOT_NORMALIZED' using errcode='23514';
 end if;
 v_digest:=encode(sha256(convert_to(jsonb_build_object(
  'caseId',new.case_id,'evidenceId',new.evidence_id,
  'evidenceSha256',new.evidence_sha256,
  'originalStart',new.original_start,'proposedStart',new.proposed_start,
  'disposition',new.disposition,'actor',new.decided_by,
  'note',new.decision_note,'actions',new.reviewed_actions,
  'issues',new.outstanding_issues)::text,'UTF8')),'hex');
 if v_digest<>new.disposition_sha256 then
  raise exception 'HR_RECON_FINAL_HASH_INVALID' using errcode='23514';
 end if;
 return new;
end $$;

create trigger hr_recon_final_disposition_validate before insert
 on public.hr_contract_reconciliation_final_dispositions for each row
 execute function codezero_private.hr_recon_final_disposition_guard();
create trigger hr_recon_final_disposition_immutable before update or delete
 on public.hr_contract_reconciliation_final_dispositions for each row
 execute function codezero_private.hr_recon_final_disposition_guard();
create trigger hr_recon_final_disposition_no_truncate before truncate
 on public.hr_contract_reconciliation_final_dispositions for each statement
 execute function codezero_private.hr_recon_final_disposition_guard();
revoke all on function codezero_private.hr_recon_final_disposition_guard()
 from public,anon,authenticated;

alter table public.hr_employee_contract_activity
 drop constraint hr_employee_contract_activity_action_check;
alter table public.hr_employee_contract_activity
 add constraint hr_employee_contract_activity_action_check
 check(action in ('CREATED','PROMOTED','CONDITIONS_UPDATED','DOCUMENT_UPLOADED',
  'START_DATE_CORRECTION_REQUESTED','RECONCILIATION_APPLIED','RECONCILIATION_REJECTED',
  'RECONCILIATION_EVIDENCE_CAPTURED','RECONCILIATION_ACTION_REVIEWED',
  'RECONCILIATION_PROPOSAL_CREATED','RECONCILIATION_COMPENSATION_AUTHORIZED',
  'RECONCILIATION_LEAVE_COMPENSATION_APPLIED',
  'RECONCILIATION_ATTENDANCE_COMPENSATION_APPLIED',
  'RECONCILIATION_EXCEPTION_DOCUMENTED'));

create or replace function public.hr_document_contract_reconciliation_exception(
 p_org uuid,p_case uuid,p_evidence uuid,p_actor uuid,p_note text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_evidence public.hr_contract_reconciliation_evidence%rowtype;
 v_owner text;v_active boolean;
 v_readiness jsonb;
 v_digest text;v_id uuid;
 v_action jsonb;
begin
 if p_org is null or p_case is null or p_evidence is null or p_actor is null
  or length(btrim(coalesce(p_note,''))) not between 30 and 1000 then
  raise exception 'HR_RECON_EXCEPTION_INVALID_ARGS' using errcode='23514';
 end if;
 select m.role,m.active into v_owner,v_active from public.organization_memberships m
 where m.organization_id=p_org and m.user_id=p_actor;
 if not coalesce(v_active,false) or v_owner<>'owner' then
  raise exception 'HR_RECON_EXCEPTION_OWNER_REQUIRED' using errcode='42501';
 end if;
 select * into v_case from public.hr_contract_reconciliation_cases c
 where c.organization_id=p_org and c.id=p_case for update;
 if not found then raise exception 'HR_RECON_NOT_FOUND' using errcode='22023';end if;
 if v_case.status<>'OPEN' then
  select d.id into v_id from public.hr_contract_reconciliation_final_dispositions d
  where d.organization_id=p_org and d.case_id=p_case and d.decided_by=p_actor;
  return jsonb_build_object('status',case when v_id is null then
   'ALREADY_CLOSED' else 'EXISTING' end,
   'caseId',p_case,'dispositionId',v_id,'originalDatePreserved',true);
 end if;
 if p_actor=v_case.requested_by then
  raise exception 'HR_RECON_EXCEPTION_INDEPENDENT_OWNER_REQUIRED' using errcode='23514';
 end if;
 select * into v_evidence from public.hr_contract_reconciliation_evidence e
 where e.organization_id=p_org and e.case_id=p_case
 order by e.captured_at desc,e.id desc limit 1;
 if not found or v_evidence.id<>p_evidence then
  return jsonb_build_object('status','EVIDENCE_STALE','caseId',p_case);
 end if;
 v_readiness:=public.hr_preview_contract_reconciliation_readiness(p_org,p_case,p_actor);
 if v_readiness->>'status'<>'REVIEW_REQUIRED' then
  return jsonb_build_object('status','SAFE_RETRY_OR_REVIEW_REQUIRED','caseId',p_case);
 end if;
 for v_action in select value from jsonb_array_elements(v_readiness->'actions') loop
  if v_action->>'status' in ('PENDING_REVIEW','PENDING_APPLICATION') then
   return jsonb_build_object('status','PENDING_ACTIONS','caseId',p_case,
    'actions',v_readiness->'actions','issues',v_readiness->'issues');
  end if;
 end loop;
 if not exists(select 1 from jsonb_array_elements(v_readiness->'issues') x
  where x->>'code' in ('SAFE_DATE_CHANGE_BLOCKED',
    'RECORDED_WORK_BEFORE_NEW_HIRE_DATE','CONTRACT_DOCUMENTS_REQUIRE_LEGAL_REVIEW')) then
  return jsonb_build_object('status','NO_DOCUMENTED_CONFLICT','caseId',p_case);
 end if;
 if exists(select 1 from public.hr_contract_compensation_proposals p
   where p.organization_id=p_org and p.case_id=p_case
    and (p.evidence_id<>p_evidence or p.proposed_by=p_actor)) then
  return jsonb_build_object('status','STALE_OR_SELF_PROPOSAL','caseId',p_case);
 end if;
 if exists(select 1 from public.hr_contract_compensation_proposals p
   where p.organization_id=p_org and p.case_id=p_case and
    not exists(select 1 from public.hr_contract_compensation_authorizations a
      where a.organization_id=p.organization_id and a.proposal_id=p.id
       and a.decision='APPROVE'
       and (exists(select 1 from public.hr_contract_leave_compensation_applications x
         where x.organization_id=p.organization_id and x.proposal_id=p.id
          and x.authorization_id=a.id)
        or exists(select 1 from public.hr_contract_attendance_compensation_applications x
         where x.organization_id=p.organization_id and x.proposal_id=p.id
          and x.authorization_id=a.id)))) then
  return jsonb_build_object('status','UNAPPLIED_PROPOSALS','caseId',p_case);
 end if;
 v_digest:=encode(sha256(convert_to(jsonb_build_object(
  'caseId',p_case,'evidenceId',p_evidence,
  'evidenceSha256',v_evidence.evidence_sha256,
  'originalStart',v_case.old_start,'proposedStart',v_case.proposed_start,
  'disposition','PRESERVE_ORIGINAL_DATE','actor',p_actor,'note',btrim(p_note),
  'actions',v_readiness->'actions','issues',v_readiness->'issues'
 )::text,'UTF8')),'hex');
 insert into public.hr_contract_reconciliation_final_dispositions(
   organization_id,case_id,evidence_id,original_start,proposed_start,
   disposition,decided_by,decision_note,reviewed_actions,outstanding_issues,
   evidence_sha256,disposition_sha256)
 values(p_org,p_case,p_evidence,v_case.old_start,v_case.proposed_start,
   'PRESERVE_ORIGINAL_DATE',p_actor,btrim(p_note),
   v_readiness->'actions',v_readiness->'issues',
   v_evidence.evidence_sha256,v_digest) returning id into v_id;
 update public.hr_contract_reconciliation_cases
  set status='DOCUMENTED_EXCEPTION',resolved_by=p_actor,resolved_at=now(),
    resolution_note=btrim(p_note)
 where organization_id=p_org and id=p_case and status='OPEN';
 if not found then raise exception 'HR_RECON_FINAL_STATE_CONFLICT' using errcode='23514';end if;
 insert into public.hr_employee_contract_activity(
  organization_id,contract_id,actor_id,action,detail)
 values(p_org,v_case.contract_id,p_actor,'RECONCILIATION_EXCEPTION_DOCUMENTED',
  jsonb_build_object('caseId',p_case,'evidenceId',p_evidence,
  'dispositionId',v_id,'dispositionSha256',v_digest,
  'originalStart',v_case.old_start,'proposedStart',v_case.proposed_start,
  'originalDatePreserved',true,'legalCertificationProvided',false));
 return jsonb_build_object('status','DOCUMENTED_EXCEPTION','caseId',p_case,
  'dispositionId',v_id,'originalDatePreserved',true,
  'legalCertificationProvided',false);
end $$;
revoke all on function public.hr_document_contract_reconciliation_exception(
 uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.hr_document_contract_reconciliation_exception(
 uuid,uuid,uuid,uuid,text) to service_role;
