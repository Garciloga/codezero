begin;

create function codezero_private.service360_search_portal_articles(p_query text)
returns table (article_id uuid, organization_name text, title text, body text)
language sql stable security definer set search_path = '' as $$
  select a.id, o.name, a.title, a.body
  from public.service360_portal_articles a
  join public.organizations o on o.id = a.organization_id
  where a.published and exists (
    select 1 from codezero_private.service360_portal_scope() s where s.organization_id = a.organization_id
  )
  and char_length(coalesce(p_query, '')) <= 120
  and (nullif(btrim(p_query), '') is null
    or strpos(lower(a.title), lower(btrim(p_query))) > 0
    or strpos(lower(a.body), lower(btrim(p_query))) > 0)
  order by o.name, a.title, a.organization_id, a.id
  limit 50
$$;

create or replace function codezero_private.service360_list_portal_articles()
returns table (article_id uuid, organization_name text, title text, body text)
language sql stable security definer set search_path = '' as $$
  select * from codezero_private.service360_search_portal_articles(null)
$$;

create function public.service360_search_portal_articles(p_query text)
returns table (article_id uuid, organization_name text, title text, body text)
language sql stable security invoker set search_path = '' as $$
  select * from codezero_private.service360_search_portal_articles(p_query)
$$;

revoke all on function codezero_private.service360_search_portal_articles(text),
  public.service360_search_portal_articles(text) from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_search_portal_articles(text),
  public.service360_search_portal_articles(text) to authenticated;

commit;
