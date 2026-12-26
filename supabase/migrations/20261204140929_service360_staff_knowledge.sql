begin;

create function codezero_private.service360_staff_knowledge(p_org uuid,p_ticket uuid,p_query text)
returns table(article_id uuid,title text,body text)
language sql stable security definer set search_path = '' as $$
  select a.id,a.title,a.body
  from public.service360_portal_articles a
  where a.organization_id=p_org and a.published
    and codezero_private.service360_can(p_org,'write')
    and exists(select 1 from public.service360_tickets t where (t.organization_id,t.id)=(p_org,p_ticket))
    and char_length(btrim(p_query)) between 1 and 120
    and (strpos(lower(a.title),lower(btrim(p_query)))>0 or strpos(lower(a.body),lower(btrim(p_query)))>0)
  order by (strpos(lower(a.title),lower(btrim(p_query)))>0) desc,a.title,a.id
  limit 5
$$;
create function public.service360_staff_knowledge(p_org uuid,p_ticket uuid,p_query text)
returns table(article_id uuid,title text,body text)
language sql stable security invoker set search_path = '' as $$
  select * from codezero_private.service360_staff_knowledge(p_org,p_ticket,p_query)
$$;
revoke all on function codezero_private.service360_staff_knowledge(uuid,uuid,text),public.service360_staff_knowledge(uuid,uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_staff_knowledge(uuid,uuid,text),public.service360_staff_knowledge(uuid,uuid,text)
  to authenticated;

commit;
