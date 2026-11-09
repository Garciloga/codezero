-- Each finding in a protected reconciliation case requires an explicit,
-- scoped, append-only administrative review. This workflow NEVER posts
-- compensating ledger entries or edits signed attendance records.
create table public.hr_contract_reconciliation_action_reviews(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 evidence_id uuid not null,
 action_code text not null check(action_code ~ '^[A-Z_]{5,80}$'),
 decision text not null check(decision in ('VERIFIED','ADJUSTMENT_REQUIRED','NOT_APPLICABLE')),
 note text not null check(length(btrim(note)) between 10 and 500),
 reviewed_by uuid not null references auth.users(id),
 reviewed_at timestamptz not null default now(),
 note_sha256 text not null check(note_sha256 ~ '^[a-f0-9]{64}$'),
 constraint hr_review_case_owner_fk foreign key(organization_id,case_id)
  references public.hr_contract_reconciliation_cases(organization_id,id),
 constraint hr_review_evidence_fk foreign key(evidence_id)
  references public.hr_contract_reconciliation_evidence(id),
 unique(organization_id,case_id,evidence_id,action_code,decision,reviewed_by,note_sha256)
);
create index hr_recon_action_reviews_idx
 on public.hr_contract_reconciliation_action_reviews(organization_id,case_id,reviewed_at desc);

alter table public.hr_contract_reconciliation_action_reviews enable row level security;
revoke all on public.hr_contract_reconciliation_action_reviews from public,anon,authenticated;
grant select,insert on public.hr_contract_reconciliation_action_reviews to service_role;

create or replace function codezero_private.hr_action_review_immutable()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 raise exception 'HR_RECON_REVIEW_IMMUTABLE' using errcode='23514';
end $$;
create trigger hr_action_review_immutable before update or delete
 on public.hr_contract_reconciliation_action_reviews for each row
 execute function codezero_private.hr_action_review_immutable();
create trigger hr_action_review_no_truncate before truncate
 on public.hr_contract_reconciliation_action_reviews for each statement
 execute function codezero_private.hr_action_review_immutable();
revoke all on function codezero_private.hr_action_review_immutable()
 from public,anon,authenticated;

alter table public.hr_employee_contract_activity
 drop constraint hr_employee_contract_activity_action_check;
alter table public.hr_employee_contract_activity
 add constraint hr_employee_contract_activity_action_check
 check(action in ('CREATED','PROMOTED','CONDITIONS_UPDATED','DOCUMENT_UPLOADED',
   'START_DATE_CORRECTION_REQUESTED','RECONCILIATION_APPLIED',
   'RECONCILIATION_REJECTED','RECONCILIATION_EVIDENCE_CAPTURED',
   'RECONCILIATION_ACTION_REVIEWED'));

create or replace function public.hr_review_contract_reconciliation_action(
 p_org uuid,p_case uuid,p_evidence uuid,p_actor uuid,
 p_action_code text,p_decision text,p_note text
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 v_role text;v_active boolean;
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_evidence public.hr_contract_reconciliation_evidence%rowtype;
 v_latest_evidence uuid;
 v_note_hash text;
 v_id uuid;
 v_new boolean:=false;
begin
 if p_org is null or p_case is null or p_evidence is null or p_actor is null or
    p_action_code is null or p_action_code !~ '^[A-Z_]{5,80}$' or
    p_decision is null or p_decision not in ('VERIFIED','ADJUSTMENT_REQUIRED','NOT_APPLICABLE') or
    length(btrim(coalesce(p_note,''))) not between 10 and 500 then
   raise exception 'HR_RECON_REVIEW_ARGS_INVALID' using errcode='23514';
 end if;
 select m.role,m.active into v_role,v_active
 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor;
 if not coalesce(v_active,false) or v_role not in ('owner','admin') then
   raise exception 'HR_CONTRACT_ADMIN_REQUIRED' using errcode='42501';
 end if;
 select * into v_case from public.hr_contract_reconciliation_cases c
 where c.organization_id=p_org and c.id=p_case for update;
 if not found then raise exception 'HR_RECON_NOT_FOUND' using errcode='22023';end if;
 if v_case.status<>'OPEN' then
   return jsonb_build_object('status','ALREADY_CLOSED','caseId',p_case);
 end if;

 select e.id into v_latest_evidence
 from public.hr_contract_reconciliation_evidence e
 where e.organization_id=p_org and e.case_id=p_case
 order by e.captured_at desc,e.id desc limit 1;
 if v_latest_evidence is null then
   return jsonb_build_object('status','EVIDENCE_REQUIRED','caseId',p_case);
 end if;
 if v_latest_evidence<>p_evidence then
   return jsonb_build_object('status','STALE_EVIDENCE','caseId',p_case);
 end if;
 select * into v_evidence from public.hr_contract_reconciliation_evidence e
 where e.organization_id=p_org and e.case_id=p_case and e.id=p_evidence;
 if not found or v_evidence.contract_id<>v_case.contract_id then
   raise exception 'HR_RECON_REVIEW_SCOPE_INVALID' using errcode='42501';end if;
 if not exists(select 1 from jsonb_array_elements(
   coalesce(v_evidence.snapshot->'recommendedActions','[]'::jsonb)) a
   where a->>'code'=p_action_code) then
   raise exception 'HR_RECON_ACTION_NOT_IN_SNAPSHOT' using errcode='23514';
 end if;
 v_note_hash:=encode(sha256(convert_to(btrim(p_note),'UTF8')),'hex');
 insert into public.hr_contract_reconciliation_action_reviews(
  organization_id,case_id,evidence_id,action_code,decision,note,
  reviewed_by,note_sha256)
 values(p_org,p_case,p_evidence,p_action_code,p_decision,btrim(p_note),
  p_actor,v_note_hash)
 on conflict(organization_id,case_id,evidence_id,action_code,decision,reviewed_by,note_sha256)
  do nothing returning id into v_id;
 if v_id is not null then v_new:=true;end if;
 if v_id is null then
   select r.id into v_id from public.hr_contract_reconciliation_action_reviews r
   where r.organization_id=p_org and r.case_id=p_case and
     r.evidence_id=p_evidence and r.action_code=p_action_code and
     r.decision=p_decision and r.reviewed_by=p_actor and r.note_sha256=v_note_hash;
 end if;
 if v_id is null then raise exception 'HR_RECON_REVIEW_WRITE_FAILED' using errcode='23514';end if;
 if v_new then
   insert into public.hr_employee_contract_activity(
     organization_id,contract_id,actor_id,action,detail)
   values(p_org,v_case.contract_id,p_actor,'RECONCILIATION_ACTION_REVIEWED',
     jsonb_build_object('caseId',p_case,'evidenceId',p_evidence,
       'actionCode',p_action_code,'decision',p_decision,'reviewId',v_id,
       'noteSha256',v_note_hash));
 end if;
 return jsonb_build_object('status',case when v_new then 'RECORDED' else 'EXISTING' end,
    'caseId',p_case,'reviewId',v_id,'actionCode',p_action_code,'decision',p_decision,
    'evidenceId',p_evidence);
end $$;
revoke all on function public.hr_review_contract_reconciliation_action(uuid,uuid,uuid,uuid,text,text,text)
 from public,anon,authenticated;
grant execute on function public.hr_review_contract_reconciliation_action(uuid,uuid,uuid,uuid,text,text,text)
 to service_role;
