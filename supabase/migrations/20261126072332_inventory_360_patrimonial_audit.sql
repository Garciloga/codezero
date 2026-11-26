begin;
-- DRAFT — Bloque 3, Frente 3 (ronda 2). No aplicar sin revisión del coordinador
-- ni autorización de Isaac. Timestamp definitivo con `supabase migration new`
-- en integración; el nombre de archivo aquí es provisional.
--
-- Auditoría patrimonial avanzada (diseño §11, §16, §24).
--
-- Decisión de nombre: NO se crea la tabla tentativa `inventory_audit_events`
-- del diseño §24. Ese nombre choca con el vocabulario del libro mayor
-- (`inventory_asset_events`, `inventory_stock_events` son historiales
-- inmutables de eventos). Una auditoría es un plan de trabajo mutable hasta
-- su cierre —sesión + líneas— y sus efectos contables no se escriben aquí:
-- los faltantes/sobrantes de existencias se concilian con los conteos ciegos
-- existentes (inventory_count_sessions → count_approve) y los de activos con
-- eventos de activo explícitos (reversas explícitas, diseño §16). Por eso:
--   inventory_patrimonial_audits       (sesión/plan, una fila por auditoría)
--   inventory_patrimonial_audit_lines  (una línea por activo o conteo)
-- El cierre congela las líneas (trigger) y deja el resumen en la sesión; el
-- historial inmutable sigue viviendo en los eventos de activo/stock.
--
-- Valoración: método configurable por auditoría ('none' | 'straight_line'),
-- vida útil en meses y residual opcionales. Sin valores comerciales: no hay
-- precios, tasas ni monedas fijadas aquí; el costo histórico se copia del
-- activo (cost_minor, visible solo con permiso view_cost en lectura) y la
-- depreciación es una estimación, no contabilidad oficial.

create table public.inventory_patrimonial_audits (
 organization_id uuid not null,
 id uuid not null default gen_random_uuid(),
 location_id uuid not null,
 custodian_id uuid,
 title text not null check(length(btrim(title)) between 1 and 160),
 reason text not null check(length(btrim(reason)) between 1 and 500),
 status text not null default 'draft'
   check(status in ('draft','open','counting','reconciling','closed','cancelled')),
 valuation_method text not null default 'none' check(valuation_method in ('none','straight_line')),
 useful_life_months integer check(useful_life_months is null or useful_life_months between 1 and 600),
 residual_minor bigint check(residual_minor is null or residual_minor >= 0),
 planned_by uuid not null,
 opened_by uuid,
 closed_by uuid,
 approved_by uuid,
 planned_at timestamptz not null default clock_timestamp(),
 opened_at timestamptz,
 closed_at timestamptz,
 summary jsonb,
 created_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,custodian_id) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,planned_by) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,opened_by) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,closed_by) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,approved_by) references public.organization_memberships(organization_id,user_id),
 check((valuation_method='straight_line') = (useful_life_months is not null)),
 check((status='closed') = (approved_by is not null)),
 check((status='closed') = (closed_at is not null)),
 check(approved_by is null or approved_by <> planned_by),
 check(opened_by is null or status <> 'draft')
);
create index inventory_patrimonial_audits_page_idx
  on public.inventory_patrimonial_audits (organization_id, location_id, created_at desc, id desc);
alter table public.inventory_patrimonial_audits enable row level security;
revoke all on table public.inventory_patrimonial_audits from public,anon,authenticated,service_role;

