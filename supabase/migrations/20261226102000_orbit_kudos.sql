-- Kudos entre personas de la misma empresa (Garciloga). Aditiva sobre 20261029030000_orbit_x_peer_endorsements:
-- reutiliza su consentimiento y sus etiquetas, y no cambia los reconocimientos por habilidad.
-- Sigue detrás de ORBIT_PEER_ENDORSEMENTS_ENABLED (apagada).
--
--   * Mensaje de 10 a 280 caracteres. Solo a personas activas de la misma empresa que aceptaron recibir reconocimientos.
--   * Lo ven quien envía y quien recibe. Quien recibe decide si lo comparte con su equipo.
--   * Quien envía lo borra; quien recibe lo oculta o lo reporta. Un reporte lo resuelve un owner/admin que no participó.
--   * Máximo 10 al día por persona (día de la Ciudad de México); borrar no devuelve cupo.
--   * No alimenta evaluaciones, competencias ni compensación.

create table public.orbit_kudos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  sender_id uuid not null,
  recipient_id uuid not null,
  skill text not null check (skill in ('collaboration', 'communication', 'leadership', 'problem_solving', 'planning')),
  -- Se vacía al borrarlo; mientras haya un reporte abierto se conserva para que se pueda revisar.
  message text check (message is null or (char_length(message) between 10 and 280 and message = btrim(message))),
  client_key uuid not null,
  created_at timestamptz not null default now(),
  shared_at timestamptz,
  hidden_at timestamptz,
  deleted_at timestamptz,
  reported_at timestamptz,
  report_reason text check (report_reason is null or char_length(report_reason) between 5 and 500),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id),
  resolution text check (resolution in ('KEPT', 'REMOVED')),
  check (sender_id <> recipient_id),
  check (message is not null or deleted_at is not null),
  check ((reported_at is null) = (report_reason is null)),
  check ((resolved_at is null) = (resolution is null) and (resolved_at is null or reported_at is not null)),
  unique (organization_id, sender_id, client_key),
  foreign key (organization_id, sender_id) references public.organization_memberships(organization_id, user_id) on delete cascade,
  foreign key (organization_id, recipient_id) references public.organization_memberships(organization_id, user_id) on delete cascade
);
create index orbit_kudos_recipient_idx on public.orbit_kudos (organization_id, recipient_id, created_at desc) where deleted_at is null;
create index orbit_kudos_sender_idx on public.orbit_kudos (sender_id, created_at desc);
create index orbit_kudos_reported_idx on public.orbit_kudos (organization_id, reported_at) where reported_at is not null and resolved_at is null;

-- Quién, qué, cuándo y motivo. Nunca guarda el mensaje.
create table public.orbit_kudos_events (
  id bigint generated always as identity primary key,
  organization_id uuid not null,
  kudos_id uuid not null,
  actor_id uuid not null,
  action text not null check (action in ('SENT', 'SHARED', 'UNSHARED', 'HIDDEN', 'UNHIDDEN', 'DELETED', 'REPORTED', 'REPORT_KEPT', 'REPORT_REMOVED')),
  reason text check (reason is null or char_length(reason) <= 500),
  created_at timestamptz not null default now()
);
create index orbit_kudos_events_idx on public.orbit_kudos_events (organization_id, kudos_id, id);

alter table public.orbit_kudos enable row level security;
alter table public.orbit_kudos_events enable row level security;
revoke all on public.orbit_kudos, public.orbit_kudos_events from public, anon, authenticated, service_role;
grant select, insert, update on public.orbit_kudos to service_role;
grant select, insert on public.orbit_kudos_events to service_role;

create function public.orbit_kudos_append_only() returns trigger language plpgsql security invoker set search_path = '' as $$
begin raise exception 'ORBIT_KUDOS_APPEND_ONLY' using errcode = '23514'; end $$;
create trigger orbit_kudos_events_immutable before update or delete on public.orbit_kudos_events for each row execute function public.orbit_kudos_append_only();
create trigger orbit_kudos_events_no_truncate before truncate on public.orbit_kudos_events for each statement execute function public.orbit_kudos_append_only();

