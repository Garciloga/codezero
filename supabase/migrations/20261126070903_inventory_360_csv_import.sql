begin;
-- Bloque 3, frente 1 (borrador): importación CSV con simulación y aplicación
-- transaccional todo o nada. El parseo del texto CSV vive en el cliente
-- (lib/inventory/csv-import.mjs, puro y con tests); el servidor recibe las
-- filas ya parseadas y revalida cada una contra el catálogo real, las
-- ubicaciones, los lotes y las existencias. El hash de contenido liga la
-- simulación con la aplicación: aplicar con otro archivo es un conflicto.
-- Idempotencia por (organización, actor, request_id), mismo patrón de
-- `inventory_command_receipts` que `inventory_submit` y `inventory_settings_update`.
-- La aplicación es todo o nada: si la simulación tiene un solo error el lote
-- no se puede aplicar (no hay modo parcial en v1).
-- NOTA DE INTEGRACIÓN: renombrar con `supabase migration new` (el timestamp
-- real se genera ahí); este archivo es un borrador con prefijo TIMESTAMP_.

create table public.inventory_csv_import_batches (
 organization_id uuid not null, id uuid not null default gen_random_uuid(),
 actor_id uuid, request_id uuid not null,
 template text not null check(template in ('products','stock')),
 content_hash text not null check(content_hash ~ '^[0-9a-f]{64}$'),
 status text not null default 'simulated' check(status in ('simulated','applied','failed')),
 total_rows integer not null default 0 check(total_rows >= 0),
 valid_count integer not null default 0 check(valid_count >= 0),
 error_count integer not null default 0 check(error_count >= 0),
 result jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(organization_id,id),
 unique(organization_id,actor_id,request_id),
 foreign key(organization_id,actor_id) references public.organization_memberships(organization_id,user_id)
);
create table public.inventory_csv_import_rows (
 organization_id uuid not null, id uuid not null default gen_random_uuid(),
 batch_id uuid not null, row_number integer not null check(row_number >= 2),
 raw jsonb not null, status text not null check(status in ('valid','invalid')),
 errors jsonb not null default '[]'::jsonb, created_at timestamptz not null default now(),
 primary key(organization_id,id),
 foreign key(organization_id,batch_id) references public.inventory_csv_import_batches(organization_id,id)
);
create index inventory_csv_import_rows_batch_idx
 on public.inventory_csv_import_rows(organization_id,batch_id,row_number);
alter table public.inventory_csv_import_batches enable row level security;
alter table public.inventory_csv_import_rows enable row level security;
revoke all on public.inventory_csv_import_batches, public.inventory_csv_import_rows from public,anon,authenticated,service_role;
create trigger inventory_csv_import_rows_immutable before update or delete
 on public.inventory_csv_import_rows for each row execute function codezero_private.inventory_reject_history_change();

create function codezero_private.inventory_csv_import_simulate(
 p_org uuid, p_request uuid, p_template text, p_rows jsonb, p_content_hash text)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 batch public.inventory_csv_import_batches%rowtype;
 previous public.inventory_command_receipts%rowtype;
 envelope jsonb; answer jsonb;
 rows_total int; valid_ct int := 0; error_ct int := 0;
 errs jsonb := '[]'::jsonb;
 r jsonb; n int; row_errs jsonb; row_ok boolean; raw2 jsonb;
 sku text; nm text; cat_raw text; cat_id uuid; barcode text; unit text; unit_scale int; tracks boolean;
 prod uuid; prod_scale int; prod_tracks boolean; loc uuid; lot uuid; kind text; qty_text text;
 qty_base bigint; qty_num numeric; reason text; eff date; deltas jsonb := '{}'::jsonb;
 key text; prior bigint; signed bigint; cur_phys bigint;
