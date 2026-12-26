-- System clearing is a closed, non-accruing counterparty bucket for
-- balanced leave journals, not a vacation entitlement before hire.
-- Ordinary buckets remain strictly subject to the contract start.
create or replace function codezero_private.hr_guard_leave_bucket_start()
returns trigger language plpgsql set search_path='' as $$
declare first_hire date;
begin
 if new.cycle_label='__SYSTEM_CLEARING__' then
   if new.is_closed is distinct from true
      or new.effective_from is distinct from date '2000-01-01'
      or new.expires_at is not null
      or new.granted_units<>0 or new.used_units<>0
      or new.pending_reserved_units<>0 or new.forfeited_units<>0 then
     raise exception 'LEAVE_SYSTEM_CLEARING_SHAPE_INVALID' using errcode='23514';
   end if;
   return new;
 end if;
 select coalesce((
   select min(c.started_on) from public.hr_employee_contracts c
   where c.organization_id=new.tenant_id
      and (c.user_id=e.user_id or c.tt_employee_id=e.id)
      and c.contract_status<>'DRAFT'
 ),e.hired_on) into first_hire
 from public.tt_employees e
 where e.organization_id=new.tenant_id and e.id=new.employee_id;
 if first_hire is not null and new.effective_from<first_hire then
   raise exception 'LEAVE_BUCKET_BEFORE_CONTRACT_START' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function codezero_private.hr_guard_leave_bucket_start()
 from public,anon,authenticated;
