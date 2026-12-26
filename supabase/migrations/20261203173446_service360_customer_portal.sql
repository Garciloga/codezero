begin;

create table codezero_private.service360_portal_access (
  organization_id uuid not null,
  customer_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (organization_id, customer_id),
  foreign key (organization_id, customer_id)
    references public.service360_customers(organization_id, id) on delete cascade
);
create index service360_portal_access_user_idx on codezero_private.service360_portal_access(user_id);
alter table codezero_private.service360_portal_access enable row level security;
revoke all on codezero_private.service360_portal_access from public, anon, authenticated, service_role;

create function codezero_private.service360_set_portal_access(p_org uuid, p_customer uuid, p_revision integer, p_enable boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  customer public.service360_customers;
  verified_user uuid;
begin
  if not codezero_private.service360_can(p_org, 'supervise') then
    raise insufficient_privilege;
  end if;
  if p_enable is null or p_revision is null then return 'invalid'; end if;
  select * into customer from public.service360_customers
    where (organization_id, id, revision) = (p_org, p_customer, p_revision) for update;
  if not found then return 'conflict'; end if;

  if p_enable then
    select case when count(*) = 1 then (array_agg(u.id))[1] end into verified_user
      from auth.users u
      where lower(u.email) = customer.email and u.email_confirmed_at is not null;
    if verified_user is null then return 'invalid'; end if;
    insert into codezero_private.service360_portal_access (organization_id, customer_id, user_id)
      values (p_org, p_customer, verified_user)
      on conflict (organization_id, customer_id) do update set user_id = excluded.user_id
      where service360_portal_access.user_id is distinct from excluded.user_id;
  else
    delete from codezero_private.service360_portal_access
      where (organization_id, customer_id) = (p_org, p_customer);
  end if;
  if found then
    insert into public.service360_audit (organization_id, entity, entity_id, action, actor_id, changes)
      values (p_org, 'service360_portal_access', p_customer::text,
        case when p_enable then 'UPDATE' else 'DELETE' end, auth.uid(), jsonb_build_object('enabled', p_enable));
  end if;
  return 'saved';
end
$$;

create function codezero_private.service360_portal_cases()
returns table (ticket_id uuid, organization_name text, status text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, o.name, t.status, t.created_at
  from codezero_private.service360_portal_access a
  join auth.users u on u.id = a.user_id and u.email_confirmed_at is not null
  join public.service360_customers c on (c.organization_id, c.id) = (a.organization_id, a.customer_id)
    and c.email = lower(u.email)
  join public.organizations o on o.id = a.organization_id and o.active
  join public.service360_customer_tickets x on (x.organization_id, x.customer_id) = (a.organization_id, a.customer_id)
  join public.service360_tickets t on (t.organization_id, t.id) = (x.organization_id, x.ticket_id)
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

create function public.service360_set_portal_access(p_org uuid, p_customer uuid, p_revision integer, p_enable boolean)
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_set_portal_access(p_org, p_customer, p_revision, p_enable)
$$;

create function public.service360_portal_cases()
returns table (ticket_id uuid, organization_name text, status text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select * from codezero_private.service360_portal_cases()
$$;

revoke all on function codezero_private.service360_set_portal_access(uuid,uuid,integer,boolean),
  codezero_private.service360_portal_cases(), public.service360_set_portal_access(uuid,uuid,integer,boolean),
  public.service360_portal_cases() from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_set_portal_access(uuid,uuid,integer,boolean),
  codezero_private.service360_portal_cases(), public.service360_set_portal_access(uuid,uuid,integer,boolean),
  public.service360_portal_cases() to authenticated;

commit;