create table public.inventory_patrimonial_audit_lines (
 organization_id uuid not null,
 audit_id uuid not null,
 id uuid not null default gen_random_uuid(),
 kind text not null check(kind in ('asset','stock')),
 asset_id uuid,
 product_id uuid,
 lot_id uuid,
 count_session_id uuid,
 location_id uuid not null,
 custodian_id uuid,
 expected_status text check(expected_status is null or expected_status in ('stored','assigned','loaned','retired')),
 counted_status text check(counted_status is null or counted_status in ('new','good','fair','damaged','lost','maintenance')),
 expected_quantity bigint check(expected_quantity is null or expected_quantity >= 0),
 counted_quantity bigint check(counted_quantity is null or counted_quantity >= 0),
 disposition text check(disposition is null or disposition in ('pending','match','missing','surplus','unused','damaged')),
 historic_cost_minor bigint check(historic_cost_minor is null or historic_cost_minor >= 0),
 estimated_value_minor bigint check(estimated_value_minor is null or estimated_value_minor >= 0),
 note text check(note is null or length(btrim(note)) between 1 and 500),
 recorded_by uuid,
 recorded_at timestamptz not null default clock_timestamp(),
 resolved_at timestamptz,
 primary key(organization_id,id),
 foreign key(organization_id,audit_id) references public.inventory_patrimonial_audits(organization_id,id),
 foreign key(organization_id,asset_id) references public.inventory_assets(organization_id,id),
 foreign key(organization_id,product_id) references public.inventory_products(organization_id,id),
 foreign key(organization_id,product_id,lot_id) references public.inventory_lots(organization_id,product_id,id),
 foreign key(organization_id,count_session_id) references public.inventory_count_sessions(organization_id,id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,custodian_id) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,recorded_by) references public.organization_memberships(organization_id,user_id),
 check((kind='asset') = (asset_id is not null)),
 check((kind='stock') = (product_id is not null and count_session_id is not null)),
 check((kind='stock') = (expected_quantity is not null)),
 check(kind<>'stock' or disposition is null or disposition not in ('missing','surplus')
   or (counted_quantity is not null and expected_quantity is not null and counted_quantity<>expected_quantity)),
 unique(organization_id,audit_id,asset_id),
 unique(organization_id,audit_id,count_session_id)
);
create index inventory_patrimonial_audit_lines_page_idx
  on public.inventory_patrimonial_audit_lines (organization_id, audit_id, recorded_at desc, id desc);
alter table public.inventory_patrimonial_audit_lines enable row level security;
revoke all on table public.inventory_patrimonial_audit_lines from public,anon,authenticated,service_role;

-- Congela sesiones cerradas/canceladas y sus líneas: el cierre es definitivo;
-- cualquier corrección posterior es un evento nuevo (reversa explícita).
create function codezero_private.inventory_patrimonial_audit_frozen() returns trigger
language plpgsql security definer set search_path='' as $$
declare st text;
begin
 if tg_table_name='inventory_patrimonial_audits' then
  if old.status in ('closed','cancelled') then raise exception 'closed audit' using errcode='23514'; end if;
  return new;
 end if;
 select status into st from public.inventory_patrimonial_audits
  where organization_id=coalesce(new.organization_id,old.organization_id)
    and id=coalesce(new.audit_id,old.audit_id);
 if st in ('closed','cancelled') then raise exception 'closed audit' using errcode='23514'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function codezero_private.inventory_patrimonial_audit_frozen() from public,anon,authenticated,service_role;
create trigger inventory_patrimonial_audits_frozen before update or delete on public.inventory_patrimonial_audits
  for each row execute function codezero_private.inventory_patrimonial_audit_frozen();
create trigger inventory_patrimonial_audit_lines_frozen before insert or update or delete on public.inventory_patrimonial_audit_lines
  for each row execute function codezero_private.inventory_patrimonial_audit_frozen();

