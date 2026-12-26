begin;

create index inventory_incidents_location_page_idx
  on public.inventory_asset_incidents (organization_id, location_id, created_at desc, id desc);
create index inventory_incidents_reporter_page_idx
  on public.inventory_asset_incidents (organization_id, reporter_id, created_at desc, id desc);

create function codezero_private.inventory_incident_page(
  p_org uuid, p_location uuid, p_mine boolean, p_after uuid, p_search text, p_limit integer
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  cursor_at timestamptz;
  search_term text := lower(btrim(coalesce(p_search, '')));
begin
  if actor is null then raise exception 'inventory access denied' using errcode = '42501'; end if;
  if p_mine is null or p_limit is null or p_limit not between 1 and 50 or char_length(search_term) > 100 then
    raise exception 'invalid incident page' using errcode = '22023';
  end if;
  if p_mine then
    if not codezero_private.inventory_assets_eligible(p_org, actor) then
      raise exception 'inventory access denied' using errcode = '42501';
    end if;
  elsif p_location is null or not codezero_private.inventory_can(p_org, p_location, 'assets', 'view') then
    raise exception 'inventory access denied' using errcode = '42501';
  end if;

  if p_after is not null then
    select i.created_at into cursor_at
    from public.inventory_asset_incidents i
    where i.organization_id = p_org and i.id = p_after
      and ((p_mine and i.reporter_id = actor) or (not p_mine and i.location_id = p_location));
    if not found then raise exception 'invalid incident page' using errcode = '22023'; end if;
  end if;

  return (
    with candidates as materialized (
      select i.*, a.name as asset_name, a.tag as asset_tag
      from public.inventory_asset_incidents i
      join public.inventory_assets a on a.organization_id = i.organization_id and a.id = i.asset_id
      where i.organization_id = p_org
        and ((p_mine and i.reporter_id = actor) or (not p_mine and i.location_id = p_location))
        and (p_after is null or (i.created_at, i.id) < (cursor_at, p_after))
        and (search_term = '' or strpos(lower(a.name), search_term) > 0 or strpos(lower(a.tag), search_term) > 0)
      order by i.created_at desc, i.id desc
      limit (p_limit + 1)
    ), page as (
      select * from candidates order by created_at desc, id desc limit p_limit
    )
    select jsonb_build_object(
      'items', coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'asset_id', i.asset_id, 'asset_name', i.asset_name, 'asset_tag', i.asset_tag,
        'kind', i.kind, 'description', i.description, 'status', i.status, 'resolution', i.resolution,
        'created_at', i.created_at, 'resolved_at', i.resolved_at,
        'reporter_name', coalesce(nullif(m.display_name, ''), 'Colaborador'),
        'can_resolve', i.status = 'open' and i.reporter_id <> actor
          and codezero_private.inventory_can(p_org, i.location_id, 'assets', 'operate')
      ) order by i.created_at desc, i.id desc), '[]'::jsonb),
      'next_cursor', case when (select count(*) from candidates) > p_limit
        then (select id from page order by created_at, id limit 1) end
    )
    from page i
    left join public.organization_memberships m on m.organization_id = p_org and m.user_id = i.reporter_id
  );
end $$;

create function public.inventory_incident_page(
  p_org uuid, p_location uuid default null, p_mine boolean default false,
  p_after uuid default null, p_search text default '', p_limit integer default 50
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select codezero_private.inventory_incident_page(p_org, p_location, p_mine, p_after, p_search, p_limit);
$$;

revoke all on function public.inventory_incident_page(uuid,uuid,boolean,uuid,text,integer),
  codezero_private.inventory_incident_page(uuid,uuid,boolean,uuid,text,integer)
from public, anon, authenticated, service_role;
grant execute on function public.inventory_incident_page(uuid,uuid,boolean,uuid,text,integer),
  codezero_private.inventory_incident_page(uuid,uuid,boolean,uuid,text,integer)
to authenticated;

create index inventory_settings_audit_page_idx
  on public.inventory_settings_audit (organization_id, created_at desc, id desc);

create function codezero_private.inventory_settings_audit_page(
  p_org uuid, p_scope text, p_after uuid, p_limit integer
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  cursor_at timestamptz;
begin
  if p_scope is null or p_scope not in ('assets', 'operations') or p_limit is null or p_limit not between 1 and 50 then
    raise exception 'invalid inventory settings audit page' using errcode = '22023';
  end if;
  if not codezero_private.inventory_setup_allowed(p_org, p_scope) then
    raise exception 'inventory setup denied' using errcode = '42501';
  end if;

  if p_after is not null then
    select a.created_at into cursor_at
    from public.inventory_settings_audit a
    where a.organization_id = p_org and a.id = p_after
      and (a.scope is null or a.scope = p_scope or a.entity = 'location');
    if not found then raise exception 'invalid inventory settings audit page' using errcode = '22023'; end if;
  end if;

  return (
    with candidates as materialized (
      select a.* from public.inventory_settings_audit a
      where a.organization_id = p_org
        and (a.scope is null or a.scope = p_scope or a.entity = 'location')
        and (p_after is null or (a.created_at, a.id) < (cursor_at, p_after))
      order by a.created_at desc, a.id desc
      limit (p_limit + 1)
    ), page as (
      select * from candidates order by created_at desc, id desc limit p_limit
    )
    select jsonb_build_object(
      'items', coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id, 'entity', a.entity, 'operation', a.operation, 'target_id', a.target_id,
        'before', a.before, 'after', a.after, 'created_at', a.created_at,
        'actor_name', case when m.user_id is not null then coalesce(nullif(m.display_name, ''), 'Colaborador') end
      ) order by a.created_at desc, a.id desc), '[]'::jsonb),
      'next_cursor', case when (select count(*) from candidates) > p_limit
        then (select id from page order by created_at, id limit 1) end
    )
    from page a
    left join public.organization_memberships m on m.organization_id = p_org and m.user_id = a.actor_id
  );
end $$;

create function public.inventory_settings_audit_page(
  p_org uuid, p_scope text, p_after uuid default null, p_limit integer default 50
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select codezero_private.inventory_settings_audit_page(p_org, p_scope, p_after, p_limit);
$$;

revoke all on function public.inventory_settings_audit_page(uuid,text,uuid,integer),
  codezero_private.inventory_settings_audit_page(uuid,text,uuid,integer)
from public, anon, authenticated, service_role;
grant execute on function public.inventory_settings_audit_page(uuid,text,uuid,integer),
  codezero_private.inventory_settings_audit_page(uuid,text,uuid,integer)
to authenticated;

commit;
