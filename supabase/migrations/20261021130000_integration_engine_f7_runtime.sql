-- Garciloga Frente 7 · Runtime de producción del motor de integraciones.
-- 1) Esquema privado garciloga_integrations (idéntico a lib/integration-engine/schema.sql; idempotente,
--    ya existe en garciloga-qa desde 2026-10-16).
-- 2) Funciones RPC atómicas que portan postgres-store.mjs, postgres-connectors.mjs y retention.mjs:
--    cada operación del store es UNA llamada = UNA transacción (advisory lock, SKIP LOCKED y fencing
--    de lease se conservan). Solo service_role puede ejecutarlas; el esquema no se expone por la Data API.
-- 3) Lista de destinos permitidos por compañía, secretos en Supabase Vault con frontera por tenant y
--    latidos del worker para monitoreo.

create schema if not exists garciloga_integrations;
revoke all on schema garciloga_integrations from public, anon, authenticated;

create table if not exists garciloga_integrations.workflows (
  tenant_id text not null check (length(tenant_id) between 1 and 128),
  id text not null check (length(id) between 1 and 128),
  event_type text not null,
  enabled boolean not null,
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, id)
);
create index if not exists gi_workflow_event on garciloga_integrations.workflows (tenant_id, event_type) where enabled;

create table if not exists garciloga_integrations.events (
  tenant_id text not null,
  id text not null,
  type text not null,
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  received_at timestamptz not null,
  primary key (tenant_id, id)
);
create index if not exists gi_events_recent on garciloga_integrations.events (tenant_id, received_at);

create table if not exists garciloga_integrations.runs (
  tenant_id text not null,
  id text not null,
  workflow_id text not null,
  event_id text not null,
  event jsonb not null,
  action jsonb not null,
  max_attempts int not null check (max_attempts between 1 and 10),
  attempts int not null default 0 check (attempts >= 0),
  status text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'dead')),
  next_at timestamptz not null,
  lease_until timestamptz,
  lease_id uuid,
  last_error text,
  history jsonb not null default '[]'::jsonb check (jsonb_typeof(history) = 'array'),
  created_at timestamptz not null,
  primary key (tenant_id, id),
  foreign key (tenant_id, workflow_id) references garciloga_integrations.workflows(tenant_id, id),
  foreign key (tenant_id, event_id) references garciloga_integrations.events(tenant_id, id)
);
create index if not exists gi_runs_due on garciloga_integrations.runs (tenant_id, next_at, id) where status = 'queued';
create index if not exists gi_runs_expired on garciloga_integrations.runs (tenant_id, lease_until, id) where status = 'running';
create index if not exists gi_runs_recent on garciloga_integrations.runs (tenant_id, created_at desc, id desc);

create table if not exists garciloga_integrations.connector_installations (
  tenant_id text not null check (length(tenant_id) between 1 and 128),
  connector_id text not null check (length(connector_id) between 1 and 81),
  secret_ref text,
  enabled boolean not null default false,
  status text not null default 'unverified'
    check (status in ('simulated','unverified','verified','verification_failed','disabled')),
  last_checked_at timestamptz,
  updated_at timestamptz not null default now(),
  generation bigint not null default 0 check (generation >= 0),
  primary key (tenant_id, connector_id),
  constraint gi_connector_secret_ref_format check (
    secret_ref is null or (length(secret_ref) between 1 and 128 and secret_ref !~ '[^A-Za-z0-9_.-]'))
);
alter table garciloga_integrations.connector_installations add column if not exists generation bigint not null default 0;
create index if not exists gi_connector_installations_status on garciloga_integrations.connector_installations (tenant_id, enabled, status);

