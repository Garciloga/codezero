-- Inventory 360° — paginated insight alerts (Nara Inventory Intelligence).
-- DRAFT migration. Do not apply directly: the coordinator regenerates the real
-- timestamp with `supabase migration new inventory_360_insights_alerts_pagination`
-- at integration time and renames this file. Do not edit older migrations.
--
-- Problem (block3-report.md §6, block5-report.md M2): `inventory_insights`
-- truncates alerts to 200 with no way to read the rest; `lib/inventory/intelligence.mjs`
-- exposes `hasMoreAlerts` but no page exists.
-- This migration adds `inventory_insights_alerts_page` (private definer + public
-- invoker wrapper) and leaves `inventory_insights` untouched for rollback.
-- It reuses the exact alerts CTE of 20261124190016_inventory_360_insights_rpc.sql
-- (same unions, same ordering, same authorization); only the 200-row cap is
-- replaced by a cursor page plus a total.
--
-- Cursor: the last alert of the previous page, identified by (entity_id,
-- facts->>'product_id'). Two alerts can share one entity_id (an overdue
-- supplier order lists one alert per product line), so the cursor needs both
-- UUIDs: p_after (entity_id) and p_after_product (facts.product_id, null when
-- the alert carries no product_id). The cursor is resolved against the
-- recomputed alerts CTE and rejected with 22023 when it does not match exactly
-- one alert, following the cursor pattern of
-- 20261125213602_inventory_360_incident_and_settings_pagination.sql.
-- Ordering is (priority, kind, entity_id, facts->>'product_id') with NULLS LAST
-- for product_id, exactly as in `inventory_insights`, so pages are stable and
-- disjoint. `total` (== `alert_count`) counts the whole alerts CTE.
-- Cost note: each page call recomputes the alerts CTE (materialized once per
-- call). That is the same cost as one `inventory_insights` call; there is no
-- cheaper precomputed alert table. EXPLAIN and QA execution are NOT RUN (B2:
-- no Supabase QA access in this round).

begin;

