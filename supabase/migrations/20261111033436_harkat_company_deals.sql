-- Match the first account in the legacy updated_at DESC, id DESC portfolio,
-- including archives. Restrict the projection to companies rendered this request.
create index crm_accounts_company_latest_idx
 on public.crm_accounts(organization_id,updated_at desc,id desc)
 where organization_id is not null;

create function public.crm_company_deals(p_organization_ids uuid[] default '{}')
returns jsonb language sql stable security invoker
set search_path=pg_catalog,public
as $$
 select coalesce(jsonb_agg(to_jsonb(deal) order by deal.organization_id),'[]'::jsonb)
 from (select distinct organization_id from unnest(p_organization_ids) as ids(organization_id)
       where organization_id is not null) organizations
 cross join lateral (
  select a.id,a.name,a.organization_id from public.crm_accounts a
  where a.organization_id=organizations.organization_id
  order by a.updated_at desc,a.id desc limit 1
 ) deal;
$$;
revoke all on function public.crm_company_deals(uuid[]) from public,anon,authenticated;
grant execute on function public.crm_company_deals(uuid[]) to service_role;