-- Destinos HTTPS que cada compañía autoriza explícitamente (política de egress por tenant).
create table if not exists garciloga_integrations.egress_allowlist (
  tenant_id text not null check (length(tenant_id) between 1 and 128),
  hostname text not null check (hostname ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' and length(hostname) <= 253),
  approved_by uuid not null,
  approved_at timestamptz not null default now(),
  primary key (tenant_id, hostname)
);
-- Latidos del worker programado: base de /api/integrations/health.
create table if not exists garciloga_integrations.worker_ticks (
  id bigint generated always as identity primary key,
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  tenants integer not null default 0 check (tenants >= 0),
  processed integer not null default 0 check (processed >= 0),
  failures integer not null default 0 check (failures >= 0),
  error text check (length(error) <= 64)
);
create index if not exists gi_worker_ticks_recent on garciloga_integrations.worker_ticks (finished_at desc);

alter table garciloga_integrations.workflows enable row level security;
alter table garciloga_integrations.events enable row level security;
alter table garciloga_integrations.runs enable row level security;
alter table garciloga_integrations.connector_installations enable row level security;
alter table garciloga_integrations.egress_allowlist enable row level security;
alter table garciloga_integrations.worker_ticks enable row level security;
revoke all on all tables in schema garciloga_integrations from public, anon, authenticated;
revoke all on all sequences in schema garciloga_integrations from public, anon, authenticated;

-- ---------- Helpers ----------
create or replace function garciloga_integrations.ts(p_ms bigint) returns timestamptz
language sql immutable set search_path='' as $$ select to_timestamp(p_ms / 1000.0) $$;
create or replace function garciloga_integrations.run_json(r garciloga_integrations.runs) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'tenant_id',r.tenant_id,'workflow_id',r.workflow_id,'event',r.event,'action',r.action,
  'max_attempts',r.max_attempts,'attempts',r.attempts,'status',r.status,
  'next_at',(extract(epoch from r.next_at)*1000)::bigint,
  'lease_until',case when r.lease_until is null then null else (extract(epoch from r.lease_until)*1000)::bigint end,
  'lease_id',r.lease_id,'last_error',r.last_error,'history',r.history)
$$;

-- Un tenant es una compañía activa de Garciloga con contrato vigente (tenant_id = organizations.id).
create or replace function public.gi_tenant_enabled(p_tenant text) returns boolean
language sql stable security definer set search_path='' as $$
 select p_tenant ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and exists(
  select 1 from public.organizations o join public.organization_contracts c on c.organization_id=o.id
  where o.id=p_tenant::uuid and o.active and c.active and c.valid_until>now())
$$;

-- ---------- Store (port de postgres-store.mjs) ----------
create or replace function public.gi_save_workflow(p_tenant text,p_id text,p_event_type text,p_enabled boolean,p_body jsonb) returns void
language sql security definer set search_path='' as $$
 insert into garciloga_integrations.workflows(tenant_id,id,event_type,enabled,body) values(p_tenant,p_id,p_event_type,p_enabled,p_body)
 on conflict (tenant_id,id) do update set event_type=excluded.event_type,enabled=excluded.enabled,body=excluded.body,updated_at=now()
$$;
create or replace function public.gi_workflows_for(p_tenant text,p_type text) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(body order by id),'[]'::jsonb) from garciloga_integrations.workflows
 where tenant_id=p_tenant and event_type=p_type and enabled
$$;

