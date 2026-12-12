begin;

create function codezero_private.inventory_movement_history(
  p_org uuid, p_location uuid, p_scope text, p_product uuid, p_before uuid, p_limit integer
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  cursor_at timestamptz;
  result jsonb;
begin
  if auth.uid() is null or not codezero_private.inventory_can(p_org,p_location,p_scope,'view')
      or not exists (select 1 from public.inventory_products
        where organization_id=p_org and id=p_product and scope=p_scope) then
    raise exception 'inventory access denied' using errcode='42501';
  end if;
  if p_limit is null or p_limit not between 1 and 100 then
    raise exception 'invalid history limit' using errcode='22023';
  end if;
  if p_before is not null then
    select recorded_at into cursor_at from public.inventory_stock_events
      where organization_id=p_org and location_id=p_location and product_id=p_product and id=p_before;
    if not found then raise exception 'invalid history cursor' using errcode='22023'; end if;
  end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.recorded_at desc,q.id desc),'[]'::jsonb)
  into result from (
    select e.id,e.kind,e.quantity,p.unit_scale,p.unit,e.effective_at,e.recorded_at,e.reason,lot.lot_code,
      coalesce(nullif(m.display_name,''),'Colaborador') as actor_name
    from public.inventory_stock_events e
    join public.inventory_products p on p.organization_id=e.organization_id and p.id=e.product_id
    left join public.inventory_lots lot on lot.organization_id=e.organization_id and lot.id=e.lot_id
    left join public.organization_memberships m on m.organization_id=e.organization_id and m.user_id=e.actor_id
    where e.organization_id=p_org and e.location_id=p_location and e.product_id=p_product
      and (p_before is null or (e.recorded_at,e.id)<(cursor_at,p_before))
    order by e.recorded_at desc,e.id desc limit p_limit
  ) q;
  return result;
end $$;

create function public.inventory_movement_history(
  p_org uuid,p_location uuid,p_scope text,p_product uuid,p_before uuid default null,p_limit integer default 50
) returns jsonb language sql stable security invoker set search_path='' as $$
  select codezero_private.inventory_movement_history(p_org,p_location,p_scope,p_product,p_before,p_limit);
$$;
revoke all on function public.inventory_movement_history(uuid,uuid,text,uuid,uuid,integer),
  codezero_private.inventory_movement_history(uuid,uuid,text,uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.inventory_movement_history(uuid,uuid,text,uuid,uuid,integer),
  codezero_private.inventory_movement_history(uuid,uuid,text,uuid,uuid,integer) to authenticated;

commit;
