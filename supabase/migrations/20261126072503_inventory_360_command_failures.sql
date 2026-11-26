begin;
-- DRAFT — Bloque 3, Frente 8 (ronda 2). No aplicar sin revisión del coordinador
-- ni autorización de Isaac. Timestamp definitivo con `supabase migration new`
-- en integración; el nombre de archivo aquí es provisional.
--
-- Trazabilidad y recuperación de errores: tabla de operaciones fallidas
-- (DLQ) + registro desde servidor/cliente + lectura paginada + resolución.
--
-- NO cambia el mecanismo existente de reintento idempotente con request_id
-- (inventory_command_receipts + advisory lock, migración
-- 20261124170611_inventory_360_scoped_command_rpc.sql). Lo complementa:
-- un comando que falla por validación hoy no deja rastro consultable más
-- allá del error devuelto al cliente; a partir de aquí queda registrado con
-- su request_id, su hash de payload, su código de error y sus intentos.
--
-- El payload NO se guarda: solo su hash md5 (sobre el jsonb, cuya
-- representación textual es canónica en Postgres). Así se reconocen
-- reintentos del mismo envío sin duplicar datos ni exponer motivos o
-- referencias fuera del comando original.
--
-- Idempotencia del registro: el log NO usa inventory_command_receipts, a
-- propósito. Un fallo nunca escribió recibo (el ejecutor aborta antes), y
-- cada llamada al log debe incrementar `attempts`; si el log usara el recibo
-- con el mismo request_id, el segundo registro devolvería el resultado
-- guardado sin contar el reintento. La resolución sí usa recibos (con un
-- request_id nuevo del cliente) porque es un comando como los demás.

create table public.inventory_command_failures (
 organization_id uuid not null,
 id uuid not null default gen_random_uuid(),
 request_id uuid not null,
 actor_id uuid not null,
 command_kind text not null check(length(btrim(command_kind)) between 1 and 80),
 payload_hash text not null check(payload_hash ~ '^[0-9a-f]{32}$'),
 error_code text not null check(length(btrim(error_code)) between 1 and 10),
 error_message text check(error_message is null or length(btrim(error_message)) between 1 and 500),
 attempts integer not null default 1 check(attempts >= 1),
 status text not null default 'pending' check(status in ('pending','retrying','dead','resolved')),
 first_seen_at timestamptz not null default clock_timestamp(),
 last_seen_at timestamptz not null default clock_timestamp(),
 resolved_at timestamptz,
 resolved_by uuid,
 resolution_note text check(resolution_note is null or length(btrim(resolution_note)) between 1 and 500),
 primary key(organization_id,id),
 unique(organization_id,actor_id,request_id),
 foreign key(organization_id,actor_id) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,resolved_by) references public.organization_memberships(organization_id,user_id),
 check((status='resolved' or status='dead') = (resolved_at is not null)),
 check((status='resolved' or status='dead') = (resolved_by is not null))
);
create index inventory_command_failures_page_idx
  on public.inventory_command_failures (organization_id, first_seen_at desc, id desc);
create index inventory_command_failures_status_idx
  on public.inventory_command_failures (organization_id, status, first_seen_at desc, id desc);
alter table public.inventory_command_failures enable row level security;
revoke all on table public.inventory_command_failures from public,anon,authenticated,service_role;

