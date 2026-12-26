begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('inventory-asset-evidence','inventory-asset-evidence',false,4194304,
  array['image/jpeg','image/png','application/pdf']);

-- Only the server can bind uploaded bytes to immutable evidence metadata.
grant insert on public.inventory_asset_evidence to service_role;
create function codezero_private.inventory_evidence_access(
  p_org uuid,p_asset uuid,p_kind text,p_file uuid,p_before uuid
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  location uuid;
  can_cost boolean;
  result jsonb;
begin
  select location_id into location from public.inventory_asset_custody
    where organization_id=p_org and asset_id=p_asset;
  if auth.uid() is null or not codezero_private.inventory_can(p_org,location,'assets','view') then
    raise exception 'inventory access denied' using errcode='42501';
  end if;
  can_cost := codezero_private.inventory_can(p_org,location,'assets','view_cost');
  if p_kind='upload' then
    return jsonb_build_object('allowed',codezero_private.inventory_can(p_org,location,'assets','operate'),'can_view_cost',can_cost);
  elsif p_kind='download' then
    select jsonb_build_object('object_key',e.object_key,'filename',e.filename,'sha256',e.sha256,'kind',e.kind,'recorded_by',e.recorded_by) into result
    from public.inventory_asset_evidence e where e.organization_id=p_org and e.asset_id=p_asset
      and e.id=p_file and (e.kind<>'invoice' or can_cost);
  elsif p_kind='list' then
    select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into result from (
      select e.id,e.kind,e.filename,e.recorded_at
      from public.inventory_asset_evidence e where e.organization_id=p_org and e.asset_id=p_asset
        and (p_before is null or e.id>p_before) and (e.kind<>'invoice' or can_cost)
      order by e.id limit 50
    ) q;
  else
    raise exception 'invalid evidence query' using errcode='22023';
  end if;
  return result;
end $$;

create function public.inventory_evidence_access(
  p_org uuid,p_asset uuid,p_kind text,p_file uuid default null,p_before uuid default null
) returns jsonb language sql stable security invoker set search_path='' as $$
  select codezero_private.inventory_evidence_access(p_org,p_asset,p_kind,p_file,p_before);
$$;
revoke all on function public.inventory_evidence_access(uuid,uuid,text,uuid,uuid),
  codezero_private.inventory_evidence_access(uuid,uuid,text,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.inventory_evidence_access(uuid,uuid,text,uuid,uuid),
  codezero_private.inventory_evidence_access(uuid,uuid,text,uuid,uuid) to authenticated;

commit;
