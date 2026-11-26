-- DRAFT — Bloque 3, Frente 5 (kits/recetas). No aplicar en producción.
-- Timestamp provisional: regenerar con `supabase migration new inventory_360_kit_ledger_kinds`
-- en integración. Depende de 20261126000000_inventory_360_kits.sql (tabla
-- inventory_kit_productions) y de 20261124143309_inventory_360_closed_ledger.sql.
-- QA-only candidate; all access stays closed; no production grants.
--
-- RIESGO (libro mayor cerrado): esta migración amplía el CHECK de kind y
-- reemplaza inventory_apply_stock_event(). El libro mayor es append-only y
-- su trigger es el único escritor de saldos: cualquier error aquí bloquea
-- TODOS los movimientos de inventario, no solo los kits. Por eso se entrega
-- como borrador + SQL de verificación (docs/inventory/qa-inventory-kits-checks.sql)
-- y su aplicación en QA está bloqueada por B2 (sin acceso a Supabase QA).
-- La migración vieja 20261124143309 NO se edita: los CHECK sin nombre se
-- localizan por su definición en pg_constraint (ver DO block).
begin;
-- 1. Ampliar el CHECK de kind (13 -> 15 valores: + production, kit_reversal).
do $$
declare r record;
begin
 for r in select conname from pg_constraint
  where conrelid='public.inventory_stock_events'::regclass and contype='c'
  and pg_get_constraintdef(oid) like '%transfer_receive%' and pg_get_constraintdef(oid) not like '%reference_id%' loop
  execute format('alter table public.inventory_stock_events drop constraint %I',r.conname);
 end loop;
 for r in select conname from pg_constraint
  where conrelid='public.inventory_stock_events'::regclass and contype='c'
  and pg_get_constraintdef(oid) like '%reference_id%' and pg_get_constraintdef(oid) like '%IS NOT NULL%' loop
  execute format('alter table public.inventory_stock_events drop constraint %I',r.conname);
 end loop;
end $$;
alter table public.inventory_stock_events add constraint inventory_stock_events_kind_check_v2
 check(kind in ('receive','sale','consume','waste','customer_return','supplier_return','adjust_in','adjust_out','reserve','release','fulfill','dispatch','transfer_receive','production','kit_reversal'));
alter table public.inventory_stock_events add constraint inventory_stock_events_reference_check_v2
 check((kind in ('reserve','release','fulfill','dispatch','transfer_receive','production','kit_reversal'))=(reference_id is not null));

-- 2. Trigger de aplicación: copia exacta de 20261124143309 + casos production/kit_reversal.
-- production consume disponible (físico - reservado) y exige referencia a una
-- producción registrada; kit_reversal devuelve lo consumido a la misma referencia.
create or replace function codezero_private.inventory_apply_stock_event() returns trigger language plpgsql security invoker set search_path='' as $$
declare dp bigint:=0; dr bigint:=0; lots boolean; avail bigint;
begin
 select tracks_lots into strict lots from public.inventory_products where organization_id=new.organization_id and id=new.product_id and active for share;
 if lots<>(new.lot_id is not null) then raise exception 'lot requirement mismatch' using errcode='23514'; end if;
 if not exists(select 1 from public.organization_memberships where organization_id=new.organization_id and user_id=new.actor_id and active) then raise exception 'inactive actor' using errcode='23514'; end if;
 insert into public.inventory_stock_balances(organization_id,product_id,location_id,lot_id) values(new.organization_id,new.product_id,new.location_id,new.lot_id) on conflict do nothing;
 perform 1 from public.inventory_stock_balances where organization_id=new.organization_id and product_id=new.product_id and location_id=new.location_id and lot_id is not distinct from new.lot_id for update;
 case new.kind
 when 'receive','customer_return','adjust_in' then dp:=new.quantity;
 when 'sale','consume','waste','supplier_return','adjust_out' then dp:=-new.quantity;
 when 'reserve' then
  insert into public.inventory_reservations values(new.organization_id,new.reference_id,new.product_id,new.location_id,new.lot_id,new.quantity,new.quantity);
  dr:=new.quantity;
 when 'release','fulfill' then
  update public.inventory_reservations set remaining=remaining-new.quantity where organization_id=new.organization_id and id=new.reference_id and product_id=new.product_id and location_id=new.location_id and lot_id is not distinct from new.lot_id and remaining>=new.quantity;
  if not found then raise exception 'invalid reservation' using errcode='23514'; end if;
  dr:=-new.quantity; if new.kind='fulfill' then dp:=-new.quantity; end if;
 when 'dispatch' then
  insert into public.inventory_transfers values(new.organization_id,new.reference_id,new.product_id,new.location_id,new.destination_id,new.lot_id,new.quantity,new.quantity);
  dp:=-new.quantity;
 when 'transfer_receive' then
  update public.inventory_transfers set remaining=remaining-new.quantity where organization_id=new.organization_id and id=new.reference_id and product_id=new.product_id and destination_id=new.location_id and lot_id is not distinct from new.lot_id and remaining>=new.quantity;
  if not found then raise exception 'invalid transfer receipt' using errcode='23514'; end if;
  dp:=new.quantity;
 when 'production' then
  if new.reference_id is null or not exists(select 1 from public.inventory_kit_productions where organization_id=new.organization_id and id=new.reference_id) then raise exception 'unknown kit production' using errcode='23514'; end if;
  select available into avail from public.inventory_stock_balances where organization_id=new.organization_id and product_id=new.product_id and location_id=new.location_id and lot_id is not distinct from new.lot_id;
  if avail is null or new.quantity>avail then raise exception 'insufficient available stock' using errcode='23514'; end if;
  dp:=-new.quantity;
 when 'kit_reversal' then
  if new.reference_id is null or not exists(select 1 from public.inventory_kit_productions where organization_id=new.organization_id and id=new.reference_id and status='produced') then raise exception 'unknown or reversed kit production' using errcode='23514'; end if;
  dp:=new.quantity;
 else raise exception 'unknown event';
 end case;
 update public.inventory_stock_balances set physical=physical+dp,reserved=reserved+dr where organization_id=new.organization_id and product_id=new.product_id and location_id=new.location_id and lot_id is not distinct from new.lot_id;
 return new;
