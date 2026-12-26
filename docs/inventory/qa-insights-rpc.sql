begin;
-- Read-only tenant-local signals. No model, external service, or automatic mutations.
create function codezero_private.inventory_insights(p_org uuid,p_location uuid,p_scope text,p_expiry_days integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); today date; result jsonb;
begin
 if actor is null or p_org is null or p_location is null or p_scope is null or p_scope not in ('assets','operations') or not codezero_private.inventory_can(p_org,p_location,p_scope,'view') then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_expiry_days is null or p_expiry_days not between 1 and 90 then raise exception 'invalid expiry horizon' using errcode='22023';end if;
 select (now() at time zone case when exists(select 1 from pg_catalog.pg_timezone_names tz where tz.name=b.timezone) then b.timezone else 'UTC' end)::date into today
 from public.inventory_locations l join public.tt_branches b on b.organization_id=l.organization_id and b.id=l.branch_id where l.organization_id=p_org and l.id=p_location;
 with stock as (
 select p.id,p.name,p.sku,p.unit_scale,p.tracks_lots,r.minimum_units,r.target_units,
 coalesce(sum(b.available) filter(where lot.expires_on is null or lot.expires_on>=today),0) usable,
 coalesce(sum(b.physical),0) physical
 from public.inventory_products p join public.inventory_reorder_policies r on r.organization_id=p.organization_id and r.product_id=p.id and r.location_id=p_location
 left join public.inventory_stock_balances b on b.organization_id=p.organization_id and b.product_id=p.id and b.location_id=p_location
 left join public.inventory_lots lot on lot.organization_id=b.organization_id and lot.product_id=b.product_id and lot.id=b.lot_id
 where p.organization_id=p_org and p.scope=p_scope and p.active
 group by p.id,p.name,p.sku,p.unit_scale,p.tracks_lots,r.minimum_units,r.target_units
 ), position as (
 select s.*,coalesce((select sum(pl.ordered-pl.received) from public.inventory_purchase_lines pl join public.inventory_purchase_orders po on po.organization_id=pl.organization_id and po.id=pl.order_id
 where pl.organization_id=p_org and pl.product_id=s.id and po.location_id=p_location and po.status in ('approved','partial') and po.expected_on>=today),0) purchase_inbound,
 coalesce((select sum(t.remaining) from public.inventory_transfers t left join public.inventory_lots lot on lot.organization_id=t.organization_id and lot.product_id=t.product_id and lot.id=t.lot_id where t.organization_id=p_org and t.product_id=s.id and t.destination_id=p_location and (lot.expires_on is null or lot.expires_on>=today)),0) transfer_inbound
 from stock s
 ), alerts as (
 select case when usable=0 then 'out_of_stock' when usable<=minimum_units then 'low_stock' else 'excess_stock' end kind,
 case when usable=0 then 1 when usable<=minimum_units then 2 else 4 end priority,
 id entity_id,name, jsonb_build_object('sku',sku,'unit_scale',unit_scale,'usable',usable,'physical',physical,'minimum',minimum_units,'target',target_units,'purchase_inbound',purchase_inbound,'transfer_inbound',transfer_inbound,'suggested_units',case when usable<=minimum_units then greatest(target_units-usable-purchase_inbound-transfer_inbound,0) else 0 end) facts
 from position where (usable<=minimum_units and target_units>0) or usable>target_units
 union all
 select case when lot.expires_on<today then 'expired_lot' else 'expiring_lot' end,case when lot.expires_on<today then 1 else 2 end,
 lot.id,p.name,jsonb_build_object('product_id',p.id,'lot_code',lot.lot_code,'expires_on',lot.expires_on,'physical',b.physical,'unit_scale',p.unit_scale)
 from public.inventory_stock_balances b join public.inventory_lots lot on lot.organization_id=b.organization_id and lot.product_id=b.product_id and lot.id=b.lot_id
 join public.inventory_products p on p.organization_id=b.organization_id and p.id=b.product_id
 where b.organization_id=p_org and b.location_id=p_location and b.physical>0 and p.scope=p_scope and p.active and lot.expires_on<=today+p_expiry_days
 union all
 select 'overdue_loan',1,a.id,a.name,jsonb_build_object('tag',a.tag,'due_at',c.due_at)
 from public.inventory_asset_custody c join public.inventory_assets a on a.organization_id=c.organization_id and a.id=c.asset_id
 where p_scope='assets' and c.organization_id=p_org and c.location_id=p_location and c.status='loaned' and c.due_at<now()
 union all
 select 'maintenance_due',2,j.id,a.name,jsonb_build_object('asset_id',a.id,'tag',a.tag,'scheduled_at',j.scheduled_at,'status',j.status)
 from public.inventory_maintenance_jobs j join public.inventory_asset_custody c on c.organization_id=j.organization_id and c.asset_id=j.asset_id
 join public.inventory_assets a on a.organization_id=j.organization_id and a.id=j.asset_id
 where p_scope='assets' and j.organization_id=p_org and c.location_id=p_location and c.status<>'retired' and j.status in ('scheduled','in_progress') and j.scheduled_at<=now()
 union all
 select 'supplier_order_overdue',2,po.id,s.name,jsonb_build_object('expected_on',po.expected_on,'remaining_units',sum(pl.ordered-pl.received),'product_id',p.id,'unit_scale',p.unit_scale)
 from public.inventory_purchase_orders po join public.inventory_purchase_lines pl on pl.organization_id=po.organization_id and pl.order_id=po.id
 join public.inventory_products p on p.organization_id=pl.organization_id and p.id=pl.product_id join public.inventory_suppliers s on s.organization_id=po.organization_id and s.id=po.supplier_id
 where po.organization_id=p_org and po.location_id=p_location and po.status in ('approved','partial') and po.expected_on<today and pl.ordered>pl.received and p.scope=p_scope
 group by po.id,s.name,po.expected_on,p.id,p.unit_scale
 ), transfers as (
 -- Conservative: only non-lot products, source remains at its own target, both locations visible.
 select t.id product_id,t.name,src.location_id source_id,l.name source_name,
 least(greatest(t.target_units-t.usable-t.purchase_inbound-t.transfer_inbound,0),greatest(coalesce(sum(b.available),0)-src.target_units,0)) quantity,t.unit_scale
 from position t join public.inventory_reorder_policies src on src.organization_id=p_org and src.product_id=t.id and src.location_id<>p_location
 join public.inventory_locations l on l.organization_id=src.organization_id and l.id=src.location_id
 left join public.inventory_stock_balances b on b.organization_id=src.organization_id and b.location_id=src.location_id and b.product_id=src.product_id
 where not t.tracks_lots and t.usable<=t.minimum_units and codezero_private.inventory_can(p_org,src.location_id,p_scope,'view')
 group by t.id,t.name,src.location_id,l.name,t.target_units,t.usable,t.purchase_inbound,t.transfer_inbound,src.target_units,t.unit_scale
 ), movement as (
 select p.id,p.name,p.unit_scale,sum(e.quantity) filter(where e.kind in ('sale','consume','fulfill')) demand_units,
 sum(e.quantity) filter(where e.kind='waste') waste_units,count(*) movement_count
 from public.inventory_stock_events e join public.inventory_products p on p.organization_id=e.organization_id and p.id=e.product_id
 where e.organization_id=p_org and e.location_id=p_location and p.scope=p_scope and e.effective_at>=now()-interval '30 days' and e.effective_at<=now()
 group by p.id,p.name,p.unit_scale
 )
 select jsonb_build_object('as_of',now(),'local_date',today,'location_id',p_location,'scope',p_scope,'alert_count',(select count(*) from alerts),
 'alerts',(select coalesce(jsonb_agg(to_jsonb(a) order by a.priority,a.kind,a.entity_id,a.facts->>'product_id'),'[]'::jsonb) from (select * from alerts order by priority,kind,entity_id,facts->>'product_id' limit 200) a),
 'transfer_candidates',(select coalesce(jsonb_agg(to_jsonb(t) order by t.product_id,t.quantity desc,t.source_id),'[]'::jsonb) from (select * from transfers where quantity>0 order by product_id,quantity desc,source_id limit 100) t),
 'activity_30d',(select coalesce(jsonb_agg(to_jsonb(m) order by coalesce(m.demand_units,0) desc,m.id),'[]'::jsonb) from (select * from movement order by coalesce(demand_units,0) desc,id limit 100) m),
 'read_only',true) into result;
 return result;
end $$;
create function public.inventory_insights(p_org uuid,p_location uuid,p_scope text,p_expiry_days integer default 30)
returns jsonb language sql stable security invoker set search_path='' as $$
 select codezero_private.inventory_insights(p_org,p_location,p_scope,p_expiry_days);
$$;
revoke all on function codezero_private.inventory_insights(uuid,uuid,text,integer),public.inventory_insights(uuid,uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_insights(uuid,uuid,text,integer),public.inventory_insights(uuid,uuid,text,integer) to authenticated;
commit;