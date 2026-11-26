begin;
-- Bloque 3, frente 2 (borrador): exportaciones auditadas de inventario.
-- `inventory_export_request` construye el CSV en el servidor, calcula su
-- hash SHA-256 y registra cada exportación (actor, fecha, alcance/filtros,
-- nº de filas, hash) en `inventory_export_audit` antes de devolverla; el
-- cliente verifica el hash antes de ofrecer la descarga. La lectura
-- paginada (`inventory_export_page`) sigue el patrón de
-- `inventory_settings_audit_page` (migración 45).
-- Costos: solo la exportación `purchases` tiene columnas de costo y solo se
-- incluyen cuando el actor tiene `view_cost` en la ubicación
-- (`inventory_can`); sin ese permiso la columna se omite del archivo, no se
-- deja vacía (vacía parecería costo cero). Sin valores comerciales aquí: el
-- costo es el `unit_cost_minor` registrado en la orden de compra.
-- Requiere la extensión pgcrypto (`digest`/`encode`), habilitada por
-- defecto en Supabase; si no está disponible, esta migración falla y debe
-- habilitarse antes de aplicarla.
-- NOTA DE INTEGRACIÓN: renombrar con `supabase migration new`; VERIFICAR en
-- QA los nombres de columna de compras (`inventory_purchase_orders` y
-- `inventory_purchase_lines`) antes de aplicar: son los únicos de esta
-- migración no confirmados contra el esquema leído en la revisión.

create extension if not exists pgcrypto;

create table public.inventory_export_audit (
 organization_id uuid not null, id uuid not null default gen_random_uuid(),
 actor_id uuid, kind text not null check(kind in ('products','movements','purchases')),
 scope text not null default 'operations' check(scope in ('assets','operations')),
 filters jsonb not null default '{}'::jsonb, row_count integer not null check(row_count >= 0),
 file_hash text not null check(file_hash ~ '^[0-9a-f]{64}$'), file_name text not null,
 include_costs boolean not null default false,
 created_at timestamptz not null default now(),
 primary key(organization_id,id)
);
create index inventory_export_audit_page_idx
 on public.inventory_export_audit(organization_id,created_at desc,id desc);
alter table public.inventory_export_audit enable row level security;
revoke all on public.inventory_export_audit from public,anon,authenticated,service_role;
create trigger inventory_export_audit_immutable before update or delete
 on public.inventory_export_audit for each row execute function codezero_private.inventory_reject_history_change();

create function codezero_private.inventory_csv_quote(v text) returns text
language sql immutable set search_path='' as $$
 select '"' || replace(coalesce(v,''), '"', '""') || '"';
$$;

