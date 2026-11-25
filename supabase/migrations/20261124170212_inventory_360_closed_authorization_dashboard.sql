begin;
-- Private, closed-by-default authorization contract. No API grants in this migration.
-- Entitlement keys are provisional pending integration with the commercial capability catalog.
create function codezero_private.inventory_can(p_org uuid,p_location uuid,p_scope text,p_action text)
returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(
 p_scope in ('assets','operations') and p_action in ('view','operate','approve','view_cost') and
 exists (
 select 1 from public.organizations o
 join public.organization_memberships m on m.organization_id=o.id and m.user_id=auth.uid() and m.active
 join public.inventory_locations l on l.organization_id=o.id and l.id=p_location and l.active
 join public.tt_branches b on b.organization_id=o.id and b.id=l.branch_id and b.active
 where o.id=p_org and o.active and (
   exists(select 1 from public.platform_internal_organizations i where i.organization_id=o.id and i.platform_owner_id=m.user_id and i.enabled and m.role='owner')
   or (
     exists(select 1 from public.organization_module_entitlements e where e.organization_id=o.id and e.entitlement_key='inventory_'||p_scope and e.active and e.valid_until>now() and e.seat_limit>0)
     and exists(select 1 from public.organization_module_seats s where s.organization_id=o.id and s.entitlement_key='inventory_'||p_scope and s.user_id=m.user_id)
   )
 ) and (
 m.role in ('owner','admin') or exists(
  select 1 from public.inventory_location_grants g where g.organization_id=o.id and g.user_id=m.user_id and g.location_id=l.id and g.scope=p_scope and g.can_view
  and case p_action when 'view' then true when 'operate' then g.can_operate when 'approve' then g.can_approve when 'view_cost' then g.can_view_cost else false end
 )
 )),false);
$$;
-- Read model returns only counts, never cost or contacts.
-- One row per permitted location; stock low/empty only for explicitly configured policies.
create function codezero_private.inventory_dashboard(p_org uuid,p_scope text)
returns table(location_id uuid,location_name text,branch_id uuid,asset_count bigint,assigned_count bigint,stored_count bigint,attention_count bigint,product_count bigint,low_stock_count bigint,out_of_stock_count bigint,open_purchase_count bigint)
language sql stable security invoker set search_path='' as $$
 select l.id,l.name,l.branch_id,
 case when p_scope='assets' then a.total else 0 end,
 case when p_scope='assets' then a.assigned else 0 end,
 case when p_scope='assets' then a.stored else 0 end,
 case when p_scope='assets' then a.attention else 0 end,
 s.total, s.low, s.empty, po.total
 from public.inventory_locations l
 cross join lateral (
  select count(*) filter(where c.status<>'retired') total,
  count(*) filter(where c.status in ('assigned','loaned')) assigned,
  count(*) filter(where c.status='stored') stored,
  count(*) filter(where c.status<>'retired' and c.condition in ('damaged','lost','maintenance')) attention
  from public.inventory_asset_custody c where c.organization_id=l.organization_id and c.location_id=l.id
 ) a
 cross join lateral (
  select count(*) total,
  count(*) filter(where r.product_id is not null and coalesce(b.available,0)>0 and coalesce(b.available,0)<=r.minimum_units) low,
  count(*) filter(where r.product_id is not null and coalesce(b.available,0)=0) empty
  from public.inventory_products p
  left join public.inventory_reorder_policies r on r.organization_id=p.organization_id and r.product_id=p.id and r.location_id=l.id
  left join lateral (select sum(x.available) available,count(*) buckets from public.inventory_stock_balances x where x.organization_id=p.organization_id and x.product_id=p.id and x.location_id=l.id) b on true
  where p.organization_id=l.organization_id and p.scope=p_scope and p.active and (r.product_id is not null or b.buckets>0)
 ) s
 cross join lateral (
  -- Count only orders that have at least one line in this scope and none in another scope.
  select count(*) total from public.inventory_purchase_orders o
  where o.organization_id=l.organization_id and o.location_id=l.id and o.status in ('submitted','approved','partial')
  and exists(select 1 from public.inventory_purchase_lines pl join public.inventory_products p on p.organization_id=pl.organization_id and p.id=pl.product_id where pl.organization_id=o.organization_id and pl.order_id=o.id and p.scope=p_scope)
  and not exists(select 1 from public.inventory_purchase_lines pl join public.inventory_products p on p.organization_id=pl.organization_id and p.id=pl.product_id where pl.organization_id=o.organization_id and pl.order_id=o.id and p.scope<>p_scope)
 ) po
 where l.organization_id=p_org and codezero_private.inventory_can(p_org,l.id,p_scope,'view')
 order by l.name,l.id;
$$;
revoke all on function codezero_private.inventory_can(uuid,uuid,text,text),codezero_private.inventory_dashboard(uuid,text) from public,anon,authenticated,service_role;
commit;