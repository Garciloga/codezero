-- Screening Background is licensed PER AUTHORIZED OPERATOR (never per candidate).
-- screening_is_admin stays a plain owner/admin check because other modules use it (#747 plan checkout).
-- Licensing is layered on top: the caller must also hold the 'screening' entitlement (plan catalog,
-- per seat when the entitlement has a seat limit).
--   * Reads: RESTRICTIVE RLS policies on every Screening table.
--   * Writes: triggers block any signed-in caller without the license. Candidate consent (anonymous
--     bearer token) and service-role jobs (retention sweep) have no auth.uid() and are not affected.
begin;

-- Restore the plain owner/admin definition (environments that applied an earlier #746 draft, e.g. QA,
-- had the license folded into it, which blocked #747 plan checkout for orgs without Screening).
create or replace function codezero_private.screening_is_admin(p_org uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.organization_memberships m
   where m.organization_id=p_org and m.user_id=(select auth.uid())
   and m.active and m.role in ('owner','admin'))
   and codezero_private.departure_access_allowed(p_org)
$$;

create or replace function codezero_private.screening_operator_licensed(p_org uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select codezero_private.org_module_access(p_org, (select auth.uid()), 'screening')
$$;
revoke all on function codezero_private.screening_operator_licensed(uuid) from public, anon;
grant execute on function codezero_private.screening_operator_licensed(uuid) to authenticated;

do $$ declare t text; begin
 foreach t in array array['screening_cases','screening_checks','screening_audit_events','screening_evidence_files'] loop
  if to_regclass('public.'||t) is not null then
   execute format('drop policy if exists %I on public.%I', t||'_operator_license', t);
   execute format('create policy %I on public.%I as restrictive for select to authenticated using (codezero_private.screening_operator_licensed(organization_id))', t||'_operator_license', t);
  end if;
 end loop;
end $$;

create or replace function codezero_private.screening_operator_write_guard()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (select auth.uid()) is not null
    and not codezero_private.screening_operator_licensed(coalesce(new.organization_id, old.organization_id)) then
   raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 return coalesce(new, old);
end $$;
revoke all on function codezero_private.screening_operator_write_guard() from public, anon, authenticated;

do $$ declare t text; begin
 foreach t in array array['screening_cases','screening_checks','screening_evidence_files'] loop
  if to_regclass('public.'||t) is not null then
   execute format('drop trigger if exists screening_operator_write_guard on public.%I', t);
   execute format('create trigger screening_operator_write_guard before insert or update on public.%I for each row execute function codezero_private.screening_operator_write_guard()', t);
  end if;
 end loop;
end $$;
commit;
