begin;

create table public.service360_ticket_duplicates (
  organization_id uuid not null,
  ticket_id uuid not null,
  canonical_id uuid not null,
  primary key (organization_id,ticket_id),
  check (ticket_id<>canonical_id),
  foreign key (organization_id,ticket_id) references public.service360_tickets(organization_id,id),
  foreign key (organization_id,canonical_id) references public.service360_tickets(organization_id,id)
);
create index service360_ticket_duplicates_canonical_idx
  on public.service360_ticket_duplicates(organization_id,canonical_id);
alter table public.service360_ticket_duplicates enable row level security;
revoke all on public.service360_ticket_duplicates from public,anon,authenticated,service_role;
grant select on public.service360_ticket_duplicates to authenticated;
create policy service360_ticket_duplicates_read on public.service360_ticket_duplicates for select to authenticated
  using (codezero_private.service360_can(organization_id,'read'));

create function codezero_private.service360_link_duplicate(p_org uuid,p_ticket uuid,p_canonical uuid,p_expected uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  current_link uuid;
begin
  if not codezero_private.service360_can(p_org,'supervise') then raise insufficient_privilege; end if;
  if p_ticket is null or p_ticket=p_canonical then return 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('service360:duplicates:'||p_org,0));
  if not exists(select 1 from public.service360_tickets where (organization_id,id)=(p_org,p_ticket))
    then return 'invalid'; end if;
  select d.canonical_id into current_link from public.service360_ticket_duplicates d
    where (d.organization_id,d.ticket_id)=(p_org,p_ticket);
  if current_link is not distinct from p_canonical then return 'saved'; end if;
  if current_link is distinct from p_expected then return 'conflict'; end if;
  if p_canonical is null then
    delete from public.service360_ticket_duplicates where (organization_id,ticket_id)=(p_org,p_ticket);
  else
    if not exists(select 1 from public.service360_tickets where (organization_id,id)=(p_org,p_canonical))
      or exists(select 1 from public.service360_ticket_duplicates where organization_id=p_org
        and (ticket_id=p_canonical or canonical_id=p_ticket)) then return 'invalid'; end if;
    insert into public.service360_ticket_duplicates(organization_id,ticket_id,canonical_id)
      values(p_org,p_ticket,p_canonical)
      on conflict (organization_id,ticket_id) do update set canonical_id=excluded.canonical_id;
  end if;
  insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    values(p_org,'service360_ticket_duplicates',p_ticket::text,p_ticket,
      case when p_canonical is null then 'DELETE' when current_link is null then 'INSERT' else 'UPDATE' end,
      auth.uid(),jsonb_build_object('canonical_id',jsonb_build_object('before',current_link,'after',p_canonical)));
  return 'saved';
end
$$;

create function public.service360_link_duplicate(p_org uuid,p_ticket uuid,p_canonical uuid,p_expected uuid)
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_link_duplicate(p_org,p_ticket,p_canonical,p_expected)
$$;
revoke all on function codezero_private.service360_link_duplicate(uuid,uuid,uuid,uuid),
  public.service360_link_duplicate(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_link_duplicate(uuid,uuid,uuid,uuid),
  public.service360_link_duplicate(uuid,uuid,uuid,uuid) to authenticated;

commit;
