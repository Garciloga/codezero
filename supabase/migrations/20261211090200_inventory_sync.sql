begin;
create function codezero_private.inventory_sync(p_actor uuid,p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare product uuid; lot uuid; scope_id text;
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or coalesce(p_kind,'') not in ('stock','count_submit') then raise insufficient_privilege;end if;
 if p_kind='stock' and p_fields ? 'lot_code' then
  product:=(p_fields->>'product_id')::uuid;
  select p.scope into scope_id from public.inventory_products p where p.organization_id=p_org and p.id=product and p.tracks_lots and p.active;
  if codezero_private.inventory_can(p_org,(p_fields->>'location_id')::uuid,scope_id,'operate') is not true then raise insufficient_privilege;end if;
  select l.id into lot from public.inventory_lots l where l.organization_id=p_org and l.product_id=product and l.lot_code=btrim(p_fields->>'lot_code');
  if not found then raise invalid_parameter_value;end if;
  p_fields:=(p_fields-'lot_code')||jsonb_build_object('lot_id',lot);
 end if;
 return public.inventory_submit(p_org,p_request,p_kind,p_fields);
end $$;
create function public.inventory_sync(p_actor uuid,p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language sql security invoker set search_path='' as $$select codezero_private.inventory_sync($1,$2,$3,$4,$5)$$;
revoke all on function public.inventory_sync(uuid,uuid,uuid,text,jsonb),codezero_private.inventory_sync(uuid,uuid,uuid,text,jsonb) from public,anon,service_role;
grant execute on function public.inventory_sync(uuid,uuid,uuid,text,jsonb),codezero_private.inventory_sync(uuid,uuid,uuid,text,jsonb) to authenticated;
commit;
