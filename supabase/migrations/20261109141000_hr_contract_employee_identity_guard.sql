-- Defence in depth: the linked attendance employee must represent
-- the same user and tenant as the HR contract, never another staff member.
create or replace function codezero_private.hr_contract_employee_identity_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.tt_employee_id is not null and not exists(
   select 1 from public.tt_employees e
   where e.organization_id=new.organization_id
     and e.id=new.tt_employee_id and e.user_id=new.user_id
 ) then
  raise exception 'HR_CONTRACT_ATTENDANCE_EMPLOYEE_MISMATCH' using errcode='23514';
 end if;
 return new;
end $$;
drop trigger if exists hr_contract_attendance_employee_identity
 on public.hr_employee_contracts;
create trigger hr_contract_attendance_employee_identity
 before insert or update of organization_id,user_id,tt_employee_id
 on public.hr_employee_contracts
 for each row execute function codezero_private.hr_contract_employee_identity_guard();
revoke all on function codezero_private.hr_contract_employee_identity_guard()
 from public,anon,authenticated;