-- Bloqueo por tenant + idempotencia + límite de eventos + encolado, todo en una transacción.
-- La acción y los intentos se toman del workflow guardado, nunca del llamador.
create or replace function public.gi_ingest(p_tenant text,p_event jsonb,p_workflow_ids text[],p_now_ms bigint,p_max_events int,p_window_ms bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_at timestamptz:=garciloga_integrations.ts(p_now_ms); v_event text:=p_event->>'id'; v_total int; v_ids text[]:='{}'; w record;
begin
 if p_event->>'tenantId' is distinct from p_tenant then raise exception 'INVALID_WORKFLOW'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant,9761));
 if exists(select 1 from garciloga_integrations.events where tenant_id=p_tenant and id=v_event) then
  return jsonb_build_object('accepted',false,'runIds','[]'::jsonb);
 end if;
 select count(*) into v_total from garciloga_integrations.events
 where tenant_id=p_tenant and received_at>garciloga_integrations.ts(greatest(0,p_now_ms-p_window_ms));
 if v_total>=p_max_events then raise exception 'RATE_LIMITED'; end if;
 insert into garciloga_integrations.events(tenant_id,id,type,body,received_at) values(p_tenant,v_event,p_event->>'type',p_event,v_at);
 if (select count(*) from unnest(p_workflow_ids) x(id) where not exists(select 1 from garciloga_integrations.workflows wf
   where wf.tenant_id=p_tenant and wf.id=x.id and wf.enabled and wf.event_type=p_event->>'type'))>0 then
  raise exception 'INVALID_WORKFLOW';
 end if;
 for w in select wf.id,wf.body from unnest(p_workflow_ids) with ordinality as x(id,n)
   join garciloga_integrations.workflows wf on wf.tenant_id=p_tenant and wf.id=x.id order by x.n loop
  insert into garciloga_integrations.runs(tenant_id,id,workflow_id,event_id,event,action,max_attempts,attempts,status,next_at,history,created_at)
  values(p_tenant,w.id||':'||v_event,w.id,v_event,p_event,w.body->'action',(w.body->>'maxAttempts')::int,0,'queued',v_at,
   jsonb_build_array(jsonb_build_object('type','enqueued','at',p_now_ms)),v_at);
  v_ids:=v_ids||(w.id||':'||v_event);
 end loop;
 return jsonb_build_object('accepted',true,'runIds',to_jsonb(v_ids));
end $$;