end $$;

-- 3. RPC de producción: consumo transaccional de componentes + recepción del
-- producto resultante. Todo o nada: si un componente no alcanza, no se
-- descuenta ninguno. Idempotente por (org, actor, request_id) vía
-- inventory_command_receipts, igual que inventory_execute_command.
create function codezero_private.inventory_kit_produce(p_org uuid,p_request uuid,p_kit uuid,p_version integer,p_location uuid,p_quantity bigint,p_reason text,p_lots jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); why text; prod_id uuid; old_receipt public.inventory_command_receipts%rowtype; answer jsonb;
 line record; lot_id uuid; avail bigint; need bigint; out_product uuid; out_qty bigint; out_event uuid;
begin
 if actor is null or p_org is null or p_request is null or p_kit is null or p_version is null or p_location is null or p_quantity is null or p_reason is null then raise exception 'inventory access denied' using errcode='42501'; end if;
 why:=btrim(p_reason);
 if p_quantity<1 or p_quantity>9007199254740991 or length(why) not between 1 and 500 then raise exception 'invalid kit production' using errcode='22023'; end if;
 if p_lots is null or jsonb_typeof(p_lots)<>'object' then raise exception 'invalid kit production' using errcode='22023'; end if;
 if not exists(select 1 from public.inventory_kit_versions where organization_id=p_org and kit_id=p_kit and version=p_version and status='active') then raise exception 'kit version not active' using errcode='22023'; end if;
 if not codezero_private.inventory_can(p_org,p_location,'operations','operate') then raise exception 'inventory access denied' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into old_receipt from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if old_receipt.command_kind<>'kit_produce' then raise exception 'inventory request conflict' using errcode='22023'; end if;
  return old_receipt.result;
 end if;
 prod_id:=gen_random_uuid();
 insert into public.inventory_kit_productions(organization_id,id,kit_id,version,location_id,quantity,actor_id,reason)
 values(p_org,prod_id,p_kit,p_version,p_location,p_quantity,actor,why);
 for line in select l.product_id,l.quantity,l.unit_scale,p.tracks_lots from public.inventory_kit_lines l
  join public.inventory_products p on p.organization_id=l.organization_id and p.id=l.product_id
  where l.organization_id=p_org and l.kit_id=p_kit and l.version=p_version and p.active and p.scope='operations' order by l.product_id loop
  need:=line.quantity*p_quantity;
  if need<1 or need>9007199254740991 then raise exception 'invalid kit production' using errcode='22023'; end if;
  lot_id:=null;
  if line.tracks_lots then
   if p_lots->>line.product_id::text is null then raise exception 'lot required for kit component' using errcode='23514'; end if;
   lot_id:=(p_lots->>line.product_id::text)::uuid;
   if not exists(select 1 from public.inventory_lots where organization_id=p_org and product_id=line.product_id and id=lot_id) then raise exception 'unknown lot' using errcode='22023'; end if;
  end if;
  select b.available into avail from public.inventory_stock_balances b where b.organization_id=p_org and b.product_id=line.product_id and b.location_id=p_location and b.lot_id is not distinct from lot_id;
  if avail is null or need>avail then raise exception 'insufficient available stock' using errcode='23514'; end if;
  insert into public.inventory_stock_events(organization_id,id,product_id,location_id,lot_id,kind,quantity,reference_id,actor_id,reason)
  values(p_org,gen_random_uuid(),line.product_id,p_location,lot_id,'production',need,prod_id,actor,why);
 end loop;
 select output_product_id,output_quantity into out_product,out_qty from public.inventory_kit_versions where organization_id=p_org and kit_id=p_kit and version=p_version;
 if out_product is not null then
  -- The output product must not be lot-tracked: this RPC has no output-lot
  -- parameter yet. If a lot-tracked output is needed, add p_output_lot first.
  if exists(select 1 from public.inventory_products where organization_id=p_org and id=out_product and tracks_lots) then raise exception 'kit output requires a lot' using errcode='23514'; end if;
  out_event:=gen_random_uuid();
  insert into public.inventory_stock_events(organization_id,id,product_id,location_id,lot_id,kind,quantity,actor_id,reason)
  values(p_org,out_event,out_product,p_location,null,'receive',out_qty*p_quantity,actor,why);
 end if;
 answer:=jsonb_build_object('ok',true,'production_id',prod_id);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result)
 values(p_org,actor,p_request,'kit_produce',jsonb_build_object('kit',p_kit,'version',p_version,'location',p_location,'quantity',p_quantity,'lots',p_lots),answer);
 return answer;