create function codezero_private.inventory_patrimonial_audit(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 audit public.inventory_patrimonial_audits%rowtype;
 line public.inventory_patrimonial_audit_lines%rowtype;
 session public.inventory_count_sessions%rowtype;
 old public.inventory_command_receipts%rowtype;
 answer jsonb; allowed text[];
 loc uuid; custodian uuid; ref uuid; title text; why text; method text; life int; residual bigint;
 counted text; note_text text; summary jsonb;
begin
 if actor is null or p_org is null or p_request is null or p_kind is null or p_fields is null or jsonb_typeof(p_fields)<>'object' then
  raise exception 'inventory access denied' using errcode='42501';
 end if;
 case p_kind
  when 'plan' then allowed:=array['location_id','custodian_id','title','reason','valuation_method','useful_life_months','residual_minor'];
  when 'open','start_counting','submit_reconciliation' then allowed:=array['audit_id'];
  when 'close','cancel' then allowed:=array['audit_id','reason'];
  when 'attach_count' then allowed:=array['audit_id','session_id'];
  when 'record_line' then allowed:=array['audit_id','line_id','counted_status','note'];
  else raise exception 'unsupported patrimonial audit command' using errcode='22023';
 end case;
 if exists(select 1 from jsonb_object_keys(p_fields) k where not(k=any(allowed))) then
  raise exception 'unexpected inventory field' using errcode='22023';
 end if;

 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into old from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if old.command_kind<>'patrimonial_audit_'||p_kind or old.payload<>p_fields then raise exception 'inventory request conflict' using errcode='22023'; end if;
  return old.result;
 end if;

 if p_kind='plan' then
  loc:=(p_fields->>'location_id')::uuid;
  custodian:=nullif(p_fields->>'custodian_id','')::uuid;
  title:=btrim(p_fields->>'title'); why:=btrim(p_fields->>'reason');
  method:=coalesce(p_fields->>'valuation_method','none');
  if loc is null or length(title) not between 1 and 160 or length(why) not between 1 and 500
     or method not in ('none','straight_line') then raise exception 'invalid patrimonial audit' using errcode='22023'; end if;
  if method='straight_line' then
   if jsonb_typeof(p_fields->'useful_life_months') is distinct from 'number' then raise exception 'invalid patrimonial audit' using errcode='22023'; end if;
   life:=(p_fields->>'useful_life_months')::int;
   residual:=coalesce((p_fields->>'residual_minor')::bigint,0);
   if life not between 1 and 600 or residual<0 then raise exception 'invalid patrimonial audit' using errcode='22023'; end if;
  end if;
  if custodian is not null and not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=custodian and m.active) then
   raise exception 'inventory access denied' using errcode='42501';
  end if;
  if not codezero_private.inventory_can(p_org,loc,'assets','operate') then raise exception 'inventory access denied' using errcode='42501'; end if;
  ref:=gen_random_uuid();
  insert into public.inventory_patrimonial_audits(organization_id,id,location_id,custodian_id,title,reason,status,valuation_method,useful_life_months,residual_minor,planned_by)
   values(p_org,ref,loc,custodian,title,why,'draft',method,life,residual,actor);
  -- Foto de custodia al planificar: una línea por activo no retirado en la
  -- ubicación (y custodio, si se filtró). El costo histórico se copia tal cual;
  -- la lectura lo oculta sin permiso view_cost.
  insert into public.inventory_patrimonial_audit_lines(organization_id,audit_id,kind,asset_id,location_id,custodian_id,expected_status,disposition,historic_cost_minor)
   select p_org,ref,'asset',a.id,c.location_id,c.custodian_id,c.status,'pending',a.cost_minor
   from public.inventory_asset_custody c
   join public.inventory_assets a on a.organization_id=c.organization_id and a.id=c.asset_id
   where c.organization_id=p_org and c.location_id=loc and c.status<>'retired'
     and (custodian is null or c.custodian_id=custodian);
  answer:=jsonb_build_object('ok',true,'audit_id',ref,'event_id',ref);
 else
  ref:=(p_fields->>'audit_id')::uuid;
  select * into strict audit from public.inventory_patrimonial_audits where organization_id=p_org and id=ref for update;
  loc:=audit.location_id;
  if p_kind='close' then
   if not codezero_private.inventory_can(p_org,loc,'assets','approve') then raise exception 'inventory access denied' using errcode='42501'; end if;
   if audit.planned_by=actor then raise exception 'self approval denied' using errcode='42501'; end if;
  elsif p_kind in ('open','start_counting','submit_reconciliation','cancel','attach_count','record_line') then
   if not codezero_private.inventory_can(p_org,loc,'assets','operate') then raise exception 'inventory access denied' using errcode='42501'; end if;
  end if;
  case p_kind
   when 'open' then
    if audit.status<>'draft' then raise exception 'invalid audit stage' using errcode='23514'; end if;
    update public.inventory_patrimonial_audits set status='open',opened_by=actor,opened_at=clock_timestamp() where organization_id=p_org and id=ref;
    answer:=jsonb_build_object('ok',true,'audit_id',ref,'event_id',ref);
   when 'start_counting' then
    if audit.status<>'open' then raise exception 'invalid audit stage' using errcode='23514'; end if;
    update public.inventory_patrimonial_audits set status='counting' where organization_id=p_org and id=ref;
    answer:=jsonb_build_object('ok',true,'audit_id',ref,'event_id',ref);
   when 'attach_count' then
    if audit.status not in ('open','counting') then raise exception 'invalid audit stage' using errcode='23514'; end if;
    select * into strict session from public.inventory_count_sessions where organization_id=p_org and id=(p_fields->>'session_id')::uuid;
    if session.location_id<>loc then raise exception 'count location mismatch' using errcode='23514'; end if;
    insert into public.inventory_patrimonial_audit_lines(organization_id,audit_id,kind,product_id,lot_id,count_session_id,location_id,expected_quantity,disposition)
     values(p_org,ref,'stock',session.product_id,session.lot_id,session.id,loc,session.snapshot_physical,'pending');
    answer:=jsonb_build_object('ok',true,'audit_id',ref,'event_id',session.id);
   when 'record_line' then
    if audit.status<>'counting' then raise exception 'invalid audit stage' using errcode='23514'; end if;
    select * into strict line from public.inventory_patrimonial_audit_lines where organization_id=p_org and audit_id=ref and id=(p_fields->>'line_id')::uuid for update;
    if line.kind<>'asset' then raise exception 'stock lines come from blind counts' using errcode='23514'; end if;
    counted:=p_fields->>'counted_status'; note_text:=nullif(btrim(coalesce(p_fields->>'note','')), '');
    if counted is not null and counted not in ('new','good','fair','damaged','lost','maintenance') then raise exception 'invalid counted condition' using errcode='22023'; end if;
    if counted is null and note_text is null then raise exception 'invalid audit line' using errcode='22023'; end if;
    update public.inventory_patrimonial_audit_lines set
     counted_status=coalesce(counted,counted_status),
     disposition=case when counted='lost' then 'missing' when counted='damaged' then 'damaged'
       when counted is not null then 'match' else disposition end,
     note=coalesce(note_text,note),recorded_by=actor,recorded_at=clock_timestamp(),
     resolved_at=case when counted is not null then clock_timestamp() else resolved_at end,
     estimated_value_minor=case when counted='lost' then 0 else estimated_value_minor end
     where organization_id=p_org and id=line.id;
    answer:=jsonb_build_object('ok',true,'audit_id',ref,'event_id',line.id);
   when 'submit_reconciliation' then
    if audit.status<>'counting' then raise exception 'invalid audit stage' using errcode='23514'; end if;
    if exists(select 1 from public.inventory_patrimonial_audit_lines l where l.organization_id=p_org and l.audit_id=ref and l.kind='asset' and l.counted_status is null) then
     raise exception 'unresolved audit lines' using errcode='23514';
    end if;
    if exists(select 1 from public.inventory_patrimonial_audit_lines l join public.inventory_count_sessions s on s.organization_id=l.organization_id and s.id=l.count_session_id
      where l.organization_id=p_org and l.audit_id=ref and l.kind='stock' and s.status not in ('approved','cancelled')) then
     raise exception 'open count sessions' using errcode='23514';
    end if;
    -- Las líneas de existencias se resuelven desde el conteo ciego aprobado.
    update public.inventory_patrimonial_audit_lines l set
     counted_quantity=s.counted_physical,
     disposition=case when s.counted_physical=s.snapshot_physical then 'match' when s.counted_physical<s.snapshot_physical then 'missing' else 'surplus' end,
     resolved_at=clock_timestamp()
     from public.inventory_count_sessions s
     where l.organization_id=p_org and l.audit_id=ref and l.kind='stock' and s.organization_id=l.organization_id and s.id=l.count_session_id and s.status='approved';
    update public.inventory_patrimonial_audit_lines set disposition='match',counted_quantity=expected_quantity,resolved_at=clock_timestamp()
     where organization_id=p_org and audit_id=ref and kind='stock' and disposition='pending';
    update public.inventory_patrimonial_audits set status='reconciling' where organization_id=p_org and id=ref;
    answer:=jsonb_build_object('ok',true,'audit_id',ref,'event_id',ref);
   when 'close' then
    if audit.status<>'reconciling' then raise exception 'invalid audit stage' using errcode='23514'; end if;
    why:=btrim(p_fields->>'reason');
    if length(why) not between 1 and 500 then raise exception 'invalid reason' using errcode='22023'; end if;
    select jsonb_build_object(
      'lines',count(*),
      'match',count(*) filter(where disposition='match'),
      'missing',count(*) filter(where disposition='missing'),
      'surplus',count(*) filter(where disposition='surplus'),
      'damaged',count(*) filter(where disposition='damaged'),
      'pending',count(*) filter(where disposition='pending'),
      'historic_cost_minor',coalesce(sum(historic_cost_minor),0),
      'estimated_value_minor',coalesce(sum(estimated_value_minor),0)
     ) into summary from public.inventory_patrimonial_audit_lines where organization_id=p_org and audit_id=ref;
    update public.inventory_patrimonial_audits set status='closed',closed_by=actor,approved_by=actor,closed_at=clock_timestamp(),reason=why,summary=summary where organization_id=p_org and id=ref;
    answer:=jsonb_build_object('ok',true,'audit_id',ref,'event_id',ref);
   when 'cancel' then
    if audit.status not in ('draft','open','counting') then raise exception 'invalid audit stage' using errcode='23514'; end if;
    why:=btrim(p_fields->>'reason');
    if length(why) not between 1 and 500 then raise exception 'invalid reason' using errcode='22023'; end if;
    update public.inventory_patrimonial_audits set status='cancelled',reason=why where organization_id=p_org and id=ref;
    answer:=jsonb_build_object('ok',true,'audit_id',ref,'event_id',ref);
   else raise exception 'unsupported patrimonial audit command' using errcode='22023';
  end case;
 end if;
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result)
  values(p_org,actor,p_request,'patrimonial_audit_'||p_kind,p_fields,answer);
 return answer;
