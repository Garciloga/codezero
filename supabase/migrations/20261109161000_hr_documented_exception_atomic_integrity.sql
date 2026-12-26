-- Prevent bypassing final disposition by directly updating case.status.
-- A documented exception is valid only with a matching immutable decision.
create or replace function codezero_private.hr_recon_protect_history()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
 v_id uuid;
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
 if new.status='DOCUMENTED_EXCEPTION' then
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

-- Conversely, a privileged direct insertion into the decision table without
-- closing its case must fail at COMMIT. The RPC inserts then closes atomically.
create or replace function codezero_private.hr_recon_final_case_committed()
returns trigger language plpgsql security invoker set search_path='' as $$
declare v_state text;
begin
 select c.status into v_state from public.hr_contract_reconciliation_cases c
 where c.organization_id=new.organization_id and c.id=new.case_id;
 if v_state is distinct from 'DOCUMENTED_EXCEPTION' then
  raise exception 'HR_RECON_FINAL_CASE_NOT_CLOSED' using errcode='23514';
 end if;
 return null;
end $$;
create constraint trigger hr_recon_final_case_must_close
 after insert on public.hr_contract_reconciliation_final_dispositions
 deferrable initially deferred
 for each row execute function codezero_private.hr_recon_final_case_committed();
revoke all on function codezero_private.hr_recon_final_case_committed()
 from public,anon,authenticated;
