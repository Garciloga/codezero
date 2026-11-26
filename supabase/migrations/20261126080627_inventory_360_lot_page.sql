-- Inventory 360° — paginated lot reads (FEFO order, with total).
-- DRAFT migration. Do not apply directly: the coordinator regenerates the real
-- timestamp with `supabase migration new inventory_360_lot_page` at integration
-- time and renames this file. Do not edit older migrations.
--
-- Problem (block3-report.md §7): `inventory_lot_read` only accepts p_limit
-- (1–100), with no cursor and no total; `lib/inventory/lots.mjs` reads at most
-- 100 lots and the UI has no way to reach the rest.
-- This migration adds `inventory_lot_page` (private definer + public invoker
-- wrapper) and leaves `inventory_lot_read` and `inventory_lot_search`
-- untouched for rollback. Same authorization (`inventory_can` view), same
-- product-exists/tracks-lots check, same row shape, same FEFO order
-- (expires_on nulls last, lot_code, id). Only pagination is added.
--
-- Cursor: the lot id (uuid) of the last lot of the previous page. It is
-- resolved to (expires_on, lot_code) and rejected with 22023 when it is not a
-- lot of this product, following the cursor pattern of
-- 20261125213602_inventory_360_incident_and_settings_pagination.sql. The
-- after-cursor predicate handles the NULLS LAST expiry explicitly: rows with
-- a null expiry sort after every dated row.
--
-- Index: `inventory_lots` had no page index (only the PK and the unique
-- (organization_id, product_id, lot_code)). `inventory_lots_product_page_idx`
-- serves the where + FEFO order of this query (and of `inventory_lot_read` /
-- `inventory_lot_search`, which order the same way). EXPLAIN and QA execution
-- are NOT RUN (B2: no Supabase QA access in this round).

begin;

create index inventory_lots_product_page_idx
  on public.inventory_lots (organization_id, product_id, expires_on, lot_code, id);

create function codezero_private.inventory_lot_page(
  p_org uuid, p_location uuid, p_scope text, p_product uuid, p_after uuid, p_limit integer
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  cursor_exp date;
  cursor_code text;
begin
  if actor is null or p_org is null or p_location is null or p_product is null or p_scope is null or p_scope not in ('assets','operations')
    or not codezero_private.inventory_can(p_org, p_location, p_scope, 'view') then
    raise exception 'inventory access denied' using errcode = '42501';
  end if;
  if p_limit is null or p_limit not between 1 and 100 then
    raise exception 'invalid lot page' using errcode = '22023';
  end if;
  if not exists(select 1 from public.inventory_products p where p.organization_id = p_org and p.id = p_product and p.scope = p_scope and p.active and p.tracks_lots) then
    raise exception 'invalid lot page' using errcode = '22023';
  end if;

  if p_after is not null then
    select l.expires_on, l.lot_code into cursor_exp, cursor_code
    from public.inventory_lots l
    where l.organization_id = p_org and l.product_id = p_product and l.id = p_after;
    if not found then raise exception 'invalid lot page' using errcode = '22023'; end if;
  end if;

  return (
    with candidates as materialized (
      select l.id, l.lot_code, l.expires_on,
        (l.expires_on is not null and l.expires_on < current_date) expired,
        coalesce(b.physical, 0) physical, coalesce(b.reserved, 0) reserved, coalesce(b.available, 0) available
      from public.inventory_lots l
      left join public.inventory_stock_balances b on b.organization_id = l.organization_id and b.product_id = l.product_id and b.lot_id = l.id and b.location_id = p_location
      where l.organization_id = p_org and l.product_id = p_product
        and (p_after is null or case
          when cursor_exp is null then l.expires_on is null and (l.lot_code, l.id) > (cursor_code, p_after)
          else l.expires_on is null or l.expires_on > cursor_exp
            or (l.expires_on = cursor_exp and (l.lot_code, l.id) > (cursor_code, p_after))
        end)
      order by l.expires_on nulls last, l.lot_code, l.id
      limit (p_limit + 1)
    ), page as (
      select * from candidates order by expires_on nulls last, lot_code, id limit p_limit
    )
    select jsonb_build_object(
      'items', coalesce(jsonb_agg(to_jsonb(p) order by p.expires_on nulls last, p.lot_code, p.id), '[]'::jsonb),
      'total', (select count(*) from public.inventory_lots l where l.organization_id = p_org and l.product_id = p_product),
      'next_cursor', case when (select count(*) from candidates) > p_limit
        then (select id from page order by expires_on desc nulls first, lot_code desc, id desc limit 1) end
    )
    from page p
  );
end $$;

create function public.inventory_lot_page(
  p_org uuid, p_location uuid, p_scope text, p_product uuid, p_after uuid default null, p_limit integer default 50
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select codezero_private.inventory_lot_page(p_org, p_location, p_scope, p_product, p_after, p_limit);
$$;

revoke all on function public.inventory_lot_page(uuid,uuid,text,uuid,uuid,integer),
  codezero_private.inventory_lot_page(uuid,uuid,text,uuid,uuid,integer)
from public, anon, authenticated, service_role;
grant execute on function public.inventory_lot_page(uuid,uuid,text,uuid,uuid,integer),
  codezero_private.inventory_lot_page(uuid,uuid,text,uuid,uuid,integer)
to authenticated;

commit;
