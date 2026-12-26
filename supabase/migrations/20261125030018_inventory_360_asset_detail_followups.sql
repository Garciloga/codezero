begin;

create or replace function codezero_private.inventory_asset_read(p_org uuid,p_mode text,p_asset uuid,p_employee uuid,p_after uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); eligible boolean; admin_ok boolean; answer jsonb; own_access boolean;
begin
 if actor is null or p_org is null or p_mode is null or p_mode not in ('mine','detail','offboarding') or p_limit is null or p_limit not between 1 and 100 then raise exception 'inventory access denied' using errcode='42501';end if;
 select exists(select 1 from public.organizations o join public.organization_memberships m on m.organization_id=o.id and m.user_id=actor and m.active
 where o.id=p_org and o.active and (
 exists(select 1 from public.platform_internal_organizations i where i.organization_id=o.id and i.platform_owner_id=actor and i.enabled and m.role='owner')
 or (exists(select 1 from public.organization_module_entitlements e where e.organization_id=o.id and e.entitlement_key='inventory_assets' and e.active and e.valid_until>now() and e.seat_limit>0)
 and exists(select 1 from public.organization_module_seats s where s.organization_id=o.id and s.entitlement_key='inventory_assets' and s.user_id=actor)))) into eligible;
 if not eligible then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_mode='mine' then
  select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) into answer from (
   select a.id,a.tag,a.name,a.manufacturer,a.model,a.serial,c.status,c.condition,c.due_at,c.version,
    (select coalesce(jsonb_agg(jsonb_build_object('id',ch.id,'tag',ch.tag,'name',ch.name,'serial',ch.serial) order by ch.id),'[]'::jsonb)
     from public.inventory_accessory_links l join public.inventory_assets ch on ch.organization_id=l.organization_id and ch.id=l.child_id
     join public.inventory_asset_custody cc on cc.organization_id=l.organization_id and cc.asset_id=l.child_id
     where l.organization_id=p_org and l.parent_id=a.id and cc.custodian_id=actor and cc.status in ('assigned','loaned')) accessories
   from public.inventory_assets a join public.inventory_asset_custody c on c.organization_id=a.organization_id and c.asset_id=a.id
   where a.organization_id=p_org and c.custodian_id=actor and c.status in ('assigned','loaned') and (p_after is null or a.id>p_after)
   order by a.id limit p_limit
  ) r;
 elsif p_mode='detail' then
  select exists(select 1 from public.inventory_asset_custody c where c.organization_id=p_org and c.asset_id=p_asset and c.custodian_id=actor and c.status in ('assigned','loaned')) into own_access;
  select jsonb_build_object('id',a.id,'tag',a.tag,'name',a.name,'manufacturer',a.manufacturer,'model',a.model,'serial',a.serial,'status',c.status,'condition',c.condition,'version',c.version,'due_at',c.due_at,
  'location_id',case when codezero_private.inventory_can(p_org,c.location_id,'assets','view') then c.location_id else null end,
  'cost',case when codezero_private.inventory_can(p_org,c.location_id,'assets','view_cost') then jsonb_build_object('minor',a.cost_minor,'currency',a.currency) else null end,
  'warranty',case when codezero_private.inventory_can(p_org,c.location_id,'assets','operate') then
    jsonb_build_object('acquired_on',a.acquired_on,'warranty_until',a.warranty_until,
      'supplier_id',a.supplier_id,'supplier_name',(select s.name from public.inventory_suppliers s
        where s.organization_id=a.organization_id and s.id=a.supplier_id)) else null end,
  'accessories',(select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) from (
   select ch.id,ch.tag,ch.name,ch.serial,cc.status,cc.condition from public.inventory_accessory_links l
   join public.inventory_assets ch on ch.organization_id=l.organization_id and ch.id=l.child_id
   join public.inventory_asset_custody cc on cc.organization_id=l.organization_id and cc.asset_id=l.child_id
   where l.organization_id=p_org and l.parent_id=a.id and (codezero_private.inventory_can(p_org,cc.location_id,'assets','view') or (cc.custodian_id=actor and cc.status in ('assigned','loaned')))
   order by ch.id limit 100) r),
  'history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.expected_version desc),'[]'::jsonb) from (
   select e.kind,e.expected_version,e.recorded_at,e.condition from public.inventory_asset_events e
   where e.organization_id=p_org and e.asset_id=a.id and e.location_id is not null and codezero_private.inventory_can(p_org,e.location_id,'assets','view')
   and codezero_private.inventory_can(p_org,c.location_id,'assets','view')
   order by e.expected_version desc limit 100) h))
  into answer from public.inventory_assets a join public.inventory_asset_custody c on c.organization_id=a.organization_id and c.asset_id=a.id
  where a.organization_id=p_org and a.id=p_asset and (own_access or codezero_private.inventory_can(p_org,c.location_id,'assets','view'));
  if answer is null then raise exception 'inventory access denied' using errcode='42501';end if;
 else
  select exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=actor and m.active and m.role in ('owner','admin')) into admin_ok;
  if not admin_ok or p_employee is null or not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_employee) then raise exception 'inventory access denied' using errcode='42501';end if;
  -- Only currently assigned assets and their descendants. No automatic return, deduction or employment block.
  with recursive roots(id) as (
   select c.asset_id from public.inventory_asset_custody c where c.organization_id=p_org and c.custodian_id=p_employee and c.status in ('assigned','loaned') and codezero_private.inventory_can(p_org,c.location_id,'assets','view')
   union
   select l.child_id from public.inventory_accessory_links l join roots r on r.id=l.parent_id where l.organization_id=p_org
  )
  select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) into answer from (
   select a.id,a.tag,a.name,a.serial,c.status,c.condition,c.version,
   case when c.custodian_id=p_employee and c.status in ('assigned','loaned') then 'return_required'
   when c.status='stored' then 'already_stored' when c.status='retired' then 'verify_retired_link' else 'verify_other_custodian' end as return_status
   from roots r join public.inventory_assets a on a.organization_id=p_org and a.id=r.id
   join public.inventory_asset_custody c on c.organization_id=a.organization_id and c.asset_id=a.id
   where codezero_private.inventory_can(p_org,c.location_id,'assets','view') and (p_after is null or a.id>p_after)
   order by a.id limit p_limit
  ) r;
 end if;
 return answer;
