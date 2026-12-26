-- Viajes e itinerarios (Garciloga). Aditiva; requiere 20261226103000 (gastos).
-- Las reservaciones se registran a mano: aquí no se compra, no se aparta y no se conecta ningún proveedor.
--
--   * Mismos estados, aprobadores y candados que gastos (spend_authority / spend_approvers).
--   * Cambiar destino, fechas, presupuesto o moneda de un viaje aprobado lo regresa a aprobación.
--   * Un gasto solo se liga a un viaje propio que esté aprobado en ese momento.
--   * El cruce con ausencias se consulta desde el servidor; no modifica ausencias ni viajes.

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  user_id uuid not null,
  destination text not null check (char_length(destination) between 2 and 120 and destination = btrim(destination)),
  purpose text not null check (char_length(purpose) between 5 and 500),
  starts_on date not null check (starts_on >= date '2000-01-01'),
  ends_on date not null check (ends_on <= starts_on + 365),
  budget_minor bigint not null check (budget_minor between 1 and 999999999999),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'SUBMITTED', 'RETURNED', 'APPROVED', 'REJECTED', 'CANCELLED')),
  version integer not null default 1 check (version > 0),
  client_key uuid not null,
  submitted_at timestamptz,
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  decision_reason text check (decision_reason is null or char_length(decision_reason) between 5 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  check ((status in ('APPROVED', 'REJECTED', 'RETURNED')) = (decided_at is not null)),
  check ((decided_at is null) = (decided_by is null)),
  check (decided_by is null or decided_by <> user_id),
  check (status not in ('REJECTED', 'RETURNED') or decision_reason is not null),
  check (status = 'DRAFT' or submitted_at is not null),
  unique (organization_id, user_id, id),
  unique (organization_id, user_id, client_key),
  foreign key (organization_id, user_id) references public.organization_memberships(organization_id, user_id) on delete cascade
);
create index trips_owner_idx on public.trips (organization_id, user_id, starts_on desc);
create index trips_status_idx on public.trips (organization_id, status, submitted_at desc);

create table public.trip_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  user_id uuid not null,
  trip_id uuid not null,
  kind text not null check (kind in ('FLIGHT', 'HOTEL', 'TRANSPORT', 'OTHER')),
  provider text not null check (char_length(provider) between 2 and 120),
  confirmation_code text check (confirmation_code is null or char_length(confirmation_code) between 1 and 60),
  -- El instante exacto y la zona en la que se escribió: cada extremo puede estar en otra ciudad.
  starts_at timestamptz not null,
  starts_tz text not null check (char_length(starts_tz) between 3 and 64),
  ends_at timestamptz,
  ends_tz text check (ends_tz is null or char_length(ends_tz) between 3 and 64),
  cost_minor bigint check (cost_minor is null or cost_minor between 0 and 999999999999),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  note text check (note is null or char_length(note) between 1 and 500),
  version integer not null default 1 check (version > 0),
  client_key uuid not null,
  object_path text unique,
  filename text check (filename is null or char_length(filename) between 1 and 200),
  mime_type text check (mime_type is null or mime_type in ('image/jpeg', 'image/png', 'image/heic', 'application/pdf', 'application/xml')),
  byte_size bigint check (byte_size is null or byte_size between 1 and 10485760),
  sha256 text check (sha256 is null or sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at),
  check ((ends_at is null) = (ends_tz is null)),
  check ((cost_minor is null) = (currency is null)),
  check (num_nulls(object_path, filename, mime_type, byte_size, sha256) in (0, 5)),
  unique (trip_id, client_key),
  foreign key (organization_id, user_id, trip_id) references public.trips(organization_id, user_id, id) on delete cascade
);
create index trip_items_trip_idx on public.trip_items (trip_id, starts_at);

