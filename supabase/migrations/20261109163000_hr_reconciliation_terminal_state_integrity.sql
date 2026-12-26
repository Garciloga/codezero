-- Enforce terminal reconciliation invariants at the row boundary, even for
-- privileged direct writes. A RESOLVED case means the original start really
-- changed; a REJECTED case means it did not and has no owner-approved
-- compensation. DOCUMENTED_EXCEPTION retains its separate signed evidence.
create or replace function codezero_private.hr_recon_protect_history()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
 v_id uuid;
 v_contract_start date;
 v_initial_effective date;
 v_employment_hire date;
 v_role text;
 v_active boolean;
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
 select m.role,m.active into v_role,v_active
 from public.organization_memberships m
 where m.organization_id=new.organization_id and m.user_id=new.resolved_by;
 if not coalesce(v_active,false) or v_role not in ('owner','admin') then
  raise exception 'HR_RECON_RESOLVER_NOT_AUTHORIZED' using errcode='42501';
 end if;
 select c.started_on into v_contract_start
 from public.hr_employee_contracts c
 where c.organization_id=new.organization_id and c.id=new.contract_id
   and c.user_id=new.employee_user_id for share;
 if not found then
  raise exception 'HR_RECON_CONTRACT_MISSING_AT_CLOSE' using errcode='23514';
 end if;
 if new.status='RESOLVED' then
  select v.effective_date into v_initial_effective
  from public.hr_employee_contract_versions v
  where v.organization_id=new.organization_id and v.contract_id=new.contract_id
    and v.version_no=1 and v.change_type='INITIAL';
  if v_contract_start is distinct from new.proposed_start
   or v_initial_effective is distinct from new.proposed_start then
    raise exception 'HR_RECON_RESOLVED_DATE_NOT_APPLIED' using errcode='23514';
  end if;
  select e.hired_on into v_employment_hire
  from public.tt_employees e
  where e.organization_id=new.organization_id and e.user_id=new.employee_user_id;
  if found and v_employment_hire is distinct from new.proposed_start then
    raise exception 'HR_RECON_RESOLVED_EMPLOYEE_DATE_MISMATCH' using errcode='23514';
  end if;
  if exists(select 1 from public.hr_contract_compensation_proposals p
   join public.hr_contract_compensation_authorizations a
    on a.organization_id=p.organization_id and a.proposal_id=p.id
      and a.decision='APPROVE'
   where p.organization_id=new.organization_id and p.case_id=new.id) then
    raise exception 'HR_RECON_APPROVED_COMPENSATION_REQUIRES_DISPOSITION'
      using errcode='23514';
  end if;
 else
  if v_contract_start is distinct from new.old_start then
   raise exception 'HR_RECON_ORIGINAL_DATE_MUST_BE_PRESERVED' using errcode='23514';
  end if;
 end if;
 if new.status='REJECTED' and
   exists(select 1 from public.hr_contract_compensation_proposals p
    join public.hr_contract_compensation_authorizations a
      on a.organization_id=p.organization_id and a.proposal_id=p.id
      and a.decision='APPROVE'
    where p.organization_id=new.organization_id and p.case_id=new.id) then
  raise exception 'HR_RECON_APPROVED_COMPENSATION_REQUIRES_DISPOSITION'
    using errcode='23514';
 end if;
 if new.status='DOCUMENTED_EXCEPTION' then
  if new.resolved_by=new.requested_by or v_role<>'owner' then
   raise exception 'HR_RECON_EXCEPTION_INDEPENDENT_OWNER_REQUIRED'
     using errcode='42501';
  end if;
  select d.id into v_id from public.hr_contract_reconciliation_final_dispositions d
  where d.organization_id=new.organization_id and d.case_id=new.id
    and d.decided_by=new.resolved_by and
    d.decision_note=new.resolution_note and
    d.original_start=new.old_start and d.proposed_start=new.proposed_start
    and d.disposition='PRESERVE_ORIGINAL_DATE';
  if v_id is null then
    raise exception 'HR_RECON_EXCEPTION_DISPOSITION_REQUIRED' using errcode='23514';
  end if;
 end if;
 return new;
end $$;
revoke all on function codezero_private.hr_recon_protect_history()
 from public,anon,authenticated;
