-- Inventory 360° — paginated purchase receipts.
-- DRAFT migration. Do not apply directly: the coordinator regenerates the real
-- timestamp with `supabase migration new inventory_360_purchase_receipts_page`
-- at integration time and renames this file. Do not edit older migrations.
--
-- Problem (block3-report.md §7): `inventory_purchase_read` aggregates the
-- receipt history of an order with no limit
-- (20261125024359_inventory_360_purchase_multiline_rpc.sql:110-112). An order
-- received in many partial deliveries returns every receipt in one response.
-- This migration does two things, both additive in behavior:
-- 1. Adds `inventory_purchase_receipts_page` (private definer + public invoker
--    wrapper): cursor page + total over the receipts of one order, same order
--    (received_at desc, id desc), same row shape, same authorization as
--    `inventory_purchase_read` (order exists, scope from its lines,
--    `inventory_can` view; receipts carry no costs, so no view_cost check,
--    exactly as in the legacy reader).
-- 2. Redefines `codezero_private.inventory_purchase_read` (same signature, so
--    the public wrapper is untouched) so its `receipts` array is capped at the
--    first 50 rows and the response gains `receipt_total` and
--    `receipts_next_cursor` (the id of the 50th receipt, only when more than
--    50 exist). Lines, supplier, permissions and every other field are
--    byte-identical to the previous body; only the receipts subquery changes.
--    The rest of the order detail is already bounded (at most 50 lines by the
--    create/line-set guards), so the receipt history was the only unbounded
--    aggregate in this reader.
--
-- Cursor: the receipt id (uuid) of the last receipt of the previous page,
-- resolved to received_at and rejected with 22023 when it is not a receipt of
-- this order, following the cursor pattern of
-- 20261125213602_inventory_360_incident_and_settings_pagination.sql.
--
-- Index: `inventory_purchase_receipts` had no (organization_id, order_id)
-- index (only its PK on id). `inventory_purchase_receipts_order_page_idx`
-- serves the where + order of both the new page RPC and the capped subquery.
-- EXPLAIN and QA execution are NOT RUN (B2: no Supabase QA access).

begin;

create index inventory_purchase_receipts_order_page_idx
  on public.inventory_purchase_receipts (organization_id, order_id, received_at desc, id desc);

