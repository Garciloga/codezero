-- Contract integrity controls, beyond the form/API checks.
-- Concurrent inserts with overlapping employment windows are rejected in PostgreSQL.
create or replace function codezero_private.hr_contract_no_overlap()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(
    'hr-contracts:'||new.organization_id::text||':'||new.user_id::text,0));
  if exists(
    select 1 from public.hr_employee_contracts c
    where c.organization_id=new.organization_id
      and c.user_id=new.user_id
      and c.id<>new.id
      and c.started_on<=coalesce(new.ended_on,'infinity'::date)
      and coalesce(c.ended_on,'infinity'::date)>=new.started_on
  ) then
    raise exception 'HR_CONTRACT_OVERLAPPING_PERIOD' using errcode='23514';
  end if;
  return new;
end $$;

drop trigger if exists hr_contract_no_overlap_trigger on public.hr_employee_contracts;
create trigger hr_contract_no_overlap_trigger
before insert or update of organization_id,user_id,started_on,ended_on
on public.hr_employee_contracts
for each row execute function codezero_private.hr_contract_no_overlap();
revoke all on function codezero_private.hr_contract_no_overlap() from public,anon,authenticated;

-- The first version MUST represent the first contract day. Later versions
-- can represent promotions/condition changes only within the contract.
create or replace function codezero_private.hr_contract_version_validity()
returns trigger language plpgsql security invoker set search_path='' as $$
declare first_start date;last_end date;
begin
 select started_on,ended_on into first_start,last_end
 from public.hr_employee_contracts c
 where c.id=new.contract_id and c.organization_id=new.organization_id;
 if not found then raise exception 'HR_CONTRACT_VERSION_PARENT_MISSING' using errcode='23503';end if;
 if new.effective_date<first_start or (last_end is not null and new.effective_date>last_end)
 then raise exception 'HR_CONTRACT_VERSION_OUTSIDE_PERIOD' using errcode='23514';end if;
 if new.version_no=1 and (new.change_type<>'INITIAL' or new.effective_date<>first_start)
 then raise exception 'HR_INITIAL_VERSION_START_MISMATCH' using errcode='23514';end if;
 if new.version_no>1 and new.change_type='INITIAL'
 then raise exception 'HR_INITIAL_VERSION_ONLY_ONCE' using errcode='23514';end if;
 return new;
end $$;

drop trigger if exists hr_contract_version_validity_trigger on public.hr_employee_contract_versions;
create trigger hr_contract_version_validity_trigger
before insert or update of version_no,effective_date,change_type,contract_id,organization_id
on public.hr_employee_contract_versions
for each row execute function codezero_private.hr_contract_version_validity();
revoke all on function codezero_private.hr_contract_version_validity() from public,anon,authenticated;
