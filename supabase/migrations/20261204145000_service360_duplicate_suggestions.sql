begin;

create index service360_tickets_duplicate_subject_idx
  on public.service360_tickets(organization_id,brand_id,lower(btrim(subject)),created_at desc,id desc)
  where brand_id is not null;

create function public.service360_duplicate_suggestions(p_org uuid,p_ticket uuid)
returns table(ticket_id uuid,subject text,created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select candidate.id,candidate.subject,candidate.created_at
  from public.service360_tickets source
  join public.service360_tickets candidate
    on candidate.organization_id=source.organization_id
    and candidate.brand_id=source.brand_id
    and candidate.brand_id is not null
    and lower(btrim(candidate.subject))=lower(btrim(source.subject))
    and (candidate.created_at,candidate.id)<(source.created_at,source.id)
    and candidate.created_at>=source.created_at-interval '30 days'
  where source.organization_id=p_org and source.id=p_ticket
    and codezero_private.service360_can(p_org,'supervise')
    and not exists (
      select 1 from public.service360_ticket_duplicates links
      where links.organization_id=p_org
        and (links.ticket_id in (source.id,candidate.id) or links.canonical_id=source.id)
    )
  order by candidate.created_at desc,candidate.id desc
  limit 5
$$;
revoke all on function public.service360_duplicate_suggestions(uuid,uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.service360_duplicate_suggestions(uuid,uuid) to authenticated;

commit;