-- Registro de un fallo. Upsert por (org, actor, request_id): cada llamada
-- suma un intento y actualiza el último error. Un fallo resuelto o muerto
-- que vuelve a fallar con el mismo request_id se reabre a 'pending' (el
-- reintento es real y debe verse); la resolución anterior queda sustituida
-- y el contador de intentos se conserva.
create function codezero_private.inventory_command_failure_log(p_org uuid,p_request uuid,p_command_kind text,p_payload jsonb,p_error_code text,p_error_message text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); row public.inventory_command_failures%rowtype;
begin
 if actor is null or p_org is null or p_request is null or p_command_kind is null
   or length(btrim(p_command_kind)) not between 1 and 80
   or p_payload is null or jsonb_typeof(p_payload)<>'object'
   or p_error_code is null or length(btrim(p_error_code)) not between 1 and 10
   or (p_error_message is not null and length(btrim(p_error_message)) not between 1 and 500) then
  raise exception 'invalid command failure' using errcode='22023';
 end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=actor and m.active) then
  raise exception 'inventory access denied' using errcode='42501';
 end if;
 insert into public.inventory_command_failures(organization_id,request_id,actor_id,command_kind,payload_hash,error_code,error_message)
  values(p_org,p_request,actor,btrim(p_command_kind),md5(p_payload::text),btrim(p_error_code),nullif(btrim(coalesce(p_error_message,'')), ''))
  on conflict(organization_id,actor_id,request_id) do update set
   attempts=inventory_command_failures.attempts+1,
   last_seen_at=clock_timestamp(),
   error_code=excluded.error_code,
   error_message=excluded.error_message,
   status=case when inventory_command_failures.status in ('resolved','dead') then 'pending' else inventory_command_failures.status end,
   resolved_at=case when inventory_command_failures.status in ('resolved','dead') then null else inventory_command_failures.resolved_at end,
   resolved_by=case when inventory_command_failures.status in ('resolved','dead') then null else inventory_command_failures.resolved_by end,
   resolution_note=case when inventory_command_failures.status in ('resolved','dead') then null else inventory_command_failures.resolution_note end
  returning * into row;
 return jsonb_build_object('ok',true,'failure_id',row.id,'attempts',row.attempts,'status',row.status);
end $$;
create function public.inventory_command_failure_log(p_org uuid,p_request uuid,p_command_kind text,p_payload jsonb,p_error_code text,p_error_message text default null)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select codezero_private.inventory_command_failure_log(p_org,p_request,p_command_kind,p_payload,p_error_code,p_error_message);
$$;

-- Resolución manual: 'resolved' (se atendió por otra vía) o 'dead' (se
-- abandona; el reintento ya no procede). Solo quien puede aprobar en alguna
-- ubicación de inventario de la organización. Idempotente por recibo con el
-- request_id que pasa el cliente para esta resolución.
create function codezero_private.inventory_command_failure_resolve(p_org uuid,p_request uuid,p_failure_id uuid,p_status text,p_note text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 row public.inventory_command_failures%rowtype;
 old public.inventory_command_receipts%rowtype;
 envelope jsonb;
 answer jsonb;
begin
 if actor is null or p_org is null or p_request is null or p_failure_id is null
   or p_status is null or p_status not in ('resolved','dead')
   or p_note is null or length(btrim(p_note)) not between 1 and 500 then
  raise exception 'invalid command failure resolution' using errcode='22023';
 end if;
 envelope:=jsonb_build_object('failure_id',p_failure_id,'status',p_status,'note',btrim(p_note));
 if not exists(select 1 from public.inventory_locations l where l.organization_id=p_org and l.active
   and codezero_private.inventory_can(p_org,l.id,'assets','approve'))
  and not exists(select 1 from public.inventory_locations l where l.organization_id=p_org and l.active
   and codezero_private.inventory_can(p_org,l.id,'operations','approve')) then
  raise exception 'inventory access denied' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into old from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if old.command_kind<>'failure_resolve' or old.payload<>envelope then raise exception 'inventory request conflict' using errcode='22023'; end if;
  return old.result;
 end if;
 select * into strict row from public.inventory_command_failures where organization_id=p_org and id=p_failure_id for update;
 if row.status in ('resolved','dead') then raise exception 'failure already resolved' using errcode='23514'; end if;
 update public.inventory_command_failures set status=p_status,resolved_at=clock_timestamp(),resolved_by=actor,resolution_note=btrim(p_note)
  where organization_id=p_org and id=p_failure_id;
 answer:=jsonb_build_object('ok',true,'failure_id',p_failure_id,'status',p_status);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result)
  values(p_org,actor,p_request,'failure_resolve',envelope,answer);
 return answer;
end $$;
create function public.inventory_command_failure_resolve(p_org uuid,p_request uuid,p_failure_id uuid,p_status text,p_note text)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select codezero_private.inventory_command_failure_resolve(p_org,p_request,p_failure_id,p_status,p_note);
$$;