create function codezero_private.inventory_purchase_receipts_page(
  p_org uuid, p_order uuid, p_after uuid, p_limit integer
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  o public.inventory_purchase_orders%rowtype;
  scope_key text;
  cursor_at timestamptz;
begin
  select * into o from public.inventory_purchase_orders where organization_id = p_org and id = p_order;
  if actor is null or not found then raise exception 'inventory access denied' using errcode = '42501'; end if;
  select min(p.scope) into scope_key from public.inventory_purchase_lines l join public.inventory_products p on p.organization_id = l.organization_id and p.id = l.product_id where l.organization_id = p_org and l.order_id = p_order;
  if scope_key is null or not codezero_private.inventory_can(p_org, o.location_id, scope_key, 'view') then raise exception 'inventory access denied' using errcode = '42501'; end if;
  if p_limit is null or p_limit not between 1 and 100 then raise exception 'invalid receipts page' using errcode = '22023'; end if;

  if p_after is not null then
    select r.received_at into cursor_at
    from public.inventory_purchase_receipts r
    where r.organization_id = p_org and r.order_id = p_order and r.id = p_after;
    if not found then raise exception 'invalid receipts page' using errcode = '22023'; end if;
  end if;

  return (
    with candidates as materialized (
      select r.id, r.line_id, r.quantity, r.lot_id, r.delivery_reference, r.received_at,
        (select coalesce(nullif(m.display_name, ''), 'Colaborador') from public.organization_memberships m where m.organization_id = p_org and m.user_id = r.received_by) received_by
      from public.inventory_purchase_receipts r
      where r.organization_id = p_org and r.order_id = p_order
        and (p_after is null or (r.received_at, r.id) < (cursor_at, p_after))
      order by r.received_at desc, r.id desc
      limit (p_limit + 1)
    ), page as (
      select * from candidates order by received_at desc, id desc limit p_limit
    )
    select jsonb_build_object(
      'items', coalesce(jsonb_agg(to_jsonb(p) order by p.received_at desc, p.id desc), '[]'::jsonb),
      'total', (select count(*) from public.inventory_purchase_receipts r where r.organization_id = p_org and r.order_id = p_order),
      'next_cursor', case when (select count(*) from candidates) > p_limit
        then (select id from page order by received_at, id limit 1) end
    )
    from page p
  );
end $$;

create function public.inventory_purchase_receipts_page(
  p_org uuid, p_order uuid, p_after uuid default null, p_limit integer default 50
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select codezero_private.inventory_purchase_receipts_page(p_org, p_order, p_after, p_limit);
$$;

revoke all on function public.inventory_purchase_receipts_page(uuid,uuid,uuid,integer),
  codezero_private.inventory_purchase_receipts_page(uuid,uuid,uuid,integer)
from public, anon, authenticated, service_role;
grant execute on function public.inventory_purchase_receipts_page(uuid,uuid,uuid,integer),
  codezero_private.inventory_purchase_receipts_page(uuid,uuid,uuid,integer)
to authenticated;

-- Redefinition of the private reader (same signature). The public wrapper
-- `inventory_purchase_read(uuid,uuid)` is unchanged and keeps working.
-- Only the receipts subquery changes: first 50 rows + receipt_total +
-- receipts_next_cursor. Everything else is the body of
-- 20261125024359_inventory_360_purchase_multiline_rpc.sql, unchanged.
create or replace function codezero_private.inventory_purchase_read(p_org uuid, p_order uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid(); o public.inventory_purchase_orders%rowtype; scope_key text; cost_ok boolean; answer jsonb;
begin
 select * into o from public.inventory_purchase_orders where organization_id = p_org and id = p_order;
 if actor is null or not found then raise exception 'inventory access denied' using errcode = '42501'; end if;
 select min(p.scope) into scope_key from public.inventory_purchase_lines l join public.inventory_products p on p.organization_id = l.organization_id and p.id = l.product_id where l.organization_id = p_org and l.order_id = p_order;
 if scope_key is null or not codezero_private.inventory_can(p_org, o.location_id, scope_key, 'view') then raise exception 'inventory access denied' using errcode = '42501'; end if;
 cost_ok := codezero_private.inventory_can(p_org, o.location_id, scope_key, 'view_cost');
 select jsonb_build_object('id', o.id, 'status', o.status, 'currency', o.currency, 'expected_on', o.expected_on, 'created_at', o.created_at, 'approved_at', o.approved_at, 'location_id', o.location_id, 'scope', scope_key,
  'supplier', (select jsonb_build_object('id', s.id, 'name', s.name, 'lead_days', s.lead_days, 'payment_terms', case when cost_ok then s.payment_terms end) from public.inventory_suppliers s where s.organization_id = p_org and s.id = o.supplier_id),
  'requested_by', (select coalesce(nullif(m.display_name, ''), 'Colaborador') from public.organization_memberships m where m.organization_id = p_org and m.user_id = o.requested_by),
  'approved_by', (select coalesce(nullif(m.display_name, ''), 'Colaborador') from public.organization_memberships m where m.organization_id = p_org and m.user_id = o.approved_by),
  'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'product_id', l.product_id, 'product_name', p.name, 'sku', p.sku, 'unit', p.unit, 'unit_scale', p.unit_scale, 'tracks_lots', p.tracks_lots, 'ordered', l.ordered, 'received', l.received,
    'unit_cost_minor', case when cost_ok then l.unit_cost_minor end,
    'terms', (select jsonb_build_object('pack_units', t.pack_units, 'minimum_units', t.minimum_units, 'lead_days', t.lead_days, 'supplier_sku', t.supplier_sku) from public.inventory_product_suppliers t where t.organization_id = p_org and t.product_id = l.product_id and t.supplier_id = o.supplier_id)) order by p.name, l.id), '[]'::jsonb)
    from public.inventory_purchase_lines l join public.inventory_products p on p.organization_id = l.organization_id and p.id = l.product_id where l.organization_id = p_org and l.order_id = o.id),
  'receipts', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'line_id', r.line_id, 'quantity', r.quantity, 'lot_id', r.lot_id, 'delivery_reference', r.delivery_reference, 'received_at', r.received_at,
    'received_by', (select coalesce(nullif(m.display_name, ''), 'Colaborador') from public.organization_memberships m where m.organization_id = p_org and m.user_id = r.received_by)) order by r.received_at desc, r.id), '[]'::jsonb)
    from (select * from public.inventory_purchase_receipts r where r.organization_id = p_org and r.order_id = o.id order by r.received_at desc, r.id limit 50) r),
  'receipt_total', (select count(*) from public.inventory_purchase_receipts r where r.organization_id = p_org and r.order_id = o.id),
  'receipts_next_cursor', case when (select count(*) from public.inventory_purchase_receipts r where r.organization_id = p_org and r.order_id = o.id) > 50
    then (select id from public.inventory_purchase_receipts r where r.organization_id = p_org and r.order_id = o.id order by r.received_at desc, r.id offset 49 limit 1) end,
  'can_edit', o.status = 'draft' and cost_ok and codezero_private.inventory_can(p_org, o.location_id, scope_key, 'operate'),
  'can_submit', o.status = 'draft' and codezero_private.inventory_can(p_org, o.location_id, scope_key, 'operate'),
  'can_approve', o.status = 'submitted' and o.requested_by <> actor and cost_ok and codezero_private.inventory_can(p_org, o.location_id, scope_key, 'approve'),
  'can_cancel', o.status in ('draft','submitted','approved') and not exists(select 1 from public.inventory_purchase_receipts r where r.organization_id = p_org and r.order_id = o.id) and codezero_private.inventory_can(p_org, o.location_id, scope_key, 'approve'),
  'can_receive', o.status in ('approved','partial') and codezero_private.inventory_can(p_org, o.location_id, scope_key, 'operate')) into answer;
 return answer;
end $$;

commit;