create or replace function public.gi_claim_due(p_tenant text,p_now_ms bigint,p_batch int,p_lease_ms bigint,p_exclude text[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_at timestamptz:=garciloga_integrations.ts(p_now_ms); v_out jsonb;
begin
 if p_batch not between 1 and 50 or p_lease_ms not between 1000 and 600000 or cardinality(coalesce(p_exclude,'{}'))>50 then
  raise exception 'INVALID_INPUT';
 end if;
 -- Leases agotados pasan a fallidos en lotes con SKIP LOCKED; nunca se ejecutan otra vez.
 with exhausted as (
  select tenant_id,id from garciloga_integrations.runs
  where tenant_id=p_tenant and attempts>=max_attempts
    and ((status='running' and lease_until<=v_at) or (status='queued' and next_at<=v_at))
  order by next_at,id for update skip locked limit 200)
 update garciloga_integrations.runs as r set status='dead',lease_until=null,lease_id=null,last_error='LEASE_EXPIRED',
  history=r.history||jsonb_build_array(jsonb_build_object('type','dead','at',p_now_ms,'attempt',r.attempts,'errorCode','LEASE_EXPIRED'))
 from exhausted where r.tenant_id=exhausted.tenant_id and r.id=exhausted.id;
 with due as (
  select tenant_id,id from garciloga_integrations.runs
  where tenant_id=p_tenant and attempts<max_attempts and not (id=any(coalesce(p_exclude,'{}')))
    and ((status='queued' and next_at<=v_at) or (status='running' and lease_until<=v_at))
  order by next_at,id for update skip locked limit p_batch),
 claimed as (
  update garciloga_integrations.runs as r set attempts=r.attempts+1,status='running',
   lease_until=garciloga_integrations.ts(p_now_ms+p_lease_ms),lease_id=gen_random_uuid(),
   history=r.history||jsonb_build_array(jsonb_build_object('type',case when r.status='running' then 'lease_recovered' else 'started' end,
    'at',p_now_ms,'attempt',r.attempts+1))
  from due where r.tenant_id=due.tenant_id and r.id=due.id returning r.*)
 select coalesce(jsonb_agg(garciloga_integrations.run_json(c::garciloga_integrations.runs)),'[]'::jsonb) into v_out from claimed c;
 return v_out;
end $$;

-- Cierre con fencing: solo el lease vigente puede asentar el resultado (también el éxito).
create or replace function public.gi_settle(p_tenant text,p_run text,p_lease uuid,p_ok boolean,p_retryable boolean,p_error text,p_delay_ms bigint,p_now_ms bigint) returns boolean
language plpgsql security definer set search_path='' as $$
declare v_error text:=case when p_ok then null when p_error ~ '^[A-Z][A-Z0-9_]{1,47}$' then p_error else 'HANDLER_FAILED' end;
 v_next timestamptz:=garciloga_integrations.ts(p_now_ms+case when p_ok then 0 else greatest(0,least(600000,coalesce(p_delay_ms,0))) end);
begin
 update garciloga_integrations.runs set
  status=case when p_ok then 'succeeded' when not coalesce(p_retryable,false) or attempts>=max_attempts then 'dead' else 'queued' end,
  last_error=v_error,lease_until=null,lease_id=null,next_at=v_next,
  history=history||jsonb_build_array(jsonb_build_object('type',
   case when p_ok then 'succeeded' when not coalesce(p_retryable,false) or attempts>=max_attempts then 'dead' else 'queued' end,
   'at',p_now_ms,'attempt',attempts,'errorCode',v_error))
 where tenant_id=p_tenant and id=p_run and lease_id=p_lease and status='running' and lease_until>garciloga_integrations.ts(p_now_ms);
 return found;
end $$;

create or replace function public.gi_list_runs(p_tenant text) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(garciloga_integrations.run_json(r) order by r.created_at desc,r.id desc),'[]'::jsonb)
 from (select * from garciloga_integrations.runs where tenant_id=p_tenant order by created_at desc,id desc limit 200) r
$$;
create or replace function public.gi_retry_dead(p_tenant text,p_run text,p_now_ms bigint) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update garciloga_integrations.runs set status='queued',attempts=0,lease_until=null,lease_id=null,last_error=null,
  next_at=garciloga_integrations.ts(p_now_ms),
  history=history||jsonb_build_array(jsonb_build_object('type','manual_retry','at',p_now_ms))
 where tenant_id=p_tenant and id=p_run and status='dead';
 return found;
end $$;

-- ---------- Conectores (port de postgres-connectors.mjs) ----------
create or replace function public.gi_connector_put(p_tenant text,p_connector text,p_secret_ref text,p_enabled boolean,p_status text,p_last_checked timestamptz) returns void
language sql security definer set search_path='' as $$
 insert into garciloga_integrations.connector_installations(tenant_id,connector_id,secret_ref,enabled,status,last_checked_at)
 values(p_tenant,p_connector,p_secret_ref,p_enabled,p_status,p_last_checked)
 on conflict (tenant_id,connector_id) do update set secret_ref=excluded.secret_ref,enabled=excluded.enabled,status=excluded.status,
  last_checked_at=excluded.last_checked_at,generation=garciloga_integrations.connector_installations.generation+1,updated_at=clock_timestamp()
$$;
create or replace function public.gi_connector_finish(p_tenant text,p_connector text,p_generation bigint,p_verified boolean,p_checked timestamptz) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update garciloga_integrations.connector_installations set status=case when p_verified then 'verified' else 'verification_failed' end,
  last_checked_at=p_checked,generation=generation+1,updated_at=clock_timestamp()
 where tenant_id=p_tenant and connector_id=p_connector and generation=p_generation and enabled;
 return found;
end $$;
create or replace function public.gi_connector_disable(p_tenant text,p_connector text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update garciloga_integrations.connector_installations set enabled=false,status='disabled',generation=generation+1,updated_at=clock_timestamp()
 where tenant_id=p_tenant and connector_id=p_connector;
 return found;
end $$;
create or replace function public.gi_connector_list(p_tenant text,p_connector text default null) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('tenant_id',tenant_id,'connector_id',connector_id,'secret_ref',secret_ref,'enabled',enabled,
  'status',status,'last_checked_at',last_checked_at,'generation',generation) order by connector_id),'[]'::jsonb)
 from (select * from garciloga_integrations.connector_installations where tenant_id=p_tenant
  and (p_connector is null or connector_id=p_connector) order by connector_id limit 200) c
