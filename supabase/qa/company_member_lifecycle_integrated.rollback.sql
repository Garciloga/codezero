-- Disable GARCILOGA_EMPLOYEE_LIFECYCLE_ENABLED and the sandbox route first.
-- Restore exact pre-migration SQL. Retain last_activated_at and audit rows so
-- administrative evidence is not destroyed. Execute as migration owner only.
begin;
drop trigger if exists company_reactivation_access_reset on public.organization_memberships;
do $restore$ declare saved record; begin
 if to_regclass('codezero_private.company_lifecycle_function_preimages') is null then
  raise exception 'LIFECYCLE_PREIMAGES_REQUIRED';
 end if;
 for saved in select * from codezero_private.company_lifecycle_function_preimages
 order by case signature
  when 'codezero_private.company_member_access_allowed(uuid,uuid)' then 3
  when 'codezero_private.reset_company_reactivation_access()' then 2 else 1 end
 loop
  if saved.definition is null then execute 'drop function if exists '||saved.signature;
  else execute saved.definition;end if;
 end loop;
end $restore$;
commit;
