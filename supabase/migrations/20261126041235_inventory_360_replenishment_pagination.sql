-- Inventory 360° — paginated replenishment (Nara Inventory Intelligence).
-- Generated with: supabase migration new inventory_360_replenishment_pagination
-- Source: reviewed candidate qa-replenishment-pagination-candidate.sql (PR #778).
-- Adds inventory_replenishment_page (public invoker wrapper + private definer).
-- The original inventory_replenishment RPC stays intact for rollback.
-- Explicit transaction boundaries (same pattern as 20261125033229_audit_replenishment).
-- Do not edit older migrations.

begin;

create function codezero_private.inventory_replenishment_page(p_org uuid,p_location uuid,p_scope text,p_after uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); today date; result jsonb;
begin
 if actor is null or p_org is null or p_location is null or p_scope is null or p_scope not in ('assets','operations') or not codezero_private.inventory_can(p_org,p_location,p_scope,'view') then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'invalid replenishment page size' using errcode='22023';end if;
 select (now() at time zone case when exists(select 1 from pg_catalog.pg_timezone_names tz where tz.name=b.timezone) then b.timezone else 'UTC' end)::date into today
 from public.inventory_locations l join public.tt_branches b on b.organization_id=l.organization_id and b.id=l.branch_id where l.organization_id=p_org and l.id=p_location;
 with eligible as materialized (
  select p.id,p.name,p.sku,p.unit,p.unit_scale,p.tracks_lots from public.inventory_products p
  where p.organization_id=p_org and p.scope=p_scope and p.active and (
   exists(select 1 from public.inventory_reorder_policies r where r.organization_id=p_org and r.product_id=p.id and r.location_id=p_location)
   or exists(select 1 from public.inventory_stock_balances b where b.organization_id=p_org and b.product_id=p.id and b.location_id=p_location and b.physical>0)
   or exists(select 1 from public.inventory_stock_events e where e.organization_id=p_org and e.product_id=p.id and e.location_id=p_location and e.effective_at>=now()-interval '90 days'))
 ), remaining as materialized (
  select * from eligible where p_after is null or id>p_after order by id limit (p_limit+1)
 ), candidates as (
  select * from remaining order by id limit p_limit
 ), base as (
  select c.*,r.minimum_units,r.target_units,coalesce(r.safety_units,0) safety_units,r.lead_days policy_lead,
  coalesce((select sum(b.physical) from public.inventory_stock_balances b where b.organization_id=p_org and b.product_id=c.id and b.location_id=p_location),0) physical,
  coalesce((select sum(b.reserved) from public.inventory_stock_balances b where b.organization_id=p_org and b.product_id=c.id and b.location_id=p_location),0) reserved,
  coalesce((select sum(b.available) from public.inventory_stock_balances b left join public.inventory_lots lot on lot.organization_id=b.organization_id and lot.product_id=b.product_id and lot.id=b.lot_id
    where b.organization_id=p_org and b.product_id=c.id and b.location_id=p_location and (lot.expires_on is null or lot.expires_on>=today)),0) usable,
  coalesce((select sum(e.quantity) from public.inventory_stock_events e where e.organization_id=p_org and e.product_id=c.id and e.location_id=p_location and e.kind in ('sale','consume','fulfill') and e.effective_at>=now()-interval '30 days' and e.effective_at<=now()),0) demand_30,
  coalesce((select sum(e.quantity) from public.inventory_stock_events e where e.organization_id=p_org and e.product_id=c.id and e.location_id=p_location and e.kind in ('sale','consume','fulfill') and e.effective_at>=now()-interval '90 days' and e.effective_at<=now()),0) demand_90,
  (select least(90,greatest(1,(today-min(e.effective_at)::date)))::int from public.inventory_stock_events e where e.organization_id=p_org and e.product_id=c.id and e.location_id=p_location) history_days,
  coalesce((select sum(pl.ordered-pl.received) from public.inventory_purchase_lines pl join public.inventory_purchase_orders po on po.organization_id=pl.organization_id and po.id=pl.order_id
    where pl.organization_id=p_org and pl.product_id=c.id and po.location_id=p_location and po.status in ('approved','partial')),0) inbound_purchase,
  coalesce((select sum(t.remaining) from public.inventory_transfers t left join public.inventory_lots lot on lot.organization_id=t.organization_id and lot.product_id=t.product_id and lot.id=t.lot_id where t.organization_id=p_org and t.product_id=c.id and t.destination_id=p_location and (t.lot_id is null or (lot.id is not null and (lot.expires_on is null or lot.expires_on>=today)))),0) inbound_transfer,
  (select jsonb_build_object('supplier_id',s.id,'name',s.name,'lead_days',coalesce(t.lead_days,s.lead_days),'pack_units',t.pack_units,'minimum_units',t.minimum_units)
    from public.inventory_product_suppliers t join public.inventory_suppliers s on s.organization_id=t.organization_id and s.id=t.supplier_id and s.active
    where t.organization_id=p_org and t.product_id=c.id order by coalesce(t.lead_days,s.lead_days) nulls last,s.name limit 1) best_supplier
  from candidates c left join public.inventory_reorder_policies r on r.organization_id=p_org and r.product_id=c.id and r.location_id=p_location
 ), calc as (
  select b.*,
  case when b.history_days is null or b.demand_90=0 then null else round(b.demand_90::numeric/b.history_days,3) end daily_demand,
  coalesce(b.policy_lead,(b.best_supplier->>'lead_days')::int) lead_days,
  b.usable+b.inbound_purchase+b.inbound_transfer position
  from base b
 ), plan as (
  select c.*,
  case when c.daily_demand is null or c.lead_days is null then null else ceil(c.daily_demand*c.lead_days)::bigint+c.safety_units end reorder_point,
  case when c.daily_demand is null then null else round(c.usable/c.daily_demand,1) end days_of_cover
  from calc c
 ), need as (
  select p.*,
  case when p.target_units is null then 0
   when (p.reorder_point is not null and p.position<=p.reorder_point) or (p.minimum_units is not null and p.usable<=p.minimum_units)
   then greatest(p.target_units-p.position,coalesce(p.reorder_point,0)-p.position,0) else 0 end need_units
  from plan p
 ), surplus as (
  select n.id,
  coalesce(sum(greatest(coalesce(bb.available,0)-src.target_units,0)) filter(where not n.tracks_lots),0) surplus_units,
  (select jsonb_build_object('location_id',x.location_id,'name',x.name,'units',x.units) from (
    select src2.location_id,l.name,greatest(coalesce(sum(b2.available),0)-src2.target_units,0) units
    from public.inventory_reorder_policies src2 join public.inventory_locations l on l.organization_id=src2.organization_id and l.id=src2.location_id
    left join public.inventory_stock_balances b2 on b2.organization_id=src2.organization_id and b2.location_id=src2.location_id and b2.product_id=src2.product_id
    where src2.organization_id=p_org and src2.product_id=n.id and src2.location_id<>p_location and not n.tracks_lots and codezero_private.inventory_can(p_org,src2.location_id,p_scope,'view')
    group by src2.location_id,l.name,src2.target_units order by 3 desc limit 1) x where x.units>0) best_source
  from need n
  left join public.inventory_reorder_policies src on src.organization_id=p_org and src.product_id=n.id and src.location_id<>p_location and codezero_private.inventory_can(p_org,src.location_id,p_scope,'view')
  left join lateral (select sum(b.available) available from public.inventory_stock_balances b where b.organization_id=p_org and b.location_id=src.location_id and b.product_id=n.id) bb on true
  group by n.id,n.tracks_lots
 ), products as (
  select n.id,n.name,n.sku,n.unit,n.unit_scale,n.tracks_lots,n.physical,n.reserved,n.usable,n.demand_30,n.demand_90,n.history_days,n.daily_demand,
  n.inbound_purchase,n.inbound_transfer,n.position,n.minimum_units,n.target_units,n.safety_units,n.lead_days,n.reorder_point,n.days_of_cover,n.need_units,n.best_supplier,
  s.surplus_units,s.best_source,
  case when n.history_days is null or n.history_days<14 then 'short_history' when n.demand_90=0 then 'no_demand'
   when n.demand_30*3>n.demand_90*1.25 then 'rising' when n.demand_30*3<n.demand_90*0.75 then 'falling' else 'stable' end trend,
  case when n.need_units>0 and s.best_source is not null and (s.best_source->>'units')::bigint>=n.need_units then 'transfer_first'
   when n.need_units>0 then 'purchase'
   when n.target_units is not null and n.target_units>0 and n.usable>n.target_units then 'review_excess'
   when n.physical>0 and n.demand_90=0 and coalesce(n.history_days,0)>=60 then 'low_rotation'
   when n.target_units is null then 'no_policy' else 'ok' end recommendation,
  (n.days_of_cover is not null and n.lead_days is not null and n.days_of_cover<n.lead_days) stockout_risk
  from need n join surplus s on s.id=n.id
 )
 select jsonb_build_object('as_of',now(),'local_date',today,'organization_id',p_org,'location_id',p_location,'scope',p_scope,'read_only',true,
  'product_count',(select count(*) from eligible),
  'has_more_products',(select count(*)>p_limit from remaining),
  'next_cursor',case when (select count(*)>p_limit from remaining) then (select id from candidates order by id desc limit 1) end,
  '_cursor_valid',p_after is null or exists(select 1 from eligible where id=p_after),
  'warranty_alert_days',case when p_scope='assets' then coalesce((select warranty_alert_days from public.inventory_settings where organization_id=p_org and scope=p_scope),30) else null end,
  'products',(select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) from products x),
  'warranties_expiring',case when p_scope='assets' then (select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'tag',a.tag,'name',a.name,'warranty_until',a.warranty_until) order by a.warranty_until),'[]'::jsonb)
    from public.inventory_assets a join public.inventory_asset_custody c on c.organization_id=a.organization_id and c.asset_id=a.id
    where a.organization_id=p_org and c.location_id=p_location and c.status<>'retired' and a.warranty_until between today and today+coalesce((select warranty_alert_days from public.inventory_settings where organization_id=p_org and scope=p_scope),30)) else '[]'::jsonb end,
  'transfers_pending',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'product',p.name,'unit_scale',p.unit_scale,'remaining',t.remaining,'direction',case when t.destination_id=p_location then 'inbound' else 'outbound' end) order by t.id),'[]'::jsonb)
    from public.inventory_transfers t join public.inventory_products p on p.organization_id=t.organization_id and p.id=t.product_id
    where t.organization_id=p_org and t.remaining>0 and p.scope=p_scope and (t.destination_id=p_location or t.source_id=p_location)),
  'count_differences',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'product',p.name,'unit_scale',p.unit_scale,'expected',s.snapshot_physical,'counted',s.counted_physical,'difference',s.counted_physical-s.snapshot_physical) order by s.created_at desc),'[]'::jsonb)
    from public.inventory_count_sessions s join public.inventory_products p on p.organization_id=s.organization_id and p.id=s.product_id
    where s.organization_id=p_org and s.location_id=p_location and p.scope=p_scope and s.status='submitted' and s.counted_physical<>s.snapshot_physical and s.counted_by<>actor and codezero_private.inventory_can(p_org,p_location,p_scope,'approve')),
  'inconsistencies',(select coalesce(jsonb_agg(jsonb_build_object('product',p.name,'lot_id',b.lot_id,'physical',b.physical,'ledger',coalesce(l.ledger,0)) ),'[]'::jsonb)
    from public.inventory_stock_balances b join public.inventory_products p on p.organization_id=b.organization_id and p.id=b.product_id
    left join lateral (select sum(case when e.kind in ('receive','customer_return','transfer_receive','adjust_in') then e.quantity when e.kind in ('sale','consume','fulfill','waste','supplier_return','dispatch','adjust_out') then -e.quantity else 0 end) ledger
      from public.inventory_stock_events e where e.organization_id=b.organization_id and e.product_id=b.product_id and e.location_id=b.location_id and e.lot_id is not distinct from b.lot_id) l on true
    where b.organization_id=p_org and b.location_id=p_location and p.scope=p_scope and (b.reserved>b.physical or b.physical<>coalesce(l.ledger,0)))
 ) into result;
 if not (result->>'_cursor_valid')::boolean then raise exception 'invalid replenishment cursor' using errcode='22023';end if;
 return result-'_cursor_valid';
end $$;

create function public.inventory_replenishment_page(p_org uuid,p_location uuid,p_scope text,p_after uuid default null,p_limit integer default 100)
returns jsonb language sql stable security invoker set search_path='' as $$
 select codezero_private.inventory_replenishment_page(p_org,p_location,p_scope,p_after,p_limit);
$$;
revoke all on function public.inventory_replenishment_page(uuid,uuid,text,uuid,integer),codezero_private.inventory_replenishment_page(uuid,uuid,text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.inventory_replenishment_page(uuid,uuid,text,uuid,integer),codezero_private.inventory_replenishment_page(uuid,uuid,text,uuid,integer) to authenticated;

commit;
