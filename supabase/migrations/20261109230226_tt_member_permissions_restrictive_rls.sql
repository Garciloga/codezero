-- Enforce the per-employee Time Tracking grant at the Data API / RLS boundary.
-- This protects direct browser Supabase reads/writes as well as API-route calls.
begin;

create or replace function codezero_private.tt_member_module_allowed(
  p_org uuid,p_mutating boolean
) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select 1
    from public.organization_memberships m
    join public.organizations o on o.id=m.organization_id and o.active
    left join public.organization_member_module_permissions g
      on g.organization_id=m.organization_id
      and g.user_id=m.user_id and g.module='time_tracking'
    where m.organization_id=p_org
      and m.user_id=(select auth.uid()) and m.active
      and (
        m.role in ('owner','admin')
        or (coalesce(g.can_view,true)
          and (not coalesce(p_mutating,false) or coalesce(g.can_edit,true)))
      )
  )
$$;
revoke all on function codezero_private.tt_member_module_allowed(uuid,boolean)
  from public,anon;
grant execute on function codezero_private.tt_member_module_allowed(uuid,boolean)
  to authenticated;

-- Restrictive policies AND with existing RLS policies, never replacing role-
-- and employee-scope checks. An existing permissive policy remains required.
-- Every Time Tracking table currently has organization_id except tt_holidays.
do $$
declare v_table text;
begin
  for v_table in
    select c.relname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p')
      and c.relname like 'tt\_%' escape '\'
      and c.relrowsecurity
      and exists (
        select 1 from pg_catalog.pg_attribute a
        where a.attrelid=c.oid and a.attname='organization_id'
          and a.attnum>0 and not a.attisdropped
      )
  loop
    execute format(
      'create policy %I on public.%I as restrictive for select to authenticated using (codezero_private.tt_member_module_allowed(organization_id,false))',
      v_table||'_module_view_guard',v_table);
    execute format(
      'create policy %I on public.%I as restrictive for insert to authenticated with check (codezero_private.tt_member_module_allowed(organization_id,true))',
      v_table||'_module_insert_guard',v_table);
    execute format(
      'create policy %I on public.%I as restrictive for update to authenticated using (codezero_private.tt_member_module_allowed(organization_id,true)) with check (codezero_private.tt_member_module_allowed(organization_id,true))',
      v_table||'_module_update_guard',v_table);
    execute format(
      'create policy %I on public.%I as restrictive for delete to authenticated using (codezero_private.tt_member_module_allowed(organization_id,true))',
      v_table||'_module_delete_guard',v_table);
  end loop;
end
$$;

-- Holidays inherit organization ownership through the calendar FK.
create policy tt_holidays_module_view_guard on public.tt_holidays
  as restrictive for select to authenticated
  using (exists(select 1 from public.tt_holiday_calendars cal
    where cal.id=calendar_id
      and codezero_private.tt_member_module_allowed(cal.organization_id,false)));
create policy tt_holidays_module_insert_guard on public.tt_holidays
  as restrictive for insert to authenticated
  with check (exists(select 1 from public.tt_holiday_calendars cal
    where cal.id=calendar_id
      and codezero_private.tt_member_module_allowed(cal.organization_id,true)));
create policy tt_holidays_module_update_guard on public.tt_holidays
  as restrictive for update to authenticated
  using (exists(select 1 from public.tt_holiday_calendars cal
    where cal.id=calendar_id
      and codezero_private.tt_member_module_allowed(cal.organization_id,true)))
  with check (exists(select 1 from public.tt_holiday_calendars cal
    where cal.id=calendar_id
      and codezero_private.tt_member_module_allowed(cal.organization_id,true)));
create policy tt_holidays_module_delete_guard on public.tt_holidays
  as restrictive for delete to authenticated
  using (exists(select 1 from public.tt_holiday_calendars cal
    where cal.id=calendar_id
      and codezero_private.tt_member_module_allowed(cal.organization_id,true)));


-- Time Off remains independent: tt_my_context must still resolve the caller's
-- own employee ID when Time Tracking is not viewable. The original invoker
-- subquery would be hidden by the new tt_employees SELECT RLS restriction.
create or replace function codezero_private.tt_my_employee_id(p_org uuid)
returns uuid language sql stable security definer set search_path='' as $$
 select e.id
 from public.tt_employees e
 join public.organization_memberships m
   on m.organization_id=e.organization_id and m.user_id=e.user_id and m.active
 where e.organization_id=p_org and e.user_id=(select auth.uid()) and e.active
   and codezero_private.tt_is_member(p_org)
 limit 1
$$;
revoke all on function codezero_private.tt_my_employee_id(uuid) from public,anon;
grant execute on function codezero_private.tt_my_employee_id(uuid) to authenticated;

create or replace function public.tt_my_context(p_org uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
  'role',codezero_private.tt_role(p_org,(select auth.uid())),
  'employee_id',codezero_private.tt_my_employee_id(p_org)
 )
$$;
revoke all on function public.tt_my_context(uuid) from public,anon;
grant execute on function public.tt_my_context(uuid) to authenticated;


commit;