$$;

-- ---------- Retención (port de retention.mjs) ----------
create or replace function public.gi_prune(p_tenant text,p_runs_before timestamptz,p_events_before timestamptz,p_batch int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_runs int; v_events int;
begin
 if p_batch not between 1 and 500 then raise exception 'INVALID_INPUT'; end if;
 with victims as (select tenant_id,id from garciloga_integrations.runs where tenant_id=p_tenant and status in ('succeeded','dead')
   and created_at<p_runs_before order by created_at,id for update skip locked limit p_batch)
 delete from garciloga_integrations.runs r using victims v where r.tenant_id=v.tenant_id and r.id=v.id;
 get diagnostics v_runs=row_count;
 with victims as (select e.tenant_id,e.id from garciloga_integrations.events e where e.tenant_id=p_tenant and e.received_at<p_events_before
   and not exists(select 1 from garciloga_integrations.runs r where r.tenant_id=e.tenant_id and r.event_id=e.id)
   order by e.received_at,e.id for update of e skip locked limit p_batch)
 delete from garciloga_integrations.events e using victims v where e.tenant_id=v.tenant_id and e.id=v.id;
 get diagnostics v_events=row_count;
 return jsonb_build_object('deletedRuns',v_runs,'deletedEvents',v_events);
end $$;

-- ---------- Planificador ----------
-- Tenants con trabajo vencido o lease expirado; solo compañías habilitadas. El worker nunca recibe tenants del cliente.
create or replace function public.gi_due_tenants(p_limit int) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(tenant_id),'[]'::jsonb) from (
  select r.tenant_id from garciloga_integrations.runs r
  where (r.status='queued' and r.next_at<=now()) or (r.status='running' and r.lease_until<=now())
  group by r.tenant_id having public.gi_tenant_enabled(r.tenant_id)
  order by min(coalesce(r.lease_until,r.next_at)) limit greatest(1,least(p_limit,100))) t
$$;
create or replace function public.gi_retention_tenants(p_limit int) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(tenant_id),'[]'::jsonb) from (
  select tenant_id from garciloga_integrations.events group by tenant_id order by min(received_at) limit greatest(1,least(p_limit,100))) t
$$;
create or replace function public.gi_record_tick(p_started_ms bigint,p_tenants int,p_processed int,p_failures int,p_error text) returns void
language sql security definer set search_path='' as $$
 insert into garciloga_integrations.worker_ticks(started_at,tenants,processed,failures,error)
 values(garciloga_integrations.ts(p_started_ms),greatest(p_tenants,0),greatest(p_processed,0),greatest(p_failures,0),
  case when p_error ~ '^[A-Z][A-Z0-9_]{1,47}$' then p_error when p_error is null then null else 'WORKER_FAILURE' end);
 delete from garciloga_integrations.worker_ticks where finished_at<now()-interval '30 days';
$$;
create or replace function public.gi_health() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'queued',(select count(*) from garciloga_integrations.runs where status='queued'),
  'oldest_due_seconds',coalesce((select extract(epoch from now()-min(next_at))::int from garciloga_integrations.runs where status='queued' and next_at<=now()),0),
  'stuck',(select count(*) from garciloga_integrations.runs where status='running' and lease_until<now()-interval '5 minutes'),
  'dead_24h',(select count(*) from garciloga_integrations.runs where status='dead' and (history->-1->>'at')::bigint>(extract(epoch from now()-interval '24 hours')*1000)::bigint),
  'last_tick',(select max(finished_at) from garciloga_integrations.worker_ticks where error is null))
