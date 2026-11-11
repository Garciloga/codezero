create index organizations_crm_page_idx on public.organizations(name,id);

create function public.crm_company_page(p_page bigint default 1)
returns jsonb language sql stable security invoker
set search_path=pg_catalog,public
as $$
 with totals as (select count(*) as total from public.organizations),
 bounds as (select total,greatest(1,least(coalesce(p_page,1),greatest(1,(total+49)/50))) as page from totals),
 rows as (
  select id,name,active,created_at from public.organizations
  order by name,id limit 50 offset (select (page-1)*50 from bounds)
 )
 select jsonb_build_object('total',total,'page',page,'rows',
  coalesce((select jsonb_agg(to_jsonb(r) order by r.name,r.id) from rows r),'[]'::jsonb))
 from bounds;
$$;
revoke all on function public.crm_company_page(bigint) from public,anon,authenticated;
grant execute on function public.crm_company_page(bigint) to service_role;