end $$;

create function public.inventory_patrimonial_audit(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select codezero_private.inventory_patrimonial_audit(p_org,p_request,p_kind,p_fields);
$$;

-- Lectura paginada de sesiones (patrón migración 45: cursor created_at/id).
create function codezero_private.inventory_patrimonial_audit_page(p_org uuid,p_location uuid,p_status text,p_after uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare cursor_at timestamptz;
begin
 if auth.uid() is null or p_location is null or p_limit is null or p_limit not between 1 and 50
   or (p_status is not null and p_status not in ('draft','open','counting','reconciling','closed','cancelled')) then
  raise exception 'invalid patrimonial audit page' using errcode='22023';
 end if;
 if not codezero_private.inventory_can(p_org,p_location,'assets','view') then raise exception 'inventory access denied' using errcode='42501'; end if;
 if p_after is not null then
  select a.created_at into cursor_at from public.inventory_patrimonial_audits a
   where a.organization_id=p_org and a.id=p_after and a.location_id=p_location;
  if not found then raise exception 'invalid patrimonial audit page' using errcode='22023'; end if;
 end if;
 return (
  with candidates as materialized (
   select a.* from public.inventory_patrimonial_audits a
   where a.organization_id=p_org and a.location_id=p_location
     and (p_status is null or a.status=p_status)
     and (p_after is null or (a.created_at,a.id)<(cursor_at,p_after))
   order by a.created_at desc,a.id desc limit (p_limit+1)
  ), page as (select * from candidates order by created_at desc,id desc limit p_limit)
  select jsonb_build_object(
   'items',coalesce(jsonb_agg(jsonb_build_object(
     'id',a.id,'location_id',a.location_id,'custodian_id',a.custodian_id,'title',a.title,'status',a.status,
     'valuation_method',a.valuation_method,'useful_life_months',a.useful_life_months,'planned_by',a.planned_by,
     'approved_by',a.approved_by,'created_at',a.created_at,'closed_at',a.closed_at,'summary',a.summary,
     'planned_by_name',coalesce(nullif(m.display_name,''),'Colaborador'))
    order by a.created_at desc,a.id desc),'[]'::jsonb),
   'next_cursor',case when (select count(*) from candidates)>p_limit then (select id from page order by created_at asc,id asc limit 1) end)
  from page a left join public.organization_memberships m on m.organization_id=p_org and m.user_id=a.planned_by);
end $$;
create function public.inventory_patrimonial_audit_page(p_org uuid,p_location uuid,p_status text default null,p_after uuid default null,p_limit integer default 50)
returns jsonb language sql stable security invoker set search_path='' as $$
 select codezero_private.inventory_patrimonial_audit_page(p_org,p_location,p_status,p_after,p_limit);
$$;

-- Detalle de sesión + líneas paginadas. Los valores solo se devuelven con
-- permiso view_cost; sin él llegan como null (nunca se filtra la línea).
create function codezero_private.inventory_patrimonial_audit_read(p_org uuid,p_audit uuid,p_after uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare audit public.inventory_patrimonial_audits%rowtype; cursor_at timestamptz; see_cost boolean;
begin
 if auth.uid() is null or p_audit is null or p_limit is null or p_limit not between 1 and 50 then
  raise exception 'invalid patrimonial audit read' using errcode='22023';
 end if;
 select * into strict audit from public.inventory_patrimonial_audits where organization_id=p_org and id=p_audit;
 if not codezero_private.inventory_can(p_org,audit.location_id,'assets','view') then raise exception 'inventory access denied' using errcode='42501'; end if;
 see_cost:=codezero_private.inventory_can(p_org,audit.location_id,'assets','view_cost');
 if p_after is not null then
  select l.recorded_at into cursor_at from public.inventory_patrimonial_audit_lines l
   where l.organization_id=p_org and l.audit_id=p_audit and l.id=p_after;
  if not found then raise exception 'invalid patrimonial audit read' using errcode='22023'; end if;
 end if;
 return (
  with candidates as materialized (
   select l.* from public.inventory_patrimonial_audit_lines l
   where l.organization_id=p_org and l.audit_id=p_audit
     and (p_after is null or (l.recorded_at,l.id)<(cursor_at,p_after))
   order by l.recorded_at desc,l.id desc limit (p_limit+1)
  ), page as (select * from candidates order by recorded_at desc,id desc limit p_limit)
  select jsonb_build_object(
   'audit',jsonb_build_object('id',audit.id,'location_id',audit.location_id,'custodian_id',audit.custodian_id,
     'title',audit.title,'reason',audit.reason,'status',audit.status,'valuation_method',audit.valuation_method,
     'useful_life_months',audit.useful_life_months,'residual_minor',case when see_cost then audit.residual_minor end,
     'planned_by',audit.planned_by,'approved_by',audit.approved_by,'created_at',audit.created_at,'closed_at',audit.closed_at,'summary',audit.summary),
   'lines',coalesce((select jsonb_agg(jsonb_build_object(
     'id',l.id,'kind',l.kind,'asset_id',l.asset_id,'product_id',l.product_id,'lot_id',l.lot_id,
     'count_session_id',l.count_session_id,'location_id',l.location_id,'custodian_id',l.custodian_id,
     'expected_status',l.expected_status,'counted_status',l.counted_status,
     'expected_quantity',l.expected_quantity,'counted_quantity',l.counted_quantity,
     'disposition',l.disposition,'note',l.note,'recorded_at',l.recorded_at,
     'historic_cost_minor',case when see_cost then l.historic_cost_minor end,
     'estimated_value_minor',case when see_cost then l.estimated_value_minor end,
     'asset_name',a.name,'asset_tag',a.tag,'product_name',p.name)
    order by l.recorded_at desc,l.id desc)
    from page l
    left join public.inventory_assets a on a.organization_id=l.organization_id and a.id=l.asset_id
    left join public.inventory_products p on p.organization_id=l.organization_id and p.id=l.product_id),'[]'::jsonb),
   'next_cursor',case when (select count(*) from candidates)>p_limit then (select id from page order by recorded_at asc,id asc limit 1) end,
   'summary',audit.summary)
 );
end $$;
create function public.inventory_patrimonial_audit_read(p_org uuid,p_audit uuid,p_after uuid default null,p_limit integer default 50)
returns jsonb language sql stable security invoker set search_path='' as $$
 select codezero_private.inventory_patrimonial_audit_read(p_org,p_audit,p_after,p_limit);
$$;

-- Activos sin uso: en resguardo, sin evento de activo desde el corte y sin
-- incidencia abierta. El corte (días) lo elige quien consulta (1–3650).
create function codezero_private.inventory_patrimonial_audit_unused(p_org uuid,p_location uuid,p_cutoff_days integer,p_after uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare cursor_at timestamptz;
begin
 if auth.uid() is null or p_location is null or p_cutoff_days is null or p_cutoff_days not between 1 and 3650
   or p_limit is null or p_limit not between 1 and 50 then
  raise exception 'invalid unused assets page' using errcode='22023';
 end if;
 if not codezero_private.inventory_can(p_org,p_location,'assets','view') then raise exception 'inventory access denied' using errcode='42501'; end if;
 if p_after is not null then
  select a.created_at into cursor_at from public.inventory_assets a
   where a.organization_id=p_org and a.id=p_after;
  if not found then raise exception 'invalid unused assets page' using errcode='22023'; end if;
 end if;
 return (
  with candidates as materialized (
   select a.id,a.tag,a.name,a.manufacturer,a.model,a.serial,a.acquired_on,a.cost_minor,a.currency,
     c.status,c.condition,c.custodian_id,max(e.recorded_at) as last_event_at
   from public.inventory_assets a
   join public.inventory_asset_custody c on c.organization_id=a.organization_id and c.asset_id=a.id
   left join public.inventory_asset_events e on e.organization_id=a.organization_id and e.asset_id=a.id
   where a.organization_id=p_org and c.location_id=p_location and c.status='stored'
     and not exists(select 1 from public.inventory_asset_incidents i where i.organization_id=p_org and i.asset_id=a.id and i.status='open')
     and (p_after is null or (a.created_at,a.id)<(cursor_at,p_after))
   group by a.id,a.tag,a.name,a.manufacturer,a.model,a.serial,a.acquired_on,a.cost_minor,a.currency,c.status,c.condition,c.custodian_id,a.created_at
   having coalesce(max(e.recorded_at),a.created_at) < clock_timestamp() - make_interval(days=>p_cutoff_days)
   order by a.created_at desc,a.id desc limit (p_limit+1)
  ), page as (select * from candidates order by created_at desc,id desc limit p_limit)
  select jsonb_build_object(
   'items',coalesce(jsonb_agg(jsonb_build_object(
     'id',a.id,'tag',a.tag,'name',a.name,'manufacturer',a.manufacturer,'model',a.model,'serial',a.serial,
     'acquired_on',a.acquired_on,'condition',a.condition,'last_event_at',a.last_event_at,
     'historic_cost_minor',case when codezero_private.inventory_can(p_org,p_location,'assets','view_cost') then a.cost_minor end)
    order by a.created_at desc,a.id desc),'[]'::jsonb),
   'next_cursor',case when (select count(*) from candidates)>p_limit then (select id from page order by created_at asc,id asc limit 1) end)
  from page a);
end $$;
create function public.inventory_patrimonial_audit_unused(p_org uuid,p_location uuid,p_cutoff_days integer default 90,p_after uuid default null,p_limit integer default 50)
returns jsonb language sql stable security invoker set search_path='' as $$
 select codezero_private.inventory_patrimonial_audit_unused(p_org,p_location,p_cutoff_days,p_after,p_limit);
$$;

revoke all on function
 codezero_private.inventory_patrimonial_audit(uuid,uuid,text,jsonb),
 codezero_private.inventory_patrimonial_audit_page(uuid,uuid,text,uuid,integer),
 codezero_private.inventory_patrimonial_audit_read(uuid,uuid,uuid,integer),
 codezero_private.inventory_patrimonial_audit_unused(uuid,uuid,integer,uuid,integer),
 public.inventory_patrimonial_audit(uuid,uuid,text,jsonb),
 public.inventory_patrimonial_audit_page(uuid,uuid,text,uuid,integer),
 public.inventory_patrimonial_audit_read(uuid,uuid,uuid,integer),
 public.inventory_patrimonial_audit_unused(uuid,uuid,integer,uuid,integer)
from public,anon,authenticated,service_role;
grant execute on function
 codezero_private.inventory_patrimonial_audit(uuid,uuid,text,jsonb),
 codezero_private.inventory_patrimonial_audit_page(uuid,uuid,text,uuid,integer),
 codezero_private.inventory_patrimonial_audit_read(uuid,uuid,uuid,integer),
 codezero_private.inventory_patrimonial_audit_unused(uuid,uuid,integer,uuid,integer),
 public.inventory_patrimonial_audit(uuid,uuid,text,jsonb),
 public.inventory_patrimonial_audit_page(uuid,uuid,text,uuid,integer),
 public.inventory_patrimonial_audit_read(uuid,uuid,uuid,integer),
 public.inventory_patrimonial_audit_unused(uuid,uuid,integer,uuid,integer)
to authenticated;
commit;