end $$;

create function codezero_private.inventory_asset_history(
  p_org uuid,p_asset uuid,p_before bigint,p_limit integer
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  location uuid;
  result jsonb;
begin
  select location_id into location from public.inventory_asset_custody
    where organization_id=p_org and asset_id=p_asset;
  if auth.uid() is null or not codezero_private.inventory_can(p_org,location,'assets','view') then
    raise exception 'inventory access denied' using errcode='42501';
  end if;
  if p_limit is null or p_limit not between 1 and 100 or p_before<1 then
    raise exception 'invalid asset history cursor' using errcode='22023';
  end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.expected_version desc),'[]'::jsonb) into result from (
    select e.kind,e.expected_version,e.recorded_at,e.condition
    from public.inventory_asset_events e
    where e.organization_id=p_org and e.asset_id=p_asset and e.location_id is not null
      and (p_before is null or e.expected_version<p_before)
      and codezero_private.inventory_can(p_org,e.location_id,'assets','view')
    order by e.expected_version desc limit p_limit
  ) q;
  return result;
end $$;
create function public.inventory_asset_history(
  p_org uuid,p_asset uuid,p_before bigint default null,p_limit integer default 100
) returns jsonb language sql stable security invoker set search_path='' as $$
  select codezero_private.inventory_asset_history(p_org,p_asset,p_before,p_limit);
$$;
revoke all on function public.inventory_asset_history(uuid,uuid,bigint,integer),
  codezero_private.inventory_asset_history(uuid,uuid,bigint,integer) from public,anon,authenticated,service_role;
grant execute on function public.inventory_asset_history(uuid,uuid,bigint,integer),
  codezero_private.inventory_asset_history(uuid,uuid,bigint,integer) to authenticated;

commit;
