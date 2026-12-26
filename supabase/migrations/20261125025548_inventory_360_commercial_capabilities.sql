begin;

-- Catalog entries are dormant. No purchase, price, subscription, entitlement or seat is created.
insert into public.commercial_modules(key,product,kind,flow,seat_based,entitlement_keys,active,catalog_version)
values
  ('inventory_assets','company','module','commercial-v1',true,array['inventory_assets'],false,'commercial-2026-11-03'),
  ('inventory_operations','company','module','commercial-v1',true,array['inventory_operations'],false,'commercial-2026-11-03')
on conflict (key) do nothing;

create function codezero_private.inventory_module_access(p_org uuid,p_scope text)
returns boolean language sql stable security definer set search_path='' as $$
  select coalesce(p_scope in ('assets','operations') and exists (
    select 1 from public.organizations o
    join public.organization_memberships m on m.organization_id=o.id and m.user_id=auth.uid() and m.active
    where o.id=p_org and o.active and (
      exists (select 1 from public.platform_internal_organizations i where i.organization_id=o.id
        and i.platform_owner_id=m.user_id and i.enabled and m.role='owner')
      or (exists (select 1 from public.organization_module_entitlements e where e.organization_id=o.id
        and e.entitlement_key='inventory_'||p_scope and e.active and e.valid_until>now() and e.seat_limit>0)
        and exists (select 1 from public.organization_module_seats s where s.organization_id=o.id
          and s.entitlement_key='inventory_'||p_scope and s.user_id=m.user_id))
    )
  ),false);
$$;
create function public.inventory_module_access(p_org uuid,p_scope text)
returns boolean language sql stable security invoker set search_path='' as $$
  select codezero_private.inventory_module_access(p_org,p_scope);
$$;
revoke all on function public.inventory_module_access(uuid,text),
  codezero_private.inventory_module_access(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.inventory_module_access(uuid,text),
  codezero_private.inventory_module_access(uuid,text) to authenticated;

commit;
