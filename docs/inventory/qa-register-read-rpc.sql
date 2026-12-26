begin;
create function codezero_private.inventory_register_read(p_org uuid,p_location uuid,p_scope text,p_kind text,p_after uuid,p_limit integer,p_search text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); answer jsonb; term text:=btrim(coalesce(p_search,''));
begin
 if actor is null or not codezero_private.inventory_can(p_org,p_location,p_scope,'view') then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('assets','stock') or p_limit is null or p_limit not between 1 and 100 or length(term)>100 then raise exception 'invalid query' using errcode='22023';end if;
 if p_kind='assets' and p_scope<>'assets' then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_kind='assets' then
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into answer from (
 select a.id,a.tag,a.name,a.serial,a.manufacturer,a.model,c.status,c.condition,c.version,c.due_at,
 m.display_name as custodian_name,cat.name as category_name,
 (select count(*) from public.inventory_accessory_links l join public.inventory_asset_custody cc on cc.organization_id=l.organization_id and cc.asset_id=l.child_id where l.organization_id=p_org and l.parent_id=a.id and codezero_private.inventory_can(p_org,cc.location_id,'assets','view')) accessory_count
 from public.inventory_assets a join public.inventory_asset_custody c on c.organization_id=a.organization_id and c.asset_id=a.id
 join public.inventory_categories cat on cat.organization_id=a.organization_id and cat.id=a.category_id
 left join public.organization_memberships m on m.organization_id=c.organization_id and m.user_id=c.custodian_id
 where a.organization_id=p_org and c.location_id=p_location and (p_after is null or a.id>p_after)
 and (term='' or strpos(lower(concat_ws(' ',a.tag,a.name,a.serial,a.manufacturer,a.model)),lower(term))>0)
 order by a.id limit p_limit) q;
 else
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into answer from (
 select p.id,p.sku,p.name,p.unit,p.unit_scale,p.tracks_lots,
 coalesce(b.physical,0) as physical,coalesce(b.reserved,0) as reserved,coalesce(b.available,0) as available,
 r.minimum_units,r.target_units,case when r.product_id is null then 'unconfigured' when coalesce(b.available,0)=0 then 'out_of_stock' when coalesce(b.available,0)<=r.minimum_units then 'low_stock' when coalesce(b.available,0)>r.target_units then 'excess_stock' else 'normal' end status
 from public.inventory_products p
 left join public.inventory_reorder_policies r on r.organization_id=p.organization_id and r.product_id=p.id and r.location_id=p_location
 left join lateral (select sum(x.physical) physical,sum(x.reserved) reserved,sum(x.available) available,count(*) buckets from public.inventory_stock_balances x where x.organization_id=p.organization_id and x.product_id=p.id and x.location_id=p_location) b on true
 where p.organization_id=p_org and p.scope=p_scope and p.active and (r.product_id is not null or b.buckets>0) and (p_after is null or p.id>p_after)
 and (term='' or strpos(lower(concat_ws(' ',p.sku,p.name,p.barcode)),lower(term))>0)
 order by p.id limit p_limit) q;
 end if;return answer;
end $$;
create function public.inventory_register_read(p_org uuid,p_location uuid,p_scope text,p_kind text,p_after uuid default null,p_limit integer default 50,p_search text default '')
returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_register_read(p_org,p_location,p_scope,p_kind,p_after,p_limit,p_search); $$;
revoke all on function public.inventory_register_read(uuid,uuid,text,text,uuid,integer,text),codezero_private.inventory_register_read(uuid,uuid,text,text,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.inventory_register_read(uuid,uuid,text,text,uuid,integer,text),codezero_private.inventory_register_read(uuid,uuid,text,text,uuid,integer,text) to authenticated;
commit;