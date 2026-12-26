begin;
-- Lots: authorized FEFO read per location and idempotent lot registration. Additive; no grants on tables.
create function codezero_private.inventory_lot_read(p_org uuid,p_location uuid,p_scope text,p_product uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); answer jsonb;
begin
 if actor is null or p_org is null or p_location is null or p_product is null or p_scope is null or p_scope not in ('assets','operations')
  or not codezero_private.inventory_can(p_org,p_location,p_scope,'view') then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'invalid lot read' using errcode='22023';end if;
 if not exists(select 1 from public.inventory_products p where p.organization_id=p_org and p.id=p_product and p.scope=p_scope and p.active and p.tracks_lots) then raise exception 'invalid lot read' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.expires_on nulls last,q.lot_code,q.id),'[]'::jsonb) into answer from (
  select l.id,l.lot_code,l.expires_on,(l.expires_on is not null and l.expires_on<current_date) expired,
   coalesce(b.physical,0) physical,coalesce(b.reserved,0) reserved,coalesce(b.available,0) available
  from public.inventory_lots l
  left join public.inventory_stock_balances b on b.organization_id=l.organization_id and b.product_id=l.product_id and b.lot_id=l.id and b.location_id=p_location
  where l.organization_id=p_org and l.product_id=p_product
  order by l.expires_on nulls last,l.lot_code,l.id limit p_limit) q;
 return answer;
end $$;
create function codezero_private.inventory_lot_create(p_org uuid,p_request uuid,p_location uuid,p_fields jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid(); product uuid; scope_key text; code text; exp date; lot uuid; previous public.inventory_command_receipts%rowtype; result_json jsonb;
begin
 if actor is null or p_org is null or p_request is null or p_location is null or jsonb_typeof(p_fields) is distinct from 'object'
  or exists(select 1 from jsonb_object_keys(p_fields) k where k not in ('product_id','lot_code','expires_on')) then raise exception 'invalid lot input' using errcode='22023';end if;
 begin product:=(p_fields->>'product_id')::uuid; exp:=nullif(p_fields->>'expires_on','')::date; exception when others then raise exception 'invalid lot input' using errcode='22023';end;
 code:=btrim(coalesce(p_fields->>'lot_code',''));
 if product is null or length(code) not between 1 and 100 or (exp is not null and coalesce(p_fields->>'expires_on','') !~ '^\d{4}-\d{2}-\d{2}$') then raise exception 'invalid lot input' using errcode='22023';end if;
 select p.scope into scope_key from public.inventory_products p where p.organization_id=p_org and p.id=product and p.active and p.tracks_lots;
 if scope_key is null or not codezero_private.inventory_can(p_org,p_location,scope_key,'operate') then raise exception 'inventory access denied' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into previous from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if previous.command_kind<>'lot_create' or previous.payload<>p_fields then raise exception 'inventory request conflict' using errcode='22023';end if;
  return previous.result;
 end if;
 if exists(select 1 from public.inventory_lots l where l.organization_id=p_org and l.product_id=product and l.lot_code=code) then raise exception 'duplicate lot' using errcode='23505';end if;
 lot:=gen_random_uuid();
 insert into public.inventory_lots(organization_id,id,product_id,lot_code,expires_on) values(p_org,lot,product,code,exp);
 result_json:=jsonb_build_object('ok',true,'event_id',lot,'lot_id',lot);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,'lot_create',p_fields,result_json);
 return result_json;
end $$;
create function public.inventory_lot_read(p_org uuid,p_location uuid,p_scope text,p_product uuid,p_limit integer default 50) returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_lot_read(p_org,p_location,p_scope,p_product,p_limit); $$;
create function public.inventory_lot_create(p_org uuid,p_request uuid,p_location uuid,p_fields jsonb) returns jsonb language sql volatile security invoker set search_path='' as $$ select codezero_private.inventory_lot_create(p_org,p_request,p_location,p_fields); $$;
revoke all on function public.inventory_lot_read(uuid,uuid,text,uuid,integer),codezero_private.inventory_lot_read(uuid,uuid,text,uuid,integer),public.inventory_lot_create(uuid,uuid,uuid,jsonb),codezero_private.inventory_lot_create(uuid,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.inventory_lot_read(uuid,uuid,text,uuid,integer),codezero_private.inventory_lot_read(uuid,uuid,text,uuid,integer),public.inventory_lot_create(uuid,uuid,uuid,jsonb),codezero_private.inventory_lot_create(uuid,uuid,uuid,jsonb) to authenticated;
commit;