create function codezero_private.inventory_export_request(p_org uuid,p_scope text,p_kind text,p_filters jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 loc uuid; cat uuid; from_d date; to_d date;
 include_costs boolean := false; can_view boolean := false;
 rows_json jsonb; csv_text text; file_hash text; file_name text; export_id uuid;
 n int;
begin
 if actor is null or p_org is null or p_scope is null or p_scope <> 'operations'
  or p_kind is null or p_kind not in ('products','movements','purchases')
  or jsonb_typeof(p_filters) <> 'object' then
  raise exception 'invalid export' using errcode='22023';
 end if;
 begin
  loc := nullif(p_filters->>'location_id','')::uuid;
  cat := nullif(p_filters->>'category_id','')::uuid;
  from_d := nullif(p_filters->>'from','')::date;
  to_d := nullif(p_filters->>'to','')::date;
 exception when others then raise exception 'invalid export' using errcode='22023'; end;
 if (p_kind in ('movements','purchases')) and (from_d is null or to_d is null or from_d > to_d or to_d - from_d > 365) then
  raise exception 'invalid export' using errcode='22023';
 end if;
 if loc is not null then
  can_view := codezero_private.inventory_can(p_org,loc,'operations','view');
  include_costs := codezero_private.inventory_can(p_org,loc,'operations','view_cost');
 else
  can_view := exists(select 1 from public.inventory_locations l
   where l.organization_id=p_org and l.active
   and codezero_private.inventory_can(p_org,l.id,'operations','view'));
  include_costs := exists(select 1 from public.inventory_locations l
   where l.organization_id=p_org and l.active
   and codezero_private.inventory_can(p_org,l.id,'operations','view_cost'));
 end if;
 if not can_view then raise exception 'inventory access denied' using errcode='42501'; end if;

 if p_kind = 'products' then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.sku), '[]'::jsonb), count(*)
   into rows_json, n
  from (select p.sku, p.name, c.name as category, p.barcode, p.unit, p.unit_scale, p.tracks_lots, p.active
   from public.inventory_products p join public.inventory_categories c
    on c.organization_id=p.organization_id and c.scope=p.scope and c.id=p.category_id
   where p.organization_id=p_org and p.scope='operations'
    and (loc is null or exists(select 1 from public.inventory_stock_balances b
     where b.organization_id=p.organization_id and b.product_id=p.id and b.location_id=loc))
    and (cat is null or p.category_id=cat)
   order by p.sku limit 501) x;
  csv_text := chr(65279) || '"sku","name","category","barcode","unit","unit_scale","tracks_lots","active"' || chr(13) || chr(10) ||
   (select coalesce(string_agg(
    codezero_private.inventory_csv_quote(sku) || ',' || codezero_private.inventory_csv_quote(name) || ',' ||
    codezero_private.inventory_csv_quote(category) || ',' || codezero_private.inventory_csv_quote(barcode) || ',' ||
    codezero_private.inventory_csv_quote(unit) || ',' || codezero_private.inventory_csv_quote(unit_scale::text) || ',' ||
    codezero_private.inventory_csv_quote(tracks_lots::text) || ',' || codezero_private.inventory_csv_quote(active::text),
    chr(13) || chr(10)), '')
   from jsonb_to_recordset(rows_json) as t(sku text,name text,category text,barcode text,unit text,unit_scale int,tracks_lots boolean,active boolean));
 elsif p_kind = 'movements' then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.recorded_at), '[]'::jsonb), count(*)
   into rows_json, n
  from (select to_char(e.recorded_at,'YYYY-MM-DD"T"HH24:MI:SS"Z"') as recorded_at,
    to_char(e.effective_at,'YYYY-MM-DD"T"HH24:MI:SS"Z"') as effective_at,
    p.sku, p.name as product_name, l.code as location_code, e.kind, e.quantity, p.unit,
    coalesce(lo.lot_code,'') as lot_code, e.reason,
    coalesce(nullif(m.display_name,''),'Colaborador') as actor_name
   from public.inventory_stock_events e
   join public.inventory_products p on p.organization_id=e.organization_id and p.id=e.product_id
   join public.inventory_locations l on l.organization_id=e.organization_id and l.id=e.location_id
   left join public.inventory_lots lo on lo.organization_id=e.organization_id and lo.id=e.lot_id
   left join public.organization_memberships m on m.organization_id=e.organization_id and m.user_id=e.actor_id
   where e.organization_id=p_org and e.recorded_at >= from_d and e.recorded_at < to_d + 1
    and (loc is null or e.location_id=loc) and (cat is null or p.category_id=cat)
    and (loc is not null or codezero_private.inventory_can(p_org,e.location_id,'operations','view'))
   order by e.recorded_at limit 501) x;
  csv_text := chr(65279) || '"recorded_at","effective_at","sku","product_name","location_code","kind","quantity","unit","lot_code","reason","actor_name"' || chr(13) || chr(10) ||
   (select coalesce(string_agg(
    codezero_private.inventory_csv_quote(recorded_at) || ',' || codezero_private.inventory_csv_quote(effective_at) || ',' ||
    codezero_private.inventory_csv_quote(sku) || ',' || codezero_private.inventory_csv_quote(product_name) || ',' ||
    codezero_private.inventory_csv_quote(location_code) || ',' || codezero_private.inventory_csv_quote(kind) || ',' ||
    codezero_private.inventory_csv_quote(quantity::text) || ',' || codezero_private.inventory_csv_quote(unit) || ',' ||
    codezero_private.inventory_csv_quote(lot_code) || ',' || codezero_private.inventory_csv_quote(reason) || ',' ||
    codezero_private.inventory_csv_quote(actor_name), chr(13) || chr(10)), '')
   from jsonb_to_recordset(rows_json) as t(recorded_at text,effective_at text,sku text,product_name text,location_code text,kind text,quantity bigint,unit text,lot_code text,reason text,actor_name text));
 else
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]'::jsonb), count(*)
   into rows_json, n
  from (select o.id as order_id, o.status, s.name as supplier_name, l.code as location_code,
    o.currency, p.sku, p.name as product_name, li.ordered as quantity,
    case when include_costs then li.unit_cost_minor else null end as unit_cost_minor,
    o.created_at
   from public.inventory_purchase_orders o
   join public.inventory_purchase_lines li on li.organization_id=o.organization_id and li.order_id=o.id
   join public.inventory_products p on p.organization_id=li.organization_id and p.id=li.product_id
   join public.inventory_locations l on l.organization_id=o.organization_id and l.id=o.location_id
   left join public.inventory_suppliers s on s.organization_id=o.organization_id and s.id=o.supplier_id
   where o.organization_id=p_org and o.created_at >= from_d and o.created_at < to_d + 1
    and (loc is null or o.location_id=loc) and (cat is null or p.category_id=cat)
    and (loc is not null or codezero_private.inventory_can(p_org,o.location_id,'operations','view'))
   order by o.created_at limit 501) x;
  if include_costs then
   csv_text := chr(65279) || '"order_id","status","supplier_name","location_code","currency","sku","product_name","quantity","unit_cost_minor"' || chr(13) || chr(10) ||
    (select coalesce(string_agg(
     codezero_private.inventory_csv_quote(order_id::text) || ',' || codezero_private.inventory_csv_quote(status) || ',' ||
     codezero_private.inventory_csv_quote(supplier_name) || ',' || codezero_private.inventory_csv_quote(location_code) || ',' ||
     codezero_private.inventory_csv_quote(currency) || ',' || codezero_private.inventory_csv_quote(sku) || ',' ||
     codezero_private.inventory_csv_quote(product_name) || ',' || codezero_private.inventory_csv_quote(quantity::text) || ',' ||
     codezero_private.inventory_csv_quote(unit_cost_minor::text), chr(13) || chr(10)), '')
    from jsonb_to_recordset(rows_json) as t(order_id uuid,status text,supplier_name text,location_code text,currency text,sku text,product_name text,quantity bigint,unit_cost_minor bigint,created_at timestamptz));
  else
   csv_text := chr(65279) || '"order_id","status","supplier_name","location_code","currency","sku","product_name","quantity"' || chr(13) || chr(10) ||
    (select coalesce(string_agg(
     codezero_private.inventory_csv_quote(order_id::text) || ',' || codezero_private.inventory_csv_quote(status) || ',' ||
     codezero_private.inventory_csv_quote(supplier_name) || ',' || codezero_private.inventory_csv_quote(location_code) || ',' ||
     codezero_private.inventory_csv_quote(currency) || ',' || codezero_private.inventory_csv_quote(sku) || ',' ||
     codezero_private.inventory_csv_quote(product_name) || ',' || codezero_private.inventory_csv_quote(quantity::text), chr(13) || chr(10)), '')
    from jsonb_to_recordset(rows_json) as t(order_id uuid,status text,supplier_name text,location_code text,currency text,sku text,product_name text,quantity bigint,unit_cost_minor bigint,created_at timestamptz));
  end if;
 end if;
 if n > 500 then raise exception 'export too large' using errcode='22023'; end if;
 csv_text := csv_text || chr(13) || chr(10);
 file_hash := encode(digest(csv_text, 'sha256'), 'hex');
 file_name := 'inventario-' || p_kind || '-' || to_char(current_date, 'YYYY-MM-DD') || '.csv';
 export_id := gen_random_uuid();
 insert into public.inventory_export_audit(organization_id,id,actor_id,kind,scope,filters,row_count,file_hash,file_name,include_costs)
 values(p_org,export_id,actor,p_kind,p_scope,
  jsonb_build_object('location_id',loc,'category_id',cat,'from',from_d,'to',to_d),
  n,file_hash,file_name,include_costs);
 return jsonb_build_object('ok',true,'export_id',export_id,'csv_text',csv_text,'file_hash',file_hash,
  'file_name',file_name,'row_count',n,'include_costs',include_costs,'rows',rows_json,'generated_at',now());
