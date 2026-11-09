-- Defense-in-depth for append-only historical reconciliation reviews.
-- Prevents direct service-role inserts that would misattribute a reviewer,
-- reuse stale evidence, or certify a date that has already changed.
create or replace function codezero_private.hr_validate_reconciliation_action_review()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_evidence public.hr_contract_reconciliation_evidence%rowtype;
 v_current_start date;
 v_latest_evidence uuid;
 v_role text;
 v_active boolean;
 v_note_hash text;
begin
 if new.organization_id is null or new.case_id is null or new.evidence_id is null
    or new.reviewed_by is null or new.action_code is null then
   raise exception 'HR_RECON_REVIEW_SCOPE_INVALID' using errcode='23514';
 end if;
 select m.role,m.active into v_role,v_active
 from public.organization_memberships m
 where m.organization_id=new.organization_id and m.user_id=new.reviewed_by;
 if not coalesce(v_active,false) or v_role not in ('owner','admin') then
   raise exception 'HR_RECON_REVIEW_ADMIN_REQUIRED' using errcode='42501';
 end if;
 select * into v_case from public.hr_contract_reconciliation_cases c
 where c.organization_id=new.organization_id and c.id=new.case_id for share;
 if not found or v_case.status<>'OPEN' then
   raise exception 'HR_RECON_REVIEW_CLOSED_OR_MISSING' using errcode='23514';
 end if;
 select c.started_on into v_current_start from public.hr_employee_contracts c
 where c.organization_id=new.organization_id and c.id=v_case.contract_id
 and c.user_id=v_case.employee_user_id for share;
 if not found or v_current_start is distinct from v_case.old_start then
   raise exception 'HR_RECON_REVIEW_CONTRACT_CHANGED' using errcode='23514';
 end if;
 select e.id into v_latest_evidence from public.hr_contract_reconciliation_evidence e
 where e.organization_id=new.organization_id and e.case_id=new.case_id
 order by e.captured_at desc,e.id desc limit 1;
 if v_latest_evidence is null or v_latest_evidence<>new.evidence_id then
   raise exception 'HR_RECON_REVIEW_EVIDENCE_STALE' using errcode='23514';
 end if;
 select * into v_evidence from public.hr_contract_reconciliation_evidence e
 where e.id=new.evidence_id and e.organization_id=new.organization_id
 and e.case_id=new.case_id;
 if not found or v_evidence.contract_id<>v_case.contract_id then
   raise exception 'HR_RECON_REVIEW_EVIDENCE_SCOPE_INVALID' using errcode='23514';
 end if;
 if not exists(select 1 from jsonb_array_elements(
   coalesce(v_evidence.snapshot->'recommendedActions','[]'::jsonb)) a
   where a->>'code'=new.action_code) then
   raise exception 'HR_RECON_REVIEW_ACTION_UNKNOWN' using errcode='23514';
 end if;
 v_note_hash:=encode(sha256(convert_to(btrim(new.note),'UTF8')),'hex');
 if new.note<>btrim(new.note) or new.note_sha256<>v_note_hash then
   raise exception 'HR_RECON_REVIEW_NOTE_HASH_MISMATCH' using errcode='23514';
 end if;
 return new;
end $$;
drop trigger if exists hr_action_review_validate_insert
 on public.hr_contract_reconciliation_action_reviews;
create trigger hr_action_review_validate_insert
 before insert on public.hr_contract_reconciliation_action_reviews
 for each row execute function codezero_private.hr_validate_reconciliation_action_review();
revoke all on function codezero_private.hr_validate_reconciliation_action_review()
 from public,anon,authenticated;