create table public.trip_events (
  id bigint generated always as identity primary key,
  organization_id uuid not null,
  trip_id uuid not null,
  user_id uuid not null,
  actor_id uuid not null,
  action text not null check (action in ('CREATED', 'UPDATED', 'SUBMITTED', 'REAPPROVAL', 'RETURNED', 'APPROVED', 'REJECTED', 'CANCELLED', 'DELETED', 'ITEM_ADDED', 'ITEM_UPDATED', 'ITEM_REMOVED', 'FILE_ADDED', 'FILE_REMOVED', 'FILE_DOWNLOADED')),
  from_status text,
  to_status text,
  reason text check (reason is null or char_length(reason) <= 500),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index trip_events_trip_idx on public.trip_events (organization_id, trip_id, id);

alter table public.trips enable row level security;
alter table public.trip_items enable row level security;
alter table public.trip_events enable row level security;
revoke all on public.trips, public.trip_items, public.trip_events from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.trips, public.trip_items to service_role;
grant select, insert on public.trip_events to service_role;
create trigger trip_events_immutable before update or delete on public.trip_events for each row execute function public.spend_append_only();
create trigger trip_events_no_truncate before truncate on public.trip_events for each statement execute function public.spend_append_only();

create function public.trips_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
declare v_key boolean; v_any boolean;
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() = 1 and old.status <> 'DRAFT' then raise exception 'TRIP_NOT_EDITABLE' using errcode = '23514'; end if;
    return old;
  end if;
  if new.id <> old.id or new.organization_id <> old.organization_id or new.user_id <> old.user_id or new.client_key <> old.client_key or new.created_at <> old.created_at then
    raise exception 'TRIP_IMMUTABLE' using errcode = '23514'; end if;
  if old.status in ('REJECTED', 'CANCELLED') then raise exception 'TRIP_NOT_EDITABLE' using errcode = '23514'; end if;
  if new.version <> old.version + 1 then raise exception 'TRIP_STALE' using errcode = '23514'; end if;
  v_key := (new.destination, new.starts_on, new.ends_on, new.budget_minor, new.currency) is distinct from (old.destination, old.starts_on, old.ends_on, old.budget_minor, old.currency);
  v_any := v_key or new.purpose is distinct from old.purpose;
  if old.status = 'APPROVED' then
    -- Lo aprobado solo sale de aprobado cuando cambia algo que se aprobó, y entonces siempre sale.
    if new.status <> (case when v_key then 'SUBMITTED' else 'APPROVED' end) then raise exception 'TRIP_INVALID_TRANSITION' using errcode = '23514'; end if;
    return new;
  end if;
  if new.status <> old.status and not ((old.status in ('DRAFT', 'RETURNED') and new.status = 'SUBMITTED')
     or (old.status = 'SUBMITTED' and new.status in ('APPROVED', 'REJECTED', 'RETURNED', 'CANCELLED'))) then raise exception 'TRIP_INVALID_TRANSITION' using errcode = '23514'; end if;
  if v_any and (old.status = 'SUBMITTED' or new.status <> old.status) then raise exception 'TRIP_NOT_EDITABLE' using errcode = '23514'; end if;
  return new;
end $$;
create trigger trips_guard before update or delete on public.trips for each row execute function public.trips_guard();

-- El itinerario se puede completar mientras el viaje siga vivo (también ya aprobado).
create function public.trip_items_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
declare v_trip uuid := case when tg_op = 'DELETE' then old.trip_id else new.trip_id end;
begin
  if tg_op = 'UPDATE' and (new.id <> old.id or new.trip_id <> old.trip_id or new.user_id <> old.user_id or new.organization_id <> old.organization_id or new.client_key <> old.client_key) then
    raise exception 'TRIP_IMMUTABLE' using errcode = '23514'; end if;
  if not (tg_op = 'DELETE' and pg_trigger_depth() > 1)
     and not exists (select 1 from public.trips t where t.id = v_trip and t.status not in ('REJECTED', 'CANCELLED')) then raise exception 'TRIP_NOT_EDITABLE' using errcode = '23514'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger trip_items_guard before insert or update or delete on public.trip_items for each row execute function public.trip_items_guard();

create function public.trip_save(p_org uuid, p_actor uuid, p_trip uuid, p_version integer, p_client_key uuid, p_data jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare t public.trips; n public.trips; v_changed text[]; v_key boolean; v_to text;
begin
  if not public.spend_active_member(p_org, p_actor) then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
  n.destination := p_data ->> 'destination'; n.purpose := p_data ->> 'purpose'; n.starts_on := (p_data ->> 'starts_on')::date; n.ends_on := (p_data ->> 'ends_on')::date;
  n.budget_minor := (p_data ->> 'budget_minor')::bigint; n.currency := p_data ->> 'currency';
  if p_trip is null then
    insert into public.trips (organization_id, user_id, destination, purpose, starts_on, ends_on, budget_minor, currency, client_key)
      values (p_org, p_actor, n.destination, n.purpose, n.starts_on, n.ends_on, n.budget_minor, n.currency, p_client_key)
      on conflict (organization_id, user_id, client_key) do nothing returning * into t;
    if not found then
      select * into t from public.trips where organization_id = p_org and user_id = p_actor and client_key = p_client_key;
      return jsonb_build_object('id', t.id, 'version', t.version, 'status', t.status, 'reapproval', false);
    end if;
    insert into public.trip_events (organization_id, trip_id, user_id, actor_id, action, to_status) values (p_org, t.id, p_actor, p_actor, 'CREATED', 'DRAFT');
    return jsonb_build_object('id', t.id, 'version', t.version, 'status', t.status, 'reapproval', false);
  end if;

  select * into t from public.trips where id = p_trip and organization_id = p_org and user_id = p_actor for update;
  if not found then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
  if t.status not in ('DRAFT', 'RETURNED', 'APPROVED') then raise exception 'TRIP_NOT_EDITABLE' using errcode = '23514'; end if;
  if t.version is distinct from p_version then raise exception 'TRIP_STALE' using errcode = '23514'; end if;
  v_changed := array_remove(array[case when n.destination is distinct from t.destination then 'destination' end, case when (n.starts_on, n.ends_on) is distinct from (t.starts_on, t.ends_on) then 'dates' end,
    case when (n.budget_minor, n.currency) is distinct from (t.budget_minor, t.currency) then 'budget' end, case when n.purpose is distinct from t.purpose then 'purpose' end], null);
  if cardinality(v_changed) = 0 then return jsonb_build_object('id', t.id, 'version', t.version, 'status', t.status, 'reapproval', false); end if;
  v_key := t.status = 'APPROVED' and v_changed && array['destination', 'dates', 'budget'];
  if v_key and not exists (select 1 from public.spend_approvers(p_org, p_actor)) then raise exception 'TRIP_NO_APPROVER' using errcode = '23514'; end if;
  v_to := case when v_key then 'SUBMITTED' else t.status end;
  update public.trips set destination = n.destination, purpose = n.purpose, starts_on = n.starts_on, ends_on = n.ends_on, budget_minor = n.budget_minor, currency = n.currency,
    status = v_to, version = version + 1, updated_at = now(), submitted_at = case when v_key then now() else submitted_at end,
    decided_by = case when v_key then null else decided_by end, decided_at = case when v_key then null else decided_at end, decision_reason = case when v_key then null else decision_reason end
    where id = t.id;
  insert into public.trip_events (organization_id, trip_id, user_id, actor_id, action, from_status, to_status, detail)
    values (p_org, t.id, p_actor, p_actor, case when v_key then 'REAPPROVAL' else 'UPDATED' end, t.status, v_to, jsonb_build_object('changed', to_jsonb(v_changed),
      'from', jsonb_build_object('destination', t.destination, 'starts_on', t.starts_on, 'ends_on', t.ends_on, 'budget_minor', t.budget_minor, 'currency', t.currency),
      'to', jsonb_build_object('destination', n.destination, 'starts_on', n.starts_on, 'ends_on', n.ends_on, 'budget_minor', n.budget_minor, 'currency', n.currency)));
  return jsonb_build_object('id', t.id, 'version', t.version + 1, 'status', v_to, 'reapproval', v_key);
end $$;

create function public.trip_transition(p_org uuid, p_actor uuid, p_trip uuid, p_version integer, p_action text, p_reason text default null) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare t public.trips; v_to text; v_auth text; v_reason text := nullif(btrim(coalesce(p_reason, ''), E' \t\r\n'), '');
begin
  if not public.spend_active_member(p_org, p_actor) then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into t from public.trips where id = p_trip and organization_id = p_org for update;
  if not found then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
  v_to := case p_action when 'submit' then 'SUBMITTED' when 'cancel' then 'CANCELLED' when 'approve' then 'APPROVED' when 'return' then 'RETURNED' when 'reject' then 'REJECTED' end;
  if v_to is null then raise exception 'TRIP_INVALID_TRANSITION' using errcode = '23514'; end if;
  if p_action in ('submit', 'cancel') then
    if t.user_id <> p_actor then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
    if t.status = v_to and t.version = p_version + 1 then return jsonb_build_object('version', t.version, 'changed', false, 'status', t.status); end if;
    if (p_action = 'submit' and t.status not in ('DRAFT', 'RETURNED')) or (p_action = 'cancel' and t.status <> 'SUBMITTED') then raise exception 'TRIP_INVALID_TRANSITION' using errcode = '23514'; end if;
  else
    if t.user_id = p_actor then raise exception 'TRIP_SELF_APPROVAL' using errcode = '42501'; end if;
    v_auth := public.spend_authority(p_org, p_actor, t.user_id);
    if v_auth is null or t.status = 'DRAFT' then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
    if t.status = v_to and t.decided_by = p_actor and t.version = p_version + 1 then return jsonb_build_object('version', t.version, 'changed', false, 'status', t.status); end if;
    if t.status <> 'SUBMITTED' then raise exception 'TRIP_INVALID_TRANSITION' using errcode = '23514'; end if;
    if p_action in ('return', 'reject') and (v_reason is null or char_length(v_reason) not between 5 and 500) then raise exception 'TRIP_REASON_REQUIRED' using errcode = '23514'; end if;
  end if;
  if t.version is distinct from p_version then raise exception 'TRIP_STALE' using errcode = '23514'; end if;
  if p_action = 'submit' and not exists (select 1 from public.spend_approvers(p_org, t.user_id)) then raise exception 'TRIP_NO_APPROVER' using errcode = '23514'; end if;
  update public.trips set status = v_to, version = version + 1, updated_at = now(),
    submitted_at = case when p_action = 'submit' then now() else submitted_at end,
    decided_by = case when p_action in ('approve', 'return', 'reject') then p_actor end,
    decided_at = case when p_action in ('approve', 'return', 'reject') then now() end,
    decision_reason = case when p_action in ('return', 'reject') then v_reason end where id = t.id;
  insert into public.trip_events (organization_id, trip_id, user_id, actor_id, action, from_status, to_status, reason, detail)
    values (p_org, t.id, t.user_id, p_actor, v_to, t.status, v_to, case when p_action in ('return', 'reject') then v_reason end,
      jsonb_build_object('version', t.version + 1, 'budget_minor', t.budget_minor, 'currency', t.currency) || case when v_auth is null then '{}'::jsonb else jsonb_build_object('authority', v_auth) end);
  return jsonb_build_object('version', t.version + 1, 'changed', true, 'status', v_to);
end $$;

create function public.trip_delete_draft(p_org uuid, p_actor uuid, p_trip uuid) returns text[]
language plpgsql security invoker set search_path = '' as $$
declare t public.trips; v_paths text[];
begin
  if not public.spend_active_member(p_org, p_actor) then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into t from public.trips where id = p_trip and organization_id = p_org and user_id = p_actor for update;
  if not found then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
  if t.status <> 'DRAFT' then raise exception 'TRIP_INVALID_TRANSITION' using errcode = '23514'; end if;
  select coalesce(array_agg(object_path), '{}') into v_paths from (
    select object_path from public.trip_items where trip_id = t.id and object_path is not null
    union all select p.object_path from public.spend_pending_uploads p join public.trip_items i on i.id = p.target_id where p.target = 'TRIP_ITEM' and i.trip_id = t.id) x;
  delete from public.spend_pending_uploads p using public.trip_items i where p.target = 'TRIP_ITEM' and i.id = p.target_id and i.trip_id = t.id;
  insert into public.trip_events (organization_id, trip_id, user_id, actor_id, action, from_status) values (p_org, t.id, p_actor, p_actor, 'DELETED', 'DRAFT');
  delete from public.trips where id = t.id;
  return v_paths;
end $$;

-- Viaje propio que admite cambios de itinerario; bloquea la fila hasta terminar.
create function public.trip_for_items(p_org uuid, p_actor uuid, p_trip uuid) returns public.trips
language plpgsql security invoker set search_path = '' as $$
declare t public.trips;
begin
  if not public.spend_active_member(p_org, p_actor) then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into t from public.trips where id = p_trip and organization_id = p_org and user_id = p_actor for update;
  if not found then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
  if t.status in ('REJECTED', 'CANCELLED') then raise exception 'TRIP_NOT_EDITABLE' using errcode = '23514'; end if;
  return t;
end $$;

create function public.trip_item_save(p_org uuid, p_actor uuid, p_trip uuid, p_item uuid, p_version integer, p_client_key uuid, p_data jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare t public.trips; i public.trip_items; v_id uuid;
begin
  t := public.trip_for_items(p_org, p_actor, p_trip);
  if p_item is null then
    select id into v_id from public.trip_items where trip_id = t.id and client_key = p_client_key;
    if v_id is not null then return jsonb_build_object('id', v_id); end if;
    if (select count(*) from public.trip_items where trip_id = t.id) >= 50 then raise exception 'TRIP_ITEM_LIMIT' using errcode = '23514'; end if;
    insert into public.trip_items (organization_id, user_id, trip_id, kind, provider, confirmation_code, starts_at, starts_tz, ends_at, ends_tz, cost_minor, currency, note, client_key)
      values (p_org, p_actor, t.id, p_data ->> 'kind', p_data ->> 'provider', p_data ->> 'confirmation_code', (p_data ->> 'starts_at')::timestamptz, p_data ->> 'starts_tz', (p_data ->> 'ends_at')::timestamptz, p_data ->> 'ends_tz',
        (p_data ->> 'cost_minor')::bigint, p_data ->> 'currency', p_data ->> 'note', p_client_key) returning id into v_id;
  else
    select * into i from public.trip_items where id = p_item and trip_id = t.id;
    if not found then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
    if i.version is distinct from p_version then raise exception 'TRIP_STALE' using errcode = '23514'; end if;
    update public.trip_items set kind = p_data ->> 'kind', provider = p_data ->> 'provider', confirmation_code = p_data ->> 'confirmation_code', starts_at = (p_data ->> 'starts_at')::timestamptz, starts_tz = p_data ->> 'starts_tz',
      ends_at = (p_data ->> 'ends_at')::timestamptz, ends_tz = p_data ->> 'ends_tz', cost_minor = (p_data ->> 'cost_minor')::bigint, currency = p_data ->> 'currency', note = p_data ->> 'note', version = version + 1, updated_at = now() where id = i.id;
    v_id := i.id;
  end if;
  insert into public.trip_events (organization_id, trip_id, user_id, actor_id, action, from_status, to_status, detail)
    values (p_org, t.id, p_actor, p_actor, case when p_item is null then 'ITEM_ADDED' else 'ITEM_UPDATED' end, t.status, t.status, jsonb_build_object('item_id', v_id, 'kind', p_data ->> 'kind'));
  return jsonb_build_object('id', v_id);
end $$;

create function public.trip_item_remove(p_org uuid, p_actor uuid, p_item uuid, p_file_only boolean) returns text
language plpgsql security invoker set search_path = '' as $$
declare t public.trips; i public.trip_items;
begin
  select * into i from public.trip_items where id = p_item and organization_id = p_org and user_id = p_actor;
  if not found then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
  t := public.trip_for_items(p_org, p_actor, i.trip_id);
  -- Se vuelve a leer ya con el viaje bloqueado.
  select * into i from public.trip_items where id = p_item;
  if not found or (p_file_only and i.object_path is null) then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_file_only then update public.trip_items set object_path = null, filename = null, mime_type = null, byte_size = null, sha256 = null, updated_at = now() where id = i.id;
  else delete from public.trip_items where id = i.id; end if;
  insert into public.trip_events (organization_id, trip_id, user_id, actor_id, action, from_status, to_status, detail)
    values (p_org, t.id, p_actor, p_actor, case when p_file_only then 'FILE_REMOVED' else 'ITEM_REMOVED' end, t.status, t.status, jsonb_strip_nulls(jsonb_build_object('item_id', i.id, 'kind', i.kind, 'sha256', i.sha256)));
  return i.object_path;
end $$;

-- Un archivo por reservación, ya verificado por el servidor.
create function public.trip_item_attach(p_org uuid, p_actor uuid, p_pending uuid, p_mime text, p_size bigint, p_sha text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare p public.spend_pending_uploads; t public.trips; i public.trip_items;
begin
  select * into p from public.spend_pending_uploads where id = p_pending and organization_id = p_org and user_id = p_actor and target = 'TRIP_ITEM' for update;
  if not found or p.expires_at < now() then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into i from public.trip_items where id = p.target_id and organization_id = p_org and user_id = p_actor;
  if not found then raise exception 'TRIP_NOT_FOUND' using errcode = 'P0002'; end if;
  t := public.trip_for_items(p_org, p_actor, i.trip_id);
  update public.trip_items set object_path = p.object_path, filename = p.filename, mime_type = p_mime, byte_size = p_size, sha256 = p_sha, updated_at = now() where id = i.id and object_path is null;
  if not found then raise exception 'TRIP_FILE_EXISTS' using errcode = '23514'; end if;
  delete from public.spend_pending_uploads where id = p.id;
  insert into public.trip_events (organization_id, trip_id, user_id, actor_id, action, from_status, to_status, detail)
    values (p_org, t.id, p_actor, p_actor, 'FILE_ADDED', t.status, t.status, jsonb_build_object('item_id', i.id, 'sha256', p_sha, 'bytes', p_size));
  return i.id;
end $$;

-- Gastos ligados, por moneda y estado.
create function public.trip_spend(p_org uuid, p_trip uuid, p_status text[]) returns table (currency text, status text, items bigint, total_minor text)
language sql stable security invoker set search_path = '' as $$
  select e.currency, e.status, count(*), sum(e.amount_minor)::text from public.expenses e
  where e.organization_id = p_org and e.trip_id = p_trip and e.status = any (p_status) group by e.currency, e.status order by e.currency, e.status
$$;

-- Se habilita la liga gasto → viaje: propio y aprobado en el momento de ligarlo.
alter table public.expenses drop constraint expenses_trip_disabled;
alter table public.expenses add constraint expenses_trip_fk foreign key (organization_id, user_id, trip_id) references public.trips(organization_id, user_id, id) deferrable initially deferred;
create index expenses_trip_idx on public.expenses (trip_id) where trip_id is not null;
create function public.expenses_trip_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.trip_id is not null and (tg_op = 'INSERT' or new.trip_id is distinct from old.trip_id) then
    perform 1 from public.trips t where t.id = new.trip_id and t.organization_id = new.organization_id and t.user_id = new.user_id and t.status = 'APPROVED' for share;
    if not found then raise exception 'EXPENSE_TRIP' using errcode = '23514'; end if;
  end if;
  return new;
end $$;
create trigger expenses_trip_guard before insert or update of trip_id on public.expenses for each row execute function public.expenses_trip_guard();

revoke all on function public.trips_guard(), public.trip_items_guard(), public.expenses_trip_guard(), public.trip_save(uuid, uuid, uuid, integer, uuid, jsonb), public.trip_transition(uuid, uuid, uuid, integer, text, text),
  public.trip_delete_draft(uuid, uuid, uuid), public.trip_for_items(uuid, uuid, uuid), public.trip_item_save(uuid, uuid, uuid, uuid, integer, uuid, jsonb), public.trip_item_remove(uuid, uuid, uuid, boolean),
  public.trip_item_attach(uuid, uuid, uuid, text, bigint, text), public.trip_spend(uuid, uuid, text[]) from public, anon, authenticated;
grant execute on function public.trip_save(uuid, uuid, uuid, integer, uuid, jsonb), public.trip_transition(uuid, uuid, uuid, integer, text, text), public.trip_delete_draft(uuid, uuid, uuid),
  public.trip_for_items(uuid, uuid, uuid), public.trip_item_save(uuid, uuid, uuid, uuid, integer, uuid, jsonb), public.trip_item_remove(uuid, uuid, uuid, boolean),
  public.trip_item_attach(uuid, uuid, uuid, text, bigint, text), public.trip_spend(uuid, uuid, text[]) to service_role;
