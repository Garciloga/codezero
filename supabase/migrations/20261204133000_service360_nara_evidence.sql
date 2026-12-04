begin;

create function codezero_private.service360_nara_evidence(p_org uuid,p_ticket uuid)
returns table(id uuid,title text,body text)
language sql stable security definer set search_path='' as $$
  select a.id,a.title,a.body
    from public.service360_portal_articles a
    where a.organization_id=p_org and a.published
      and codezero_private.service360_can(p_org,'write')
      and exists (select 1 from public.service360_tickets t
        join public.service360_external_channels c
          on (c.organization_id,c.id)=(t.organization_id,t.external_channel_id) and c.active
        where (t.organization_id,t.id)=(p_org,p_ticket))
    order by a.id
    limit 50
$$;

create function public.service360_nara_evidence(p_org uuid,p_ticket uuid)
returns table(id uuid,title text,body text)
language sql stable security invoker set search_path='' as $$
  select * from codezero_private.service360_nara_evidence(p_org,p_ticket)
$$;

revoke all on function codezero_private.service360_nara_evidence(uuid,uuid),
  public.service360_nara_evidence(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_nara_evidence(uuid,uuid),
  public.service360_nara_evidence(uuid,uuid) to authenticated;

commit;