-- Lectura paginada (patrón migración 45). Sin ubicación: solo quien puede
-- aprobar en alguna ubicación (vista de administración). Con ubicación: basta
-- ver esa ubicación. Sin ubicación y sin permiso de aprobación: denegado.
create function codezero_private.inventory_command_failure_page(p_org uuid,p_location uuid,p_status text,p_after uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare cursor_at timestamptz;
begin
 if auth.uid() is null or p_limit is null or p_limit not between 1 and 50
   or (p_status is not null and p_status not in ('pending','retrying','dead','resolved')) then
  raise exception 'invalid command failure page' using errcode='22023';
 end if;
 if p_location is not null then
  if not codezero_private.inventory_can(p_org,p_location,'assets','view')
    and not codezero_private.inventory_can(p_org,p_location,'operations','view') then
   raise exception 'inventory access denied' using errcode='42501';
  end if;
 elsif not exists(select 1 from public.inventory_locations l where l.organization_id=p_org and l.active
    and (codezero_private.inventory_can(p_org,l.id,'assets','approve') or codezero_private.inventory_can(p_org,l.id,'operations','approve'))) then
  raise exception 'inventory access denied' using errcode='42501';
 end if;
 if p_after is not null then
  select f.first_seen_at into cursor_at from public.inventory_command_failures f
   where f.organization_id=p_org and f.id=p_after;
  if not found then raise exception 'invalid command failure page' using errcode='22023'; end if;
 end if;
 return (
  with candidates as materialized (
   select f.* from public.inventory_command_failures f
   where f.organization_id=p_org
     and (p_status is null or f.status=p_status)
     and (p_after is null or (f.first_seen_at,f.id)<(cursor_at,p_after))
   order by f.first_seen_at desc,f.id desc limit (p_limit+1)
  ), page as (select * from candidates order by first_seen_at desc,id desc limit p_limit)
  select jsonb_build_object(
   'items',coalesce(jsonb_agg(jsonb_build_object(
     'id',f.id,'request_id',f.request_id,'command_kind',f.command_kind,'payload_hash',f.payload_hash,
     'error_code',f.error_code,'error_message',f.error_message,'attempts',f.attempts,'status',f.status,
     'first_seen_at',f.first_seen_at,'last_seen_at',f.last_seen_at,'resolved_at',f.resolved_at,
     'resolution_note',f.resolution_note,
     'actor_name',coalesce(nullif(m.display_name,''),'Colaborador'))
    order by f.first_seen_at desc,f.id desc),'[]'::jsonb),
   'next_cursor',case when (select count(*) from candidates)>p_limit then (select id from page order by first_seen_at asc,id asc limit 1) end)
  from page f left join public.organization_memberships m on m.organization_id=p_org and m.user_id=f.actor_id);
end $$;
create function public.inventory_command_failure_page(p_org uuid,p_location uuid default null,p_status text default null,p_after uuid default null,p_limit integer default 50)
returns jsonb language sql stable security invoker set search_path='' as $$
 select codezero_private.inventory_command_failure_page(p_org,p_location,p_status,p_after,p_limit);
$$;

revoke all on function
 codezero_private.inventory_command_failure_log(uuid,uuid,text,jsonb,text,text),
 codezero_private.inventory_command_failure_resolve(uuid,uuid,uuid,text,text),
 codezero_private.inventory_command_failure_page(uuid,uuid,text,uuid,integer),
 public.inventory_command_failure_log(uuid,uuid,text,jsonb,text,text),
 public.inventory_command_failure_resolve(uuid,uuid,uuid,text,text),
 public.inventory_command_failure_page(uuid,uuid,text,uuid,integer)
from public,anon,authenticated,service_role;
grant execute on function
 codezero_private.inventory_command_failure_log(uuid,uuid,text,jsonb,text,text),
 codezero_private.inventory_command_failure_resolve(uuid,uuid,uuid,text,text),
 codezero_private.inventory_command_failure_page(uuid,uuid,text,uuid,integer),
 public.inventory_command_failure_log(uuid,uuid,text,jsonb,text,text),
 public.inventory_command_failure_resolve(uuid,uuid,uuid,text,text),
 public.inventory_command_failure_page(uuid,uuid,text,uuid,integer)
to authenticated;
commit;