begin
 if actor is null or p_request is null or p_template is null
  or p_template not in ('products','stock') or jsonb_typeof(p_rows) <> 'array'
  or p_content_hash is null or p_content_hash !~ '^[0-9a-f]{64}$' then
  raise exception 'invalid csv import' using errcode='22023';
 end if;
 rows_total := jsonb_array_length(p_rows);
 if rows_total < 1 or rows_total > 1000 then raise exception 'invalid csv import' using errcode='22023'; end if;
 if p_template = 'products' and not codezero_private.inventory_setup_allowed(p_org,'operations') then
  raise exception 'inventory setup denied' using errcode='42501';
 end if;
 if p_template = 'stock' and not exists(select 1 from public.organization_memberships m
  where m.organization_id=p_org and m.user_id=actor and m.active) then
  raise exception 'inventory access denied' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into batch from public.inventory_csv_import_batches
  where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if batch.template <> p_template or batch.content_hash <> p_content_hash then
   raise exception 'inventory request conflict' using errcode='22023';
  end if;
  return batch.result;
 end if;
 select * into previous from public.inventory_command_receipts
  where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then raise exception 'inventory request conflict' using errcode='22023'; end if;

 insert into public.inventory_csv_import_batches(organization_id,actor_id,request_id,template,content_hash,total_rows)
 values(p_org,actor,p_request,p_template,p_content_hash,rows_total) returning * into batch;

 for n in 0..rows_total-1 loop
  r := p_rows->n; row_errs := '[]'::jsonb; row_ok := true; raw2 := r;
  begin
   if jsonb_typeof(r) <> 'object' then raise exception 'bad row'; end if;
   if p_template = 'products' then
    sku := btrim(coalesce(r->>'sku','')); nm := btrim(coalesce(r->>'name',''));
    cat_raw := btrim(coalesce(r->>'category','')); barcode := nullif(btrim(coalesce(r->>'barcode','')),'');
    unit := btrim(coalesce(r->>'unit',''));
    if length(sku) not between 1 and 100 then row_errs := row_errs || jsonb_build_object('row',n+2,'column','sku','code','REQUIRED','message','SKU requerido (1–100 caracteres).'); end if;
    if length(nm) not between 1 and 160 then row_errs := row_errs || jsonb_build_object('row',n+2,'column','name','code','REQUIRED','message','Nombre requerido (1–160 caracteres).'); end if;
    if cat_raw = '' then row_errs := row_errs || jsonb_build_object('row',n+2,'column','category','code','REQUIRED','message','Categoría requerida.'); end if;
    if length(unit) not between 1 and 32 then row_errs := row_errs || jsonb_build_object('row',n+2,'column','unit','code','REQUIRED','message','Unidad requerida (1–32 caracteres).'); end if;
    if jsonb_typeof(r->'unit_scale') <> 'number' or (r->>'unit_scale') !~ '^[0-9]$' or (r->>'unit_scale')::int > 6 then
     row_errs := row_errs || jsonb_build_object('row',n+2,'column','unit_scale','code','INVALID_INTEGER','message','Decimales de unidad inválidos: entero de 0 a 6.');
    else unit_scale := (r->>'unit_scale')::int; end if;
    if jsonb_typeof(r->'tracks_lots') <> 'boolean' then
     row_errs := row_errs || jsonb_build_object('row',n+2,'column','tracks_lots','code','INVALID_BOOLEAN','message','Control por lotes inválido: usa true o false.');
    else tracks := (r->>'tracks_lots')::boolean; end if;
    if row_errs = '[]'::jsonb then
     if cat_raw ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      select c.id into cat_id from public.inventory_categories c where c.organization_id=p_org and c.scope='operations' and c.id=cat_raw::uuid and c.active;
     else
      select c.id into cat_id from public.inventory_categories c where c.organization_id=p_org and c.scope='operations' and c.name=cat_raw and c.active;
     end if;
     if cat_id is null then row_errs := row_errs || jsonb_build_object('row',n+2,'column','category','code','INVALID_REFERENCE','message','Categoría no encontrada o inactiva.'); end if;
     if exists(select 1 from public.inventory_products p where p.organization_id=p_org and upper(btrim(p.sku))=upper(sku)) then
      row_errs := row_errs || jsonb_build_object('row',n+2,'column','sku','code','DUPLICATE_SKU','message','El SKU ya existe: la importación no actualiza productos.'); end if;
     if barcode is not null and exists(select 1 from public.inventory_products p where p.organization_id=p_org and p.barcode=barcode) then
      row_errs := row_errs || jsonb_build_object('row',n+2,'column','barcode','code','DUPLICATE_BARCODE','message','El código de barras ya existe.'); end if;
    end if;
    if row_errs = '[]'::jsonb then raw2 := raw2 || jsonb_build_object('_category_id',cat_id); end if;
   else
    sku := btrim(coalesce(r->>'sku','')); kind := r->>'kind'; qty_text := btrim(coalesce(r->>'quantity',''));
    reason := btrim(coalesce(r->>'reason',''));
    if length(sku) not between 1 and 100 then row_errs := row_errs || jsonb_build_object('row',n+2,'column','sku','code','REQUIRED','message','SKU requerido.'); end if;
    if kind is null or kind not in ('receive','sale','consume','waste','customer_return','supplier_return') then
     row_errs := row_errs || jsonb_build_object('row',n+2,'column','kind','code','INVALID_KIND','message','Tipo de movimiento inválido.'); end if;
    if qty_text !~ '^[0-9]+(\.[0-9]{1,6})?$' then
     row_errs := row_errs || jsonb_build_object('row',n+2,'column','quantity','code','INVALID_DECIMAL','message','Cantidad inválida: número positivo con hasta 6 decimales.');
    end if;
    if length(reason) not between 1 and 500 then row_errs := row_errs || jsonb_build_object('row',n+2,'column','reason','code','REQUIRED','message','Motivo requerido (1–500 caracteres).'); end if;
    if r->>'effective_date' is not null and r->>'effective_date' <> '' then
     begin eff := (r->>'effective_date')::date; exception when others then
      row_errs := row_errs || jsonb_build_object('row',n+2,'column','effective_date','code','INVALID_DATE','message','Fecha inválida: usa AAAA-MM-DD.'); end;
    end if;
    if row_errs = '[]'::jsonb then
     select p.id,p.unit_scale,p.tracks_lots into prod,prod_scale,prod_tracks
      from public.inventory_products p where p.organization_id=p_org and upper(btrim(p.sku))=upper(sku) and p.scope='operations' and p.active;
     if prod is null then row_errs := row_errs || jsonb_build_object('row',n+2,'column','sku','code','INVALID_REFERENCE','message','Producto no encontrado o inactivo.'); end if;
     select l.id into loc from public.inventory_locations l where l.organization_id=p_org and l.code=btrim(coalesce(r->>'location_code','')) and l.active;
     if loc is null then row_errs := row_errs || jsonb_build_object('row',n+2,'column','location_code','code','INVALID_REFERENCE','message','Ubicación no encontrada o inactiva.'); end if;
     if loc is not null and not codezero_private.inventory_can(p_org,loc,'operations','operate') then
      row_errs := row_errs || jsonb_build_object('row',n+2,'column','location_code','code','FORBIDDEN','message','Sin permiso para operar en esta ubicación.'); end if;
     if prod is not null then
      qty_num := qty_text::numeric;
      if qty_num * power(10,prod_scale) <> trunc(qty_num * power(10,prod_scale)) then
       row_errs := row_errs || jsonb_build_object('row',n+2,'column','quantity','code','INVALID_DECIMAL','message','La cantidad tiene más decimales de los que admite la unidad del producto.');
      else qty_base := (qty_num * power(10,prod_scale))::bigint; end if;
      if r->>'lot_code' is not null and btrim(r->>'lot_code') <> '' then
       select l.id into lot from public.inventory_lots l where l.organization_id=p_org and l.product_id=prod and l.lot_code=btrim(r->>'lot_code');
       if lot is null then row_errs := row_errs || jsonb_build_object('row',n+2,'column','lot_code','code','INVALID_REFERENCE','message','Lote no encontrado para este producto.'); end if;
       if lot is not null and kind in ('sale','consume') and exists(select 1 from public.inventory_lots l where l.id=lot and l.expires_on < current_date) then
        row_errs := row_errs || jsonb_build_object('row',n+2,'column','lot_code','code','EXPIRED_LOT','message','Lote caducado: no se puede vender ni consumir.'); end if;
      end if;
      -- Proyección de saldo dentro del lote: salidas no pueden dejar negativo.
      if kind in ('sale','consume','waste','supplier_return') and qty_base is not null and loc is not null then
       select coalesce(sum(b.physical),0) into cur_phys from public.inventory_stock_balances b
        where b.organization_id=p_org and b.product_id=prod and b.location_id=loc;
       key := prod::text||'|'||loc::text;
       prior := coalesce((deltas->>key)::bigint,0);
       if cur_phys + prior - qty_base < 0 then
        row_errs := row_errs || jsonb_build_object('row',n+2,'column','quantity','code','INSUFFICIENT_STOCK','message','Existencias insuficientes en esta ubicación.'); end if;
      end if;
      if row_errs = '[]'::jsonb then
       signed := case when kind in ('receive','customer_return') then qty_base else -qty_base end;
       key := prod::text||'|'||loc::text;
       deltas := jsonb_set(deltas, array[key], to_jsonb(coalesce((deltas->>key)::bigint,0) + signed));
       raw2 := raw2 || jsonb_build_object('_product_id',prod,'_location_id',loc,'_lot_id',lot,'_quantity_base',qty_base);
      end if;
     end if;
    end if;
   end if;
  exception when others then
   row_errs := row_errs || jsonb_build_object('row',n+2,'column',null,'code','INVALID_ROW','message','Fila inválida.');
  end;
  if row_errs = '[]'::jsonb then valid_ct := valid_ct + 1; else error_ct := error_ct + jsonb_array_length(row_errs); row_ok := false; end if;
  errs := errs || row_errs;
  insert into public.inventory_csv_import_rows(organization_id,batch_id,row_number,raw,status,errors)
  values(p_org,batch.id,n+2,raw2,case when row_ok then 'valid' else 'invalid' end,
   case when jsonb_array_length(row_errs) > 0 then row_errs else '[]'::jsonb end);
 end loop;
 answer := jsonb_build_object('ok',true,'batch_id',batch.id,'template',p_template,
  'total_rows',rows_total,'valid_count',valid_ct,'error_count',error_ct,
  'errors',(select coalesce(jsonb_agg(e order by (e->>'row')::int), '[]'::jsonb)
    from (select * from jsonb_array_elements(errs) e limit 100) s),
  'can_apply', error_ct = 0);
 update public.inventory_csv_import_batches set status='simulated',
  valid_count=valid_ct, error_count=error_ct, result=answer, updated_at=now()
  where organization_id=p_org and id=batch.id;
 return answer;
