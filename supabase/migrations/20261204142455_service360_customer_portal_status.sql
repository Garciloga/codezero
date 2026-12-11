begin;

create function codezero_private.service360_customer_portal_active(p_org uuid,p_customer uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select codezero_private.service360_can(p_org,'supervise') and exists(
    select 1 from codezero_private.service360_portal_access a
    join public.service360_customers c on (c.organization_id,c.id)=(a.organization_id,a.customer_id)
    join auth.users u on u.id=a.user_id and u.email_confirmed_at is not null and c.email=lower(u.email)
    where (a.organization_id,a.customer_id)=(p_org,p_customer)
  )
$$;

create function public.service360_customer_portal_active(p_org uuid,p_customer uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select codezero_private.service360_customer_portal_active(p_org,p_customer)
$$;
revoke all on function codezero_private.service360_customer_portal_active(uuid,uuid),
  public.service360_customer_portal_active(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_customer_portal_active(uuid,uuid),
  public.service360_customer_portal_active(uuid,uuid) to authenticated;

commit;