$$;

-- ---------- Política de egress por compañía ----------
create or replace function public.gi_egress_set(p_tenant text,p_host text,p_actor uuid,p_allowed boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_allowed then
  if (select count(*) from garciloga_integrations.egress_allowlist where tenant_id=p_tenant)>=25 then raise exception 'LIMIT_REACHED'; end if;
  insert into garciloga_integrations.egress_allowlist(tenant_id,hostname,approved_by) values(p_tenant,lower(p_host),p_actor)
  on conflict (tenant_id,hostname) do update set approved_by=excluded.approved_by,approved_at=now();
 else
  delete from garciloga_integrations.egress_allowlist where tenant_id=p_tenant and hostname=lower(p_host);
 end if;
end $$;
create or replace function public.gi_egress_hosts(p_tenant text) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(hostname order by hostname),'[]'::jsonb) from garciloga_integrations.egress_allowlist where tenant_id=p_tenant
$$;

-- ---------- Secretos en Supabase Vault con frontera por tenant ----------
-- Nombre fijo 'gi.<uuid de compañía>.<ref>': el tenant es un UUID (sin puntos), así una referencia
-- nunca puede alcanzar el secreto de otra compañía ni otros secretos de la plataforma.
create or replace function public.gi_secret_read(p_tenant uuid,p_ref text) returns text
language plpgsql stable security definer set search_path='' as $$
declare v text;
begin
 if p_ref !~ '^[A-Za-z0-9_.-]{1,128}$' then raise exception 'INVALID_CREDENTIAL_REF'; end if;
 select decrypted_secret into v from vault.decrypted_secrets where name='gi.'||p_tenant::text||'.'||p_ref limit 1;
 return v;
end $$;
create or replace function public.gi_secret_store(p_tenant uuid,p_ref text,p_secret text) returns void
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_name text:='gi.'||p_tenant::text||'.'||p_ref;
begin
 if p_ref !~ '^[A-Za-z0-9_.-]{1,128}$' then raise exception 'INVALID_CREDENTIAL_REF'; end if;
 if length(coalesce(p_secret,'')) not between 32 and 4096 then raise exception 'INVALID_SECRET'; end if;
 select id into v_id from vault.secrets where name=v_name;
 if v_id is null then perform vault.create_secret(p_secret,v_name,'Garciloga F7 integration secret');
 else perform vault.update_secret(v_id,p_secret); end if;
end $$;

do $$ declare f text; begin
 foreach f in array array[
  'gi_tenant_enabled(text)','gi_save_workflow(text,text,text,boolean,jsonb)','gi_workflows_for(text,text)',
  'gi_ingest(text,jsonb,text[],bigint,integer,bigint)','gi_claim_due(text,bigint,integer,bigint,text[])',
  'gi_settle(text,text,uuid,boolean,boolean,text,bigint,bigint)','gi_list_runs(text)','gi_retry_dead(text,text,bigint)',
  'gi_connector_put(text,text,text,boolean,text,timestamptz)','gi_connector_finish(text,text,bigint,boolean,timestamptz)',
  'gi_connector_disable(text,text)','gi_connector_list(text,text)','gi_prune(text,timestamptz,timestamptz,integer)',
  'gi_due_tenants(integer)','gi_retention_tenants(integer)','gi_record_tick(bigint,integer,integer,integer,text)','gi_health()',
  'gi_egress_set(text,text,uuid,boolean)','gi_egress_hosts(text)','gi_secret_read(uuid,text)','gi_secret_store(uuid,text,text)'] loop
  execute format('revoke all on function public.%s from public, anon, authenticated',f);
  execute format('grant execute on function public.%s to service_role',f);
 end loop;
end $$;
revoke all on function garciloga_integrations.ts(bigint) from public;
revoke all on function garciloga_integrations.run_json(garciloga_integrations.runs) from public;
