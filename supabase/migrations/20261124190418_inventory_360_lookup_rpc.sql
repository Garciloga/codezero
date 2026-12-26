begin;
-- A bounded, typed lookup for form choices; no contact information or cost leakage.
create function codezero_private.inventory_lookup(p_org uuid,p_location uuid,p_scope text,p_kind text,p_after uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); answer jsonb;
begin
 if actor is null or p_org is null or p_location is null or p_scope is null or p_scope not in ('assets','operations') or not codezero_private.inventory_can(p_org,p_location,p_scope,'view') then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('product','category','supplier','asset','order') or p_limit is null or p_limit not between 1 and 100 then raise exception 'invalid lookup' using errcode='22023';end if;
 if p_kind='asset' and p_scope<>'assets' then raise exception 'inventory access denied' using errcode='42501';end if;
 with choices as (
 select p.id,p.name||' · '||p.sku as label,jsonb_build_object('unit_scale',p.unit_scale,'tracks_lots',p.tracks_lots) as details
 from public.inventory_products p where p_kind='product' and p.organization_id=p_org and p.scope=p_scope and p.active
 union all
 select c.id,c.name,'{}'::jsonb from public.inventory_categories c where p_kind='category' and c.organization_id=p_org and c.scope=p_scope and c.active
 union all
 select s.id,s.name,'{}'::jsonb from public.inventory_suppliers s where p_kind='supplier' and s.organization_id=p_org and s.active
 union all
 select a.id,a.name||' · '||a.tag,jsonb_build_object('status',c.status,'version',c.version)
 from public.inventory_assets a join public.inventory_asset_custody c on c.organization_id=a.organization_id and c.asset_id=a.id
 where p_kind='asset' and a.organization_id=p_org and c.location_id=p_location and c.status<>'retired'
 union all
 select o.id,s.name||' · '||o.status,jsonb_build_object('status',o.status,'lines',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'product_id',l.product_id,'ordered',l.ordered,'received',l.received) order by l.id),'[]'::jsonb) from public.inventory_purchase_lines l where l.organization_id=o.organization_id and l.order_id=o.id))
 from public.inventory_purchase_orders o join public.inventory_suppliers s on s.organization_id=o.organization_id and s.id=o.supplier_id
 where p_kind='order' and o.organization_id=p_org and o.location_id=p_location and o.status in ('draft','submitted','approved','partial')
 and exists(select 1 from public.inventory_purchase_lines l join public.inventory_products p on p.organization_id=l.organization_id and p.id=l.product_id where l.organization_id=o.organization_id and l.order_id=o.id and p.scope=p_scope)
 and not exists(select 1 from public.inventory_purchase_lines l join public.inventory_products p on p.organization_id=l.organization_id and p.id=l.product_id where l.organization_id=o.organization_id and l.order_id=o.id and p.scope<>p_scope)
 )
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into answer from (select * from choices where p_after is null or id>p_after order by id limit p_limit) q;
 return answer;
end $$;
create function public.inventory_lookup(p_org uuid,p_location uuid,p_scope text,p_kind text,p_after uuid default null,p_limit integer default 50)
returns jsonb language sql stable security invoker set search_path='' as $$
 select codezero_private.inventory_lookup(p_org,p_location,p_scope,p_kind,p_after,p_limit);
$$;
revoke all on function codezero_private.inventory_lookup(uuid,uuid,text,text,uuid,integer),public.inventory_lookup(uuid,uuid,text,text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_lookup(uuid,uuid,text,text,uuid,integer),public.inventory_lookup(uuid,uuid,text,text,uuid,integer) to authenticated;
commit;