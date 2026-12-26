begin;
create function codezero_private.inventory_flow_read(p_org uuid,p_location uuid,p_scope text,p_kind text,p_after uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); answer jsonb;
begin
 if actor is null or not codezero_private.inventory_can(p_org,p_location,p_scope,'view') then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('transfers','counts') or p_limit is null or p_limit not between 1 and 100 then raise exception 'invalid flow query' using errcode='22023';end if;
 if p_kind='transfers' then
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into answer from (
 select t.id,t.product_id,p.name as product_name,p.unit_scale,t.lot_id,t.initial_quantity,t.remaining,
 case when t.source_id=p_location then 'outbound' else 'inbound' end direction,
 case when t.remaining=0 then 'received' when t.remaining<t.initial_quantity then 'partial' else 'in_transit' end status,
 case when codezero_private.inventory_can(p_org,t.source_id,p_scope,'view') then src.name else null end source_name,
 case when codezero_private.inventory_can(p_org,t.destination_id,p_scope,'view') then dst.name else null end destination_name,
 (t.destination_id=p_location and t.remaining>0 and codezero_private.inventory_can(p_org,p_location,p_scope,'operate')) can_receive
 from public.inventory_transfers t join public.inventory_products p on p.organization_id=t.organization_id and p.id=t.product_id
 join public.inventory_locations src on src.organization_id=t.organization_id and src.id=t.source_id
 join public.inventory_locations dst on dst.organization_id=t.organization_id and dst.id=t.destination_id
 where t.organization_id=p_org and (t.source_id=p_location or t.destination_id=p_location) and p.scope=p_scope and (p_after is null or t.id>p_after)
 order by t.id limit p_limit) q;
 else
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into answer from (
 select s.id,s.product_id,p.name as product_name,p.unit_scale,s.lot_id,s.status,s.created_at,s.counted_physical,
 case when s.status in ('submitted','approved') and s.counted_by<>actor and codezero_private.inventory_can(p_org,p_location,p_scope,'approve') then s.snapshot_physical else null end snapshot_physical,
 (s.status='submitted' and s.counted_by<>actor and codezero_private.inventory_can(p_org,p_location,p_scope,'approve')) can_approve,
 (s.status='open' and s.counted_by=actor and codezero_private.inventory_can(p_org,p_location,p_scope,'operate')) can_submit
 from public.inventory_count_sessions s join public.inventory_products p on p.organization_id=s.organization_id and p.id=s.product_id
 where s.organization_id=p_org and s.location_id=p_location and p.scope=p_scope and (s.counted_by=actor or codezero_private.inventory_can(p_org,p_location,p_scope,'approve')) and (p_after is null or s.id>p_after)
 order by s.id limit p_limit) q;
 end if;
 return answer;
end $$;
create function public.inventory_flow_read(p_org uuid,p_location uuid,p_scope text,p_kind text,p_after uuid default null,p_limit integer default 50)
returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_flow_read(p_org,p_location,p_scope,p_kind,p_after,p_limit); $$;
revoke all on function codezero_private.inventory_flow_read(uuid,uuid,text,text,uuid,integer),public.inventory_flow_read(uuid,uuid,text,text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_flow_read(uuid,uuid,text,text,uuid,integer),public.inventory_flow_read(uuid,uuid,text,text,uuid,integer) to authenticated;
commit;