end $$;

create function codezero_private.inventory_csv_import_apply(p_org uuid, p_request uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 batch public.inventory_csv_import_batches%rowtype;
 previous public.inventory_command_receipts%rowtype;
 envelope jsonb; answer jsonb; applied int := 0;
 r record; event_id uuid;
begin
 if actor is null or p_org is null or p_request is null then raise exception 'invalid csv import' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into batch from public.inventory_csv_import_batches
  where organization_id=p_org and actor_id=actor and request_id=p_request;
 if not found then raise exception 'invalid csv import' using errcode='22023'; end if;
 envelope := jsonb_build_object('batch_id',batch.id,'content_hash',batch.content_hash);
 select * into previous from public.inventory_command_receipts
  where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if previous.command_kind <> 'csv_import' or previous.payload <> envelope then
   raise exception 'inventory request conflict' using errcode='22023';
  end if;
  return previous.result;
 end if;
 if batch.status <> 'simulated' or batch.error_count <> 0 then
  raise exception 'invalid csv import' using errcode='22023';
 end if;
 for r in select * from public.inventory_csv_import_rows
  where organization_id=p_org and batch_id=batch.id and status='valid' order by row_number loop
  if batch.template = 'products' then
   insert into public.inventory_products(organization_id,scope,sku,name,category_id,barcode,unit,unit_scale,tracks_lots)
   values(p_org,'operations',btrim(r.raw->>'sku'),btrim(r.raw->>'name'),(r.raw->>'_category_id')::uuid,
    nullif(btrim(coalesce(r.raw->>'barcode','')),''),btrim(r.raw->>'unit'),(r.raw->>'unit_scale')::int,(r.raw->>'tracks_lots')::boolean);
  else
   event_id := gen_random_uuid();
   insert into public.inventory_stock_events(organization_id,id,product_id,location_id,lot_id,kind,quantity,actor_id,reason,effective_at)
   values(p_org,event_id,(r.raw->>'_product_id')::uuid,(r.raw->>'_location_id')::uuid,
    nullif(r.raw->>'_lot_id','')::uuid,r.raw->>'kind',(r.raw->>'_quantity_base')::bigint,actor,
    btrim(r.raw->>'reason'),
    case when r.raw->>'effective_date' is not null and r.raw->>'effective_date' <> ''
     then (r.raw->>'effective_date')::timestamptz else now() end);
  end if;
  applied := applied + 1;
 end loop;
 answer := jsonb_build_object('ok',true,'batch_id',batch.id,'applied_rows',applied);
 update public.inventory_csv_import_batches set status='applied', result=answer, updated_at=now()
  where organization_id=p_org and id=batch.id;
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result)
 values(p_org,actor,p_request,'csv_import',envelope,answer);
 return answer;
exception when others then
 update public.inventory_csv_import_batches set status='failed', updated_at=now()
  where organization_id=p_org and id=batch.id;
 raise;
end $$;

create function public.inventory_csv_import_simulate(p_org uuid,p_request uuid,p_template text,p_rows jsonb,p_content_hash text)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select codezero_private.inventory_csv_import_simulate(p_org,p_request,p_template,p_rows,p_content_hash);
$$;
create function public.inventory_csv_import_apply(p_org uuid,p_request uuid)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select codezero_private.inventory_csv_import_apply(p_org,p_request);
$$;
revoke all on function codezero_private.inventory_csv_import_simulate(uuid,uuid,text,jsonb,text),
 codezero_private.inventory_csv_import_apply(uuid,uuid),
 public.inventory_csv_import_simulate(uuid,uuid,text,jsonb,text),
 public.inventory_csv_import_apply(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_csv_import_simulate(uuid,uuid,text,jsonb,text),
 codezero_private.inventory_csv_import_apply(uuid,uuid),
 public.inventory_csv_import_simulate(uuid,uuid,text,jsonb,text),
 public.inventory_csv_import_apply(uuid,uuid) to authenticated;
commit;
