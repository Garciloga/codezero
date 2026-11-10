-- Read-only platform CRM API. Keep tenant users denied, matching existing CRM grants.
-- Same NFD + combining-mark removal as filterCrmRows; no unaccent transliteration.
create function public.crm_search_fold(p_text text) returns text
language sql immutable strict parallel safe set search_path=pg_catalog
as $$ select lower(regexp_replace(normalize(p_text,NFD),U&'[\0300-\036f]','','g')) $$;
revoke all on function public.crm_search_fold(text) from public,anon,authenticated;
grant execute on function public.crm_search_fold(text) to service_role;

create index crm_accounts_page_order_idx on public.crm_accounts(updated_at desc,id desc);
-- Existing crm_contacts_account_idx and archive PK cover the correlated joins.

create function public.crm_account_page(
 p_query text default '',p_stage text default '',p_source text default '',
 p_segment text default '',p_archived boolean default false,p_page bigint default 1,
 p_selected uuid default null
) returns jsonb
language sql stable security invoker set search_path=pg_catalog,public
as $$
 with counts as (
  select count(*) filter(where x.account_id is null) as active_count,
   count(*) filter(where x.account_id is not null) as archived_count
  from public.crm_accounts a left join public.crm_outbound_account_archives x on x.account_id=a.id
 ), filtered as not materialized (
  select a.id,a.updated_at from public.crm_accounts a
  where exists(select 1 from public.crm_outbound_account_archives x where x.account_id=a.id)=coalesce(p_archived,false)
  and (coalesce(p_stage,'') not in ('lead','contacting','contacted','qualified','demo','proposal','negotiation','nurture','on_hold','won','lost') or a.stage=p_stage)
  and (coalesce(p_source,'')='' or a.source=p_source)
  and (coalesce(p_segment,'') not in ('prospectos','oportunidades','clientes','perdidos') or
   case when a.stage in ('lead','contacting','contacted','nurture') then 'prospectos'
    when a.stage in ('qualified','demo','proposal','negotiation','on_hold') then 'oportunidades'
    when a.stage='won' then 'clientes' else 'perdidos' end=p_segment)
  and (coalesce(p_query,'')='' or strpos(public.crm_search_fold(a.name),public.crm_search_fold(p_query))>0
   or exists(select 1 from public.crm_contacts c where c.account_id=a.id and
    (strpos(public.crm_search_fold(c.full_name),public.crm_search_fold(p_query))>0
     or strpos(public.crm_search_fold(c.email),public.crm_search_fold(p_query))>0
     or strpos(public.crm_search_fold(c.phone),public.crm_search_fold(p_query))>0)))
 ), paging as (
  select count(*) as total,least(greatest(coalesce(p_page,1),1),greatest(1,(count(*)+49)/50)) as page from filtered
 ), page_ids as (
  select f.id,f.updated_at from filtered f order by f.updated_at desc,f.id desc
  limit 50 offset (select (page-1)*50 from paging)
 ), details as (
  select a.id,a.name,a.stage,a.source,a.organization_id,a.expected_seats,a.expected_mxn_cents,
   a.next_step,a.next_step_at,a.lost_reason,a.updated_at,a.closed_at,
   coalesce((select jsonb_agg(jsonb_build_object('full_name',c.full_name,'email',c.email,'phone',c.phone))
    from public.crm_contacts c where c.account_id=a.id),'[]'::jsonb) as crm_contacts
  from public.crm_accounts a where a.id in (select id from page_ids) or a.id=p_selected
 )
 select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(d) order by d.updated_at desc,d.id desc)
   from details d join page_ids p on p.id=d.id),'[]'::jsonb),
  'selected',(select to_jsonb(d) from details d where d.id=p_selected),
  'total',paging.total,'page',paging.page,'active_count',counts.active_count,'archived_count',counts.archived_count,
  'archived_ids',coalesce((select jsonb_agg(x.account_id) from public.crm_outbound_account_archives x
   where x.account_id in (select id from page_ids) or x.account_id=p_selected),'[]'::jsonb))
 from paging cross join counts;
$$;
revoke all on function public.crm_account_page(text,text,text,text,boolean,bigint,uuid) from public,anon,authenticated;
grant execute on function public.crm_account_page(text,text,text,text,boolean,bigint,uuid) to service_role;
comment on function public.crm_account_page(text,text,text,text,boolean,bigint,uuid) is
 'Platform staff read model, service_role only. No writes, no portfolio cap; list and counts share one snapshot.';
