begin;

-- Embeddable web chat: each web channel lists the exact HTTPS origins allowed to frame it.
-- An empty list keeps the channel available only as its standalone public link.
create function codezero_private.service360_valid_embed_origins(p_origins text[])
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(cardinality(p_origins), 0) <= 5
    and array_position(p_origins, null) is null
    and not exists (
      select 1 from unnest(coalesce(p_origins, '{}')) o
      where char_length(o) > 200
        or o !~ '^https://([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(:[0-9]{1,5})?$'
    )
    and cardinality(p_origins) = (select count(distinct o) from unnest(p_origins) o)
$$;

alter table public.service360_external_channels add column web_embed_origins text[] not null default '{}'
  check (codezero_private.service360_valid_embed_origins(web_embed_origins));
grant select (web_embed_origins) on public.service360_external_channels to authenticated;

create function codezero_private.service360_set_web_embed(p_org uuid, p_channel uuid, p_origins text[])
returns text language plpgsql security definer set search_path = '' as $$
declare
  previous text[];
  normalized text[];
begin
  if not codezero_private.service360_can(p_org, 'configure') then
    raise exception using errcode = '42501', message = 'SERVICE360_CHANNEL_FORBIDDEN';
  end if;
  select coalesce(array_agg(distinct lower(trim(o)) order by lower(trim(o))), '{}') into normalized
    from unnest(coalesce(p_origins, '{}')) o where trim(o) <> '';
  if not codezero_private.service360_valid_embed_origins(normalized) then return 'invalid'; end if;
  select c.web_embed_origins into previous from public.service360_external_channels c
    where (c.organization_id, c.id) = (p_org, p_channel) and c.web_kind is not null
    for update;
  if not found then return 'not_found'; end if;
  if previous = normalized then return 'unchanged'; end if;
  update public.service360_external_channels set web_embed_origins = normalized
    where (organization_id, id) = (p_org, p_channel);
  insert into public.service360_audit (organization_id, entity, entity_id, action, actor_id, changes)
    values (p_org, 'service360_web_embed', p_channel::text, 'UPDATE', auth.uid(),
      jsonb_build_object('origins', cardinality(normalized)));
  return 'saved';
end
$$;

-- Public embed lookup for the server only: active web channels and their allowed origins.
create function codezero_private.service360_web_embed(p_channel uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  select c.web_embed_origins from public.service360_external_channels c
  where c.id = p_channel and c.active and c.web_kind is not null
$$;

create function public.service360_set_web_embed(p_org uuid, p_channel uuid, p_origins text[])
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_set_web_embed($1, $2, $3)
$$;
create function public.service360_web_embed(p_channel uuid)
returns text[] language sql stable security invoker set search_path = '' as $$
  select codezero_private.service360_web_embed($1)
$$;

revoke all on function codezero_private.service360_valid_embed_origins(text[]),
  codezero_private.service360_set_web_embed(uuid, uuid, text[]),
  public.service360_set_web_embed(uuid, uuid, text[]),
  codezero_private.service360_web_embed(uuid),
  public.service360_web_embed(uuid) from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_valid_embed_origins(text[]) to authenticated, service_role;
grant execute on function codezero_private.service360_set_web_embed(uuid, uuid, text[]),
  public.service360_set_web_embed(uuid, uuid, text[]) to authenticated;
grant execute on function codezero_private.service360_web_embed(uuid),
  public.service360_web_embed(uuid) to service_role;

commit;
