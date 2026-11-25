begin;
-- Explicitly disallow premature approval. Cancellation after a valid approval retains evidence.
alter table public.inventory_purchase_orders add constraint inventory_purchase_approval_stage
check(status not in ('draft','submitted') or approved_by is null);
-- One row per stock bucket; figures use integer smallest-base units.
-- The date window is [from,to); no demand is invented for empty history.
-- Fulfill is reported separately because it may be either a sale or a consumption.
create function codezero_private.inventory_consumption_summary(p_org uuid,p_from timestamptz,p_to timestamptz)
returns table(product_id uuid,location_id uuid,sales numeric,consumption numeric,reservation_fulfilled numeric,waste numeric,customer_returns numeric,received numeric,dispatches numeric,transfer_receipts numeric,movement_count bigint)
language plpgsql stable security invoker set search_path='' as $$
begin
 if p_org is null or p_from is null or p_to is null or p_from>=p_to then raise exception 'invalid reporting scope' using errcode='22023';end if;
 return query
 select e.product_id,e.location_id,
 coalesce(sum(e.quantity) filter(where e.kind='sale'),0),
 coalesce(sum(e.quantity) filter(where e.kind='consume'),0),
 coalesce(sum(e.quantity) filter(where e.kind='fulfill'),0),
 coalesce(sum(e.quantity) filter(where e.kind='waste'),0),
 coalesce(sum(e.quantity) filter(where e.kind='customer_return'),0),
 coalesce(sum(e.quantity) filter(where e.kind='receive'),0),
 coalesce(sum(e.quantity) filter(where e.kind='dispatch'),0),
 coalesce(sum(e.quantity) filter(where e.kind='transfer_receive'),0),count(*)
 from public.inventory_stock_events e where e.organization_id=p_org and e.effective_at>=p_from and e.effective_at<p_to
 group by e.product_id,e.location_id;
end $$;
revoke all on function codezero_private.inventory_consumption_summary(uuid,timestamptz,timestamptz) from public,anon,authenticated,service_role;
commit;