begin;

-- Append the brand to the existing response while retaining its authorization.
drop function public.service360_portal_cases();
drop function codezero_private.service360_portal_cases();

create function codezero_private.service360_portal_cases()
returns table (ticket_id uuid, organization_name text, status text, created_at timestamptz, brand_name text)
language sql stable security definer set search_path = '' as $$
  select t.id, o.name, t.status, t.created_at, b.name
  from codezero_private.service360_portal_access a
  join auth.users u on u.id = a.user_id and u.email_confirmed_at is not null
  join public.service360_customers c on (c.organization_id, c.id) = (a.organization_id, a.customer_id)
    and c.email = lower(u.email)
  join public.organizations o on o.id = a.organization_id and o.active
  join public.service360_customer_tickets x on (x.organization_id, x.customer_id) = (a.organization_id, a.customer_id)
  join public.service360_tickets t on (t.organization_id, t.id) = (x.organization_id, x.ticket_id)
  left join public.service360_brands b on (b.organization_id, b.id) = (t.organization_id, t.brand_id)
  where a.user_id = auth.uid() and exists (
    select 1 from public.organization_module_entitlements e
    where e.organization_id = a.organization_id and e.entitlement_key = 'service_360'
      and e.active and e.valid_until > statement_timestamp()
  ) and not exists (
    select 1 from public.platform_internal_organizations i
    where i.organization_id = a.organization_id and i.internal_key = 'garciloga_platform'
  )
  order by t.created_at desc, t.organization_id, t.id
  limit 50
$$;

create function public.service360_portal_cases()
returns table (ticket_id uuid, organization_name text, status text, created_at timestamptz, brand_name text)
language sql stable security invoker set search_path = '' as $$
  select * from codezero_private.service360_portal_cases()
$$;

revoke all on function codezero_private.service360_portal_cases(), public.service360_portal_cases()
  from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_portal_cases(), public.service360_portal_cases()
  to authenticated;

commit;