create function codezero_private.inventory_insights_alerts_page(
  p_org uuid, p_location uuid, p_scope text, p_expiry_days integer,
  p_after uuid, p_after_product uuid, p_limit integer
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  today date;
  result jsonb;
begin
  if actor is null or p_org is null or p_location is null or p_scope is null or p_scope not in ('assets','operations')
    or not codezero_private.inventory_can(p_org, p_location, p_scope, 'view') then
    raise exception 'inventory access denied' using errcode = '42501';
  end if;
  if p_expiry_days is null or p_expiry_days not between 1 and 90 then
    raise exception 'invalid expiry horizon' using errcode = '22023';
  end if;
  if p_limit is null or p_limit not between 1 and 100 then
    raise exception 'invalid alerts page' using errcode = '22023';
  end if;
  select (now() at time zone case when exists(select 1 from pg_catalog.pg_timezone_names tz where tz.name = b.timezone) then b.timezone else 'UTC' end)::date into today
    from public.inventory_locations l join public.tt_branches b on b.organization_id = l.organization_id and b.id = l.branch_id
    where l.organization_id = p_org and l.id = p_location;

  with stock as (
    select p.id, p.name, p.sku, p.unit_scale, p.tracks_lots, r.minimum_units, r.target_units,
      coalesce(sum(b.available) filter(where lot.expires_on is null or lot.expires_on >= today), 0) usable,
      coalesce(sum(b.physical), 0) physical
    from public.inventory_products p
    join public.inventory_reorder_policies r on r.organization_id = p.organization_id and r.product_id = p.id and r.location_id = p_location
    left join public.inventory_stock_balances b on b.organization_id = p.organization_id and b.product_id = p.id and b.location_id = p_location
    left join public.inventory_lots lot on lot.organization_id = b.organization_id and lot.product_id = b.product_id and lot.id = b.lot_id
    where p.organization_id = p_org and p.scope = p_scope and p.active
    group by p.id, p.name, p.sku, p.unit_scale, p.tracks_lots, r.minimum_units, r.target_units
  ), position as (
    select s.*,
      coalesce((select sum(pl.ordered - pl.received) from public.inventory_purchase_lines pl join public.inventory_purchase_orders po on po.organization_id = pl.organization_id and po.id = pl.order_id
        where pl.organization_id = p_org and pl.product_id = s.id and po.location_id = p_location and po.status in ('approved','partial') and po.expected_on >= today), 0) purchase_inbound,
      coalesce((select sum(t.remaining) from public.inventory_transfers t left join public.inventory_lots lot on lot.organization_id = t.organization_id and lot.product_id = t.product_id and lot.id = t.lot_id where t.organization_id = p_org and t.product_id = s.id and t.destination_id = p_location and (lot.expires_on is null or lot.expires_on >= today)), 0) transfer_inbound
    from stock s
  ), alerts as materialized (
    select case when usable = 0 then 'out_of_stock' when usable <= minimum_units then 'low_stock' else 'excess_stock' end kind,
      case when usable = 0 then 1 when usable <= minimum_units then 2 else 4 end priority,
      id entity_id, name, jsonb_build_object('sku', sku, 'unit_scale', unit_scale, 'usable', usable, 'physical', physical, 'minimum', minimum_units, 'target', target_units, 'purchase_inbound', purchase_inbound, 'transfer_inbound', transfer_inbound, 'suggested_units', case when usable <= minimum_units then greatest(target_units - usable - purchase_inbound - transfer_inbound, 0) else 0 end) facts
    from position where (usable <= minimum_units and target_units > 0) or usable > target_units
    union all
    select case when lot.expires_on < today then 'expired_lot' else 'expiring_lot' end, case when lot.expires_on < today then 1 else 2 end,
      lot.id, p.name, jsonb_build_object('product_id', p.id, 'lot_code', lot.lot_code, 'expires_on', lot.expires_on, 'physical', b.physical, 'unit_scale', p.unit_scale)
    from public.inventory_stock_balances b join public.inventory_lots lot on lot.organization_id = b.organization_id and lot.product_id = b.product_id and lot.id = b.lot_id
    join public.inventory_products p on p.organization_id = b.organization_id and p.id = b.product_id
    where b.organization_id = p_org and b.location_id = p_location and b.physical > 0 and p.scope = p_scope and p.active and lot.expires_on <= today + p_expiry_days
    union all
    select 'overdue_loan', 1, a.id, a.name, jsonb_build_object('tag', a.tag, 'due_at', c.due_at)
    from public.inventory_asset_custody c join public.inventory_assets a on a.organization_id = c.organization_id and a.id = c.asset_id
    where p_scope = 'assets' and c.organization_id = p_org and c.location_id = p_location and c.status = 'loaned' and c.due_at < now()
    union all
    select 'maintenance_due', 2, j.id, a.name, jsonb_build_object('asset_id', a.id, 'tag', a.tag, 'scheduled_at', j.scheduled_at, 'status', j.status)
    from public.inventory_maintenance_jobs j join public.inventory_asset_custody c on c.organization_id = j.organization_id and c.asset_id = j.asset_id
    join public.inventory_assets a on a.organization_id = j.organization_id and a.id = j.asset_id
    where p_scope = 'assets' and j.organization_id = p_org and c.location_id = p_location and c.status <> 'retired' and j.status in ('scheduled','in_progress') and j.scheduled_at <= now()
    union all
    select 'supplier_order_overdue', 2, po.id, s.name, jsonb_build_object('expected_on', po.expected_on, 'remaining_units', sum(pl.ordered - pl.received), 'product_id', p.id, 'unit_scale', p.unit_scale)
    from public.inventory_purchase_orders po join public.inventory_purchase_lines pl on pl.organization_id = po.organization_id and pl.order_id = po.id
    join public.inventory_products p on p.organization_id = pl.organization_id and p.id = pl.product_id join public.inventory_suppliers s on s.organization_id = po.organization_id and s.id = po.supplier_id
    where po.organization_id = p_org and po.location_id = p_location and po.status in ('approved','partial') and po.expected_on < today and pl.ordered > pl.received and p.scope = p_scope
    group by po.id, s.name, po.expected_on, p.id, p.unit_scale
  ), cursor_row as (
    select a.priority, a.kind, a.entity_id, a.facts->>'product_id' as product_id
    from alerts a
    where p_after is not null and a.entity_id = p_after
      and (a.facts->>'product_id')::uuid is not distinct from p_after_product
    order by a.priority, a.kind, a.entity_id, a.facts->>'product_id' desc limit 1
  ), candidates as materialized (
    select * from alerts
    where p_after is null
      or (priority, kind, entity_id, facts->>'product_id') > (select priority, kind, entity_id, product_id from cursor_row)
    order by priority, kind, entity_id, facts->>'product_id'
    limit (p_limit + 1)
  ), page as (
    select * from candidates order by priority, kind, entity_id, facts->>'product_id' limit p_limit
  )
  select jsonb_build_object(
    'as_of', now(), 'local_date', today, 'location_id', p_location, 'scope', p_scope,
    'alert_count', (select count(*) from alerts),
    'total', (select count(*) from alerts),
    'alerts', (select coalesce(jsonb_agg(to_jsonb(a) order by a.priority, a.kind, a.entity_id, a.facts->>'product_id'), '[]'::jsonb) from page a),
    'next_cursor', case when (select count(*) from candidates) > p_limit
      then (select entity_id from page order by priority desc, kind desc, entity_id desc, facts->>'product_id' desc nulls first limit 1) end,
    'next_cursor_product', case when (select count(*) from candidates) > p_limit
      then (select facts->>'product_id' from page order by priority desc, kind desc, entity_id desc, facts->>'product_id' desc nulls first limit 1) end,
    'has_more', (select count(*) from candidates) > p_limit,
    '_cursor_valid', p_after is null or exists(select 1 from cursor_row),
    'read_only', true
  ) into result;

  -- Same post-check pattern as inventory_replenishment_page (block1): the cursor
  -- is validated against the recomputed CTE and rejected after the build.
  if not (result->>'_cursor_valid')::boolean then
    raise exception 'invalid alerts page' using errcode = '22023';
  end if;
  return result - '_cursor_valid';
end $$;

create function public.inventory_insights_alerts_page(
  p_org uuid, p_location uuid, p_scope text, p_expiry_days integer default 30,
  p_after uuid default null, p_after_product uuid default null, p_limit integer default 50
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select codezero_private.inventory_insights_alerts_page(p_org, p_location, p_scope, p_expiry_days, p_after, p_after_product, p_limit);
$$;

revoke all on function public.inventory_insights_alerts_page(uuid,uuid,text,integer,uuid,uuid,integer),
  codezero_private.inventory_insights_alerts_page(uuid,uuid,text,integer,uuid,uuid,integer)
from public, anon, authenticated, service_role;
grant execute on function public.inventory_insights_alerts_page(uuid,uuid,text,integer,uuid,uuid,integer),
  codezero_private.inventory_insights_alerts_page(uuid,uuid,text,integer,uuid,uuid,integer)
to authenticated;

commit;
