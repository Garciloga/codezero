begin;

create function codezero_private.inventory_lot_search(p_org uuid,p_location uuid,p_scope text,p_product uuid,p_limit integer,p_search text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); answer jsonb; term text:=btrim(coalesce(p_search,''));
begin
 if actor is null or p_org is null or p_location is null or p_product is null or p_scope is null or p_scope not in ('assets','operations')
  or not codezero_private.inventory_can(p_org,p_location,p_scope,'view') then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 100 or length(term)>100 then raise exception 'invalid lot read' using errcode='22023';end if;
 if not exists(select 1 from public.inventory_products p where p.organization_id=p_org and p.id=p_product and p.scope=p_scope and p.active and p.tracks_lots) then raise exception 'invalid lot read' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.expires_on nulls last,q.lot_code,q.id),'[]'::jsonb) into answer from (
  select l.id,l.lot_code,l.expires_on,(l.expires_on is not null and l.expires_on<current_date) expired,
   coalesce(b.physical,0) physical,coalesce(b.reserved,0) reserved,coalesce(b.available,0) available
  from public.inventory_lots l
  left join public.inventory_stock_balances b on b.organization_id=l.organization_id and b.product_id=l.product_id and b.lot_id=l.id and b.location_id=p_location
  where l.organization_id=p_org and l.product_id=p_product
   and (term='' or strpos(lower(l.lot_code),lower(term))>0)
  order by l.expires_on nulls last,l.lot_code,l.id limit p_limit) q;
 return answer;
end $$;

create function public.inventory_lot_search(
  p_org uuid,p_location uuid,p_scope text,p_product uuid,p_limit integer,p_search text
) returns jsonb language sql stable security invoker set search_path='' as $$
  select codezero_private.inventory_lot_search(p_org,p_location,p_scope,p_product,p_limit,p_search);
$$;
revoke all on function public.inventory_lot_search(uuid,uuid,text,uuid,integer,text),
  codezero_private.inventory_lot_search(uuid,uuid,text,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.inventory_lot_search(uuid,uuid,text,uuid,integer,text),
  codezero_private.inventory_lot_search(uuid,uuid,text,uuid,integer,text) to authenticated;

commit;
