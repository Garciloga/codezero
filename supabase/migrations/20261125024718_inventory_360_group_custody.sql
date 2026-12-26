begin;

create function codezero_private.inventory_group_custody(
  p_org uuid, p_request uuid, p_kind text, p_fields jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  root_id uuid;
  location uuid;
  custodian uuid;
  expected bigint;
  due timestamptz;
  reason text;
  condition text;
  asset_ids uuid[];
  state public.inventory_asset_custody%rowtype;
  previous public.inventory_command_receipts%rowtype;
  root_event uuid := gen_random_uuid();
  result jsonb;
begin
  if actor is null or p_org is null or p_request is null
      or p_kind is null or p_kind not in ('assign','loan','return')
      or jsonb_typeof(p_fields) is distinct from 'object' then
    raise exception 'invalid custody command' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_object_keys(p_fields) k
      where k not in ('asset_id','location_id','custodian_id','expected_version','due_at','reason','condition'))
      or (p_kind<>'return' and p_fields ? 'condition')
      or (p_kind<>'loan' and p_fields ? 'due_at') then
    raise exception 'invalid custody fields' using errcode='22023';
  end if;
  root_id := (p_fields->>'asset_id')::uuid;
  location := (p_fields->>'location_id')::uuid;
  custodian := (p_fields->>'custodian_id')::uuid;
  expected := (p_fields->>'expected_version')::bigint;
  reason := btrim(p_fields->>'reason');
  condition := p_fields->>'condition';
  due := (p_fields->>'due_at')::timestamptz;
  if root_id is null or custodian is null or expected is null or expected<1
      or coalesce(length(reason),0) not between 1 and 500
      or (p_kind='return' and coalesce(condition,'') not in ('new','good','fair','damaged','lost','maintenance'))
      or (p_kind='loan' and (due is null or not isfinite(due))) then
    raise exception 'invalid custody input' using errcode='22023';
  end if;
  if not codezero_private.inventory_can(p_org,location,'assets','operate') then
    raise exception 'inventory access denied' using errcode='42501';
  end if;

  -- Use the relationship lock shared with attach/detach, then take the
  -- request lock before touching custody rows, as the individual commands do.
  perform pg_advisory_xact_lock(hashtextextended('inventory-accessories:'||p_org::text,0));
  perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
  select * into previous from public.inventory_command_receipts
    where organization_id=p_org and actor_id=actor and request_id=p_request;
  if found then
    if previous.command_kind<>'group_'||p_kind or previous.payload<>p_fields then
      raise exception 'inventory request conflict' using errcode='22023';
    end if;
    return previous.result;
  end if;

  with recursive group_members(id) as (
    select root_id
    union
    select l.child_id from public.inventory_accessory_links l
      join group_members g on l.parent_id=g.id where l.organization_id=p_org
  ) select array_agg(id order by id) into asset_ids from group_members;

  perform 1 from public.inventory_assets
    where organization_id=p_org and id=any(asset_ids) order by id for update;
  if (select count(*) from public.inventory_asset_custody
      where organization_id=p_org and asset_id=any(asset_ids))<>cardinality(asset_ids) then
    raise exception 'inventory access denied' using errcode='42501';
  end if;

  for state in select * from public.inventory_asset_custody
    where organization_id=p_org and asset_id=any(asset_ids) order by asset_id for update
  loop
    if not codezero_private.inventory_can(p_org,state.location_id,'assets','operate') then
      raise exception 'inventory access denied' using errcode='42501';
    end if;
    if state.location_id is distinct from location
        or (state.asset_id=root_id and state.version<>expected) then
      raise exception 'group custody changed' using errcode='23514';
    end if;
    insert into public.inventory_asset_events (
      organization_id,id,asset_id,kind,expected_version,actor_id,custodian_id,location_id,condition,due_at,reason
    ) values (
      p_org,case when state.asset_id=root_id then root_event else gen_random_uuid() end,
      state.asset_id,p_kind,state.version,actor,custodian,location,
      case when p_kind='return' then case when state.asset_id=root_id then condition else state.condition end end,
      due,reason
    );
  end loop;
  result := jsonb_build_object('ok',true,'event_id',root_event,'assets_changed',cardinality(asset_ids));
  insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result)
    values(p_org,actor,p_request,'group_'||p_kind,p_fields,result);
  return result;
end $$;

create function public.inventory_group_custody(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select codezero_private.inventory_group_custody(p_org,p_request,p_kind,p_fields);
$$;
revoke all on function public.inventory_group_custody(uuid,uuid,text,jsonb),
  codezero_private.inventory_group_custody(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.inventory_group_custody(uuid,uuid,text,jsonb),
  codezero_private.inventory_group_custody(uuid,uuid,text,jsonb) to authenticated;

commit;