end $$;

create function codezero_private.inventory_export_page(p_org uuid,p_scope text,p_after uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := auth.uid(); cursor_at timestamptz;
begin
 if actor is null or p_org is null or p_scope is null or p_scope not in ('assets','operations')
  or p_limit is null or p_limit not between 1 and 50 then
  raise exception 'invalid export page' using errcode='22023';
 end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=actor and m.active) then
  raise exception 'inventory access denied' using errcode='42501';
 end if;
 if p_after is not null then
  select a.created_at into cursor_at from public.inventory_export_audit a
   where a.organization_id=p_org and a.id=p_after;
  if not found then raise exception 'invalid export page' using errcode='22023'; end if;
 end if;
 return (
  with candidates as materialized (
   select a.* from public.inventory_export_audit a
   where a.organization_id=p_org and a.scope=p_scope
    and (p_after is null or (a.created_at,a.id) < (cursor_at,p_after))
   order by a.created_at desc, a.id desc limit (p_limit + 1)
  ), page as (select * from candidates order by created_at desc, id desc limit p_limit)
  select jsonb_build_object(
   'items', coalesce(jsonb_agg(jsonb_build_object(
    'id',a.id,'kind',a.kind,'actor_name',coalesce(nullif(m.display_name,''),'Colaborador'),
    'filters',a.filters,'row_count',a.row_count,'file_hash',a.file_hash,'file_name',a.file_name,
    'include_costs',a.include_costs,'created_at',a.created_at)
    order by a.created_at desc, a.id desc), '[]'::jsonb),
   'next_cursor', case when (select count(*) from candidates) > p_limit
    then (select id from page order by created_at, id limit 1) end)
  from page a
  left join public.organization_memberships m on m.organization_id=p_org and m.user_id=a.actor_id
 );
end $$;

create function public.inventory_export_request(p_org uuid,p_scope text,p_kind text,p_filters jsonb)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select codezero_private.inventory_export_request(p_org,p_scope,p_kind,p_filters);
$$;
create function public.inventory_export_page(p_org uuid,p_scope text,p_after uuid default null,p_limit integer default 50)
returns jsonb language sql stable security invoker set search_path='' as $$
 select codezero_private.inventory_export_page(p_org,p_scope,p_after,p_limit);
$$;
revoke all on function codezero_private.inventory_csv_quote(text),
 codezero_private.inventory_export_request(uuid,text,text,jsonb),
 codezero_private.inventory_export_page(uuid,text,uuid,integer),
 public.inventory_export_request(uuid,text,text,jsonb),
 public.inventory_export_page(uuid,text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_csv_quote(text),
 codezero_private.inventory_export_request(uuid,text,text,jsonb),
 codezero_private.inventory_export_page(uuid,text,uuid,integer),
 public.inventory_export_request(uuid,text,text,jsonb),
 public.inventory_export_page(uuid,text,uuid,integer) to authenticated;
commit;