end $$;
create function codezero_private.inventory_kit_reverse(p_org uuid,p_request uuid,p_production uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); why text; prod public.inventory_kit_productions%rowtype; old_receipt public.inventory_command_receipts%rowtype; answer jsonb;
 ev record; out_product uuid; out_qty bigint; out_avail bigint; first_event uuid; ev_id uuid;
begin
 if actor is null or p_org is null or p_request is null or p_production is null or p_reason is null then raise exception 'inventory access denied' using errcode='42501'; end if;
 why:=btrim(p_reason);
 if length(why) not between 1 and 500 then raise exception 'invalid kit reversal' using errcode='22023'; end if;
 select * into prod from public.inventory_kit_productions where organization_id=p_org and id=p_production for update;
 if not found then raise exception 'unknown kit production' using errcode='22023'; end if;
 if prod.status<>'produced' then raise exception 'kit production already reversed' using errcode='22023'; end if;
 if not codezero_private.inventory_can(p_org,prod.location_id,'operations','operate') then raise exception 'inventory access denied' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into old_receipt from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if old_receipt.command_kind<>'kit_reverse' then raise exception 'inventory request conflict' using errcode='22023'; end if;
  return old_receipt.result;
 end if;
 -- Restore each consumed component to the lot it came from (recorded on the production events).
 for ev in select product_id,lot_id,quantity from public.inventory_stock_events where organization_id=p_org and kind='production' and reference_id=p_production order by product_id loop
  ev_id:=gen_random_uuid();
  if first_event is null then first_event:=ev_id; end if;
  insert into public.inventory_stock_events(organization_id,id,product_id,location_id,lot_id,kind,quantity,reference_id,actor_id,reason)
  values(p_org,ev_id,ev.product_id,prod.location_id,ev.lot_id,'kit_reversal',ev.quantity,p_production,actor,'Reversión de producción '||p_production::text||': '||why);
 end loop;
 select output_product_id,output_quantity into out_product,out_qty from public.inventory_kit_versions where organization_id=p_org and kit_id=prod.kit_id and version=prod.version;
 if out_product is not null then
  select available into out_avail from public.inventory_stock_balances where organization_id=p_org and product_id=out_product and location_id=prod.location_id and lot_id is null;
  if out_avail is null or out_qty*prod.quantity>out_avail then raise exception 'insufficient available stock' using errcode='23514'; end if;
  insert into public.inventory_stock_events(organization_id,id,product_id,location_id,lot_id,kind,quantity,actor_id,reason)
  values(p_org,gen_random_uuid(),out_product,prod.location_id,null,'adjust_out',out_qty*prod.quantity,actor,'Reversión de producción '||p_production::text||': '||why);
 end if;
 update public.inventory_kit_productions set status='reversed',reversal_reason=why,reversed_at=clock_timestamp(),reversal_event_id=first_event where organization_id=p_org and id=p_production;
 answer:=jsonb_build_object('ok',true,'production_id',p_production);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result)
 values(p_org,actor,p_request,'kit_reverse',jsonb_build_object('production',p_production),answer);
 return answer;
end $$;
create function public.inventory_kit_produce(p_org uuid,p_request uuid,p_kit uuid,p_version integer,p_location uuid,p_quantity bigint,p_reason text,p_lots jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select codezero_private.inventory_kit_produce(p_org,p_request,p_kit,p_version,p_location,p_quantity,p_reason,p_lots);
$$;
create function public.inventory_kit_reverse(p_org uuid,p_request uuid,p_production uuid,p_reason text)
returns jsonb language sql security invoker set search_path='' as $$
 select codezero_private.inventory_kit_reverse(p_org,p_request,p_production,p_reason);
$$;
revoke all on function codezero_private.inventory_kit_produce(uuid,uuid,uuid,integer,uuid,bigint,text,jsonb),codezero_private.inventory_kit_reverse(uuid,uuid,uuid,text),public.inventory_kit_produce(uuid,uuid,uuid,integer,uuid,bigint,text,jsonb),public.inventory_kit_reverse(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_kit_produce(uuid,uuid,uuid,integer,uuid,bigint,text,jsonb),codezero_private.inventory_kit_reverse(uuid,uuid,uuid,text),public.inventory_kit_produce(uuid,uuid,uuid,integer,uuid,bigint,text,jsonb),public.inventory_kit_reverse(uuid,uuid,uuid,text) to authenticated;
commit;