-- La autoría, el destinatario, la etiqueta y el texto no se editan: el texto solo se vacía al borrar.
create function public.orbit_kudos_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.organization_id <> old.organization_id or new.sender_id <> old.sender_id or new.recipient_id <> old.recipient_id
     or new.skill <> old.skill or new.created_at <> old.created_at or new.client_key <> old.client_key
     or (new.message is not null and new.message is distinct from old.message)
     or (old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at)
     or (old.reported_at is not null and (new.reported_at is distinct from old.reported_at or new.report_reason is distinct from old.report_reason))
     or (old.resolved_at is not null and (new.resolved_at is distinct from old.resolved_at or new.resolution is distinct from old.resolution or new.resolved_by is distinct from old.resolved_by)) then
    raise exception 'ORBIT_KUDOS_IMMUTABLE' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger orbit_kudos_guard before update on public.orbit_kudos for each row execute function public.orbit_kudos_guard();

create function public.orbit_give_kudos(p_org uuid, p_actor uuid, p_recipient uuid, p_skill text, p_message text, p_client_key uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid; v_message text := btrim(coalesce(p_message, ''), E' \t\r\n'); v_day timestamptz;
begin
  if p_actor = p_recipient then raise exception 'KUDOS_SELF' using errcode = '23514'; end if;
  if p_client_key is null or p_skill not in ('collaboration', 'communication', 'leadership', 'problem_solving', 'planning')
     or char_length(v_message) not between 10 and 280 then raise exception 'KUDOS_INVALID' using errcode = '23514'; end if;
  if not exists (select 1 from public.organization_memberships a
    join public.organization_memberships b on b.organization_id = a.organization_id and b.user_id = p_recipient and b.active
    join public.organizations o on o.id = a.organization_id and o.active
    join public.profiles pa on pa.id = a.user_id and pa.status = 'active'
    join public.profiles pb on pb.id = b.user_id and pb.status = 'active'
    join public.orbit_skill_endorsement_consent c on c.organization_id = b.organization_id and c.user_id = b.user_id and c.enabled
    where a.organization_id = p_org and a.user_id = p_actor and a.active) then raise exception 'KUDOS_FORBIDDEN' using errcode = '42501'; end if;
  -- El cupo es por persona, así que los envíos simultáneos de la misma persona se forman.
  perform pg_advisory_xact_lock(hashtextextended('orbit-kudos:' || p_actor, 0));
  select id into v_id from public.orbit_kudos where organization_id = p_org and sender_id = p_actor and client_key = p_client_key;
  if v_id is not null then return v_id; end if;
  v_day := date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City';
  if (select count(*) from public.orbit_kudos where sender_id = p_actor and created_at >= v_day) >= 10 then
    raise exception 'KUDOS_DAILY_LIMIT' using errcode = '23514'; end if;
  insert into public.orbit_kudos (organization_id, sender_id, recipient_id, skill, message, client_key)
    values (p_org, p_actor, p_recipient, p_skill, v_message, p_client_key) returning id into v_id;
  insert into public.orbit_kudos_events (organization_id, kudos_id, actor_id, action) values (p_org, v_id, p_actor, 'SENT');
  return v_id;
end $$;

-- Devuelve true si cambió algo y false si ya estaba así (doble clic).
create function public.orbit_kudos_act(p_org uuid, p_actor uuid, p_kudos uuid, p_action text, p_reason text default null) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare k public.orbit_kudos; v_role text; v_reason text := btrim(coalesce(p_reason, ''), E' \t\r\n'); v_event text;
begin
  select m.role into v_role from public.organization_memberships m join public.organizations o on o.id = m.organization_id and o.active
    join public.profiles p on p.id = m.user_id and p.status = 'active'
    where m.organization_id = p_org and m.user_id = p_actor and m.active;
  if v_role is null then raise exception 'KUDOS_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into k from public.orbit_kudos where id = p_kudos and organization_id = p_org for update;
  if not found then raise exception 'KUDOS_NOT_FOUND' using errcode = 'P0002'; end if;

  if p_action = 'delete' then
    if k.sender_id <> p_actor then raise exception 'KUDOS_NOT_FOUND' using errcode = 'P0002'; end if;
    if k.deleted_at is not null then return false; end if;
    update public.orbit_kudos set deleted_at = now(), shared_at = null,
      message = case when k.reported_at is not null and k.resolved_at is null then k.message end where id = k.id;
    v_event := 'DELETED';
  elsif p_action in ('share', 'unshare', 'hide', 'unhide', 'report') then
    if k.recipient_id <> p_actor or k.deleted_at is not null then raise exception 'KUDOS_NOT_FOUND' using errcode = 'P0002'; end if;
    if p_action = 'share' then
      if k.shared_at is not null then return false; end if;
      if k.hidden_at is not null or k.reported_at is not null then raise exception 'KUDOS_INVALID_TRANSITION' using errcode = '23514'; end if;
      if not exists (select 1 from public.organization_team_members t where t.organization_id = p_org and t.user_id = p_actor) then raise exception 'KUDOS_NO_TEAM' using errcode = '23514'; end if;
      update public.orbit_kudos set shared_at = now() where id = k.id; v_event := 'SHARED';
    elsif p_action = 'unshare' then
      if k.shared_at is null then return false; end if;
      update public.orbit_kudos set shared_at = null where id = k.id; v_event := 'UNSHARED';
    elsif p_action = 'hide' then
      if k.hidden_at is not null then return false; end if;
      update public.orbit_kudos set hidden_at = now(), shared_at = null where id = k.id; v_event := 'HIDDEN';
    elsif p_action = 'unhide' then
      if k.hidden_at is null then return false; end if;
      if k.reported_at is not null and k.resolved_at is null then raise exception 'KUDOS_INVALID_TRANSITION' using errcode = '23514'; end if;
      update public.orbit_kudos set hidden_at = null where id = k.id; v_event := 'UNHIDDEN';
    else
      if k.reported_at is not null then return false; end if;
      if char_length(v_reason) not between 5 and 500 then raise exception 'KUDOS_REASON_REQUIRED' using errcode = '23514'; end if;
      update public.orbit_kudos set reported_at = now(), report_reason = v_reason, hidden_at = coalesce(hidden_at, now()), shared_at = null where id = k.id;
      v_event := 'REPORTED';
    end if;
  elsif p_action in ('keep', 'remove') then
    -- Quien participó en el kudo no decide su propio reporte.
    if v_role not in ('owner', 'admin') or p_actor in (k.sender_id, k.recipient_id) or k.reported_at is null then raise exception 'KUDOS_NOT_FOUND' using errcode = 'P0002'; end if;
    if k.resolved_at is not null then return false; end if;
    update public.orbit_kudos set resolved_at = now(), resolved_by = p_actor, resolution = case when p_action = 'keep' then 'KEPT' else 'REMOVED' end,
      deleted_at = case when p_action = 'remove' then coalesce(k.deleted_at, now()) else k.deleted_at end,
      message = case when p_action = 'remove' or k.deleted_at is not null then null else k.message end where id = k.id;
    v_event := case when p_action = 'keep' then 'REPORT_KEPT' else 'REPORT_REMOVED' end;
  else
    raise exception 'KUDOS_INVALID' using errcode = '23514';
  end if;
  insert into public.orbit_kudos_events (organization_id, kudos_id, actor_id, action, reason)
    values (p_org, k.id, p_actor, v_event, case when p_action = 'report' then v_reason end);
  return true;
end $$;

revoke all on function public.orbit_kudos_append_only(), public.orbit_kudos_guard(), public.orbit_give_kudos(uuid, uuid, uuid, text, text, uuid),
  public.orbit_kudos_act(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.orbit_give_kudos(uuid, uuid, uuid, text, text, uuid), public.orbit_kudos_act(uuid, uuid, uuid, text, text) to service_role;
