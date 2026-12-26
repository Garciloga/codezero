begin;
create function codezero_private.inventory_lifecycle_read(p_org uuid,p_location uuid,p_scope text,p_kind text,p_after uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); answer jsonb;
begin
 if actor is null or not codezero_private.inventory_can(p_org,p_location,p_scope,'view') then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('maintenance','reservations','loans') or p_limit is null or p_limit not between 1 and 100 then raise exception 'invalid query' using errcode='22023';end if;
 if p_kind in ('maintenance','loans') and p_scope<>'assets' then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_kind='maintenance' then
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into answer from (
 select j.id,j.asset_id,a.name as asset_name,a.tag,j.kind,j.status,j.scheduled_at,j.completed_at,j.description,j.outcome,c.condition,
 (j.status='scheduled' and c.status='stored' and c.condition<>'lost' and codezero_private.inventory_can(p_org,p_location,'assets','operate')) can_start,
 (j.status='in_progress' and codezero_private.inventory_can(p_org,p_location,'assets','operate')) can_complete
 from public.inventory_maintenance_jobs j join public.inventory_asset_custody c on c.organization_id=j.organization_id and c.asset_id=j.asset_id
 join public.inventory_assets a on a.organization_id=j.organization_id and a.id=j.asset_id
 where j.organization_id=p_org and c.location_id=p_location and (p_after is null or j.id>p_after)
 order by j.id limit p_limit) q;
 elsif p_kind='loans' then
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into answer from (
 select a.id,a.name,a.tag,c.version,c.condition,c.due_at,c.due_at<now() overdue,
 (codezero_private.inventory_can(p_org,p_location,'assets','operate')) can_return
 from public.inventory_asset_custody c join public.inventory_assets a on a.organization_id=c.organization_id and a.id=c.asset_id
 where c.organization_id=p_org and c.location_id=p_location and c.status='loaned' and (p_after is null or a.id>p_after)
 order by a.id limit p_limit) q;
 else
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into answer from (
 select r.id,r.product_id,p.name as product_name,p.unit_scale,r.lot_id,r.initial_quantity,r.remaining,
 case when r.remaining=0 then 'closed' when r.remaining<r.initial_quantity then 'partial' else 'reserved' end status,
 (r.remaining>0 and codezero_private.inventory_can(p_org,p_location,p_scope,'operate')) can_release,
 (r.remaining>0 and codezero_private.inventory_can(p_org,p_location,p_scope,'operate') and (l.expires_on is null or l.expires_on>=current_date)) can_fulfill
 from public.inventory_reservations r join public.inventory_products p on p.organization_id=r.organization_id and p.id=r.product_id
 left join public.inventory_lots l on l.organization_id=r.organization_id and l.product_id=r.product_id and l.id=r.lot_id
 where r.organization_id=p_org and r.location_id=p_location and p.scope=p_scope and (p_after is null or r.id>p_after)
 order by r.id limit p_limit) q;
 end if;
 return answer;
end $$;
create function public.inventory_lifecycle_read(p_org uuid,p_location uuid,p_scope text,p_kind text,p_after uuid default null,p_limit integer default 50)
returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_lifecycle_read(p_org,p_location,p_scope,p_kind,p_after,p_limit); $$;
revoke all on function codezero_private.inventory_lifecycle_read(uuid,uuid,text,text,uuid,integer),public.inventory_lifecycle_read(uuid,uuid,text,text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_lifecycle_read(uuid,uuid,text,text,uuid,integer),public.inventory_lifecycle_read(uuid,uuid,text,text,uuid,integer) to authenticated;
commit;