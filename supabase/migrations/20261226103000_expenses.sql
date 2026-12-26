-- Gastos y recibos (Garciloga). Aditiva. NO mueve dinero: "aprobado" significa autorizado, no pagado.
-- No se conecta con nómina, cobros ni Stripe.
--
--   * Montos en unidades menores enteras (centavos). Nunca se suman monedas distintas.
--   * DRAFT → SUBMITTED → APPROVED | REJECTED | RETURNED | CANCELLED; RETURNED → SUBMITTED.
--   * Aprueba el líder directo o un owner/admin de la empresa. Nadie decide lo propio.
--   * Recibos en bucket privado; se aceptan después de verificar contenido real y SHA-256 en el servidor.
--   * Seguridad (patrón emp_doc_*): RLS sin acceso para anon/authenticated; solo el servidor con service role.

-- ¿Con qué autoridad puede p_actor decidir lo que pide p_subject? null = ninguna. La usan gastos y viajes.
create function public.spend_authority(p_org uuid, p_actor uuid, p_subject uuid) returns text
language sql stable security invoker set search_path = '' as $$
  select case when a.role in ('owner', 'admin') then 'ADMIN'
              when a.role in ('manager', 'supervisor') and s.active and s.reports_to = a.user_id then 'MANAGER' end
  from public.organization_memberships a
  join public.organizations o on o.id = a.organization_id and o.active
  join public.organization_memberships s on s.organization_id = a.organization_id and s.user_id = p_subject
  where a.organization_id = p_org and a.user_id = p_actor and a.active and p_actor <> p_subject
$$;

-- A quién le toca decidir: el líder directo si puede hacerlo; si no hay, los owner/admin. Nunca la propia persona.
create function public.spend_approvers(p_org uuid, p_subject uuid) returns setof uuid
language sql stable security invoker set search_path = '' as $$
  with leader as (
    select l.user_id from public.organization_memberships s
    join public.organization_memberships l on l.organization_id = s.organization_id and l.user_id = s.reports_to and l.active
    where s.organization_id = p_org and s.user_id = p_subject and l.user_id <> p_subject and l.role in ('owner', 'admin', 'manager', 'supervisor'))
  select user_id from leader
  union all
  select m.user_id from public.organization_memberships m
  where m.organization_id = p_org and m.active and m.role in ('owner', 'admin') and m.user_id <> p_subject and not exists (select 1 from leader)
$$;

create table public.expense_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  receipt_required boolean not null default false,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60 and name = btrim(name)),
  active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  unique (organization_id, id)
);
create unique index expense_categories_name_key on public.expense_categories (organization_id, lower(name));

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  user_id uuid not null,
  concept text not null check (char_length(concept) between 3 and 120 and concept = btrim(concept)),
  category_id uuid not null,
  spent_on date not null check (spent_on >= date '2000-01-01'),
  amount_minor bigint not null check (amount_minor between 1 and 999999999999),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  merchant text check (merchant is null or char_length(merchant) between 1 and 120),
  note text check (note is null or char_length(note) between 1 and 500),
  -- Se habilita con el módulo de viajes.
  trip_id uuid constraint expenses_trip_disabled check (trip_id is null),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'SUBMITTED', 'RETURNED', 'APPROVED', 'REJECTED', 'CANCELLED')),
  -- Cambia en cada guardado o transición: quien decide lo hace sobre la versión que vio.
  version integer not null default 1 check (version > 0),
  client_key uuid not null,
  submitted_at timestamptz,
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  decision_reason text check (decision_reason is null or char_length(decision_reason) between 5 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status in ('APPROVED', 'REJECTED', 'RETURNED')) = (decided_at is not null)),
  check ((decided_at is null) = (decided_by is null)),
  check (decided_by is null or decided_by <> user_id),
  check (status not in ('REJECTED', 'RETURNED') or decision_reason is not null),
  check (status = 'DRAFT' or submitted_at is not null),
  unique (organization_id, user_id, id),
  unique (organization_id, user_id, client_key),
  foreign key (organization_id, user_id) references public.organization_memberships(organization_id, user_id) on delete cascade,
  foreign key (organization_id, category_id) references public.expense_categories(organization_id, id)
);
create index expenses_owner_idx on public.expenses (organization_id, user_id, spent_on desc);
create index expenses_status_idx on public.expenses (organization_id, status, submitted_at desc);

create table public.expense_receipts (
  id uuid primary key,
  organization_id uuid not null,
  user_id uuid not null,
  expense_id uuid not null,
  object_path text not null unique,
  filename text not null check (char_length(filename) between 1 and 200),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/heic', 'application/pdf', 'application/xml')),
  byte_size bigint not null check (byte_size between 1 and 10485760),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  foreign key (organization_id, user_id, expense_id) references public.expenses(organization_id, user_id, id) on delete cascade
);
create index expense_receipts_expense_idx on public.expense_receipts (expense_id);
create index expense_receipts_sha_idx on public.expense_receipts (organization_id, sha256);

-- Subidas preparadas que todavía no se verifican (gasto o reservación de un viaje). Vencen a los 30 minutos.
create table public.spend_pending_uploads (
  id uuid primary key,
  organization_id uuid not null,
  user_id uuid not null,
  target text not null check (target in ('EXPENSE', 'TRIP_ITEM')),
  target_id uuid not null,
  object_path text not null unique,
  filename text not null check (char_length(filename) between 1 and 200),
  declared_mime text not null,
  declared_size bigint not null check (declared_size between 1 and 10485760),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 minutes',
  foreign key (organization_id, user_id) references public.organization_memberships(organization_id, user_id) on delete cascade
);
create index spend_pending_uploads_expiry_idx on public.spend_pending_uploads (organization_id, user_id, expires_at);

-- Bitácora inmutable: quién, qué, cuándo y motivo. Sobrevive al borrado de un borrador.
create table public.expense_events (
  id bigint generated always as identity primary key,
  organization_id uuid not null,
  -- null en los cambios de configuración de la empresa.
  expense_id uuid,
  user_id uuid,
  actor_id uuid not null,
  action text not null check (action in ('CREATED', 'UPDATED', 'SUBMITTED', 'RETURNED', 'APPROVED', 'REJECTED', 'CANCELLED', 'DELETED', 'RECEIPT_ADDED', 'RECEIPT_REMOVED', 'RECEIPT_DOWNLOADED', 'SETTINGS_CHANGED', 'CATEGORY_CREATED', 'CATEGORY_UPDATED')),
  from_status text,
  to_status text,
  reason text check (reason is null or char_length(reason) <= 500),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index expense_events_expense_idx on public.expense_events (organization_id, expense_id, id);

alter table public.expense_settings enable row level security;
alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_receipts enable row level security;
alter table public.spend_pending_uploads enable row level security;
alter table public.expense_events enable row level security;
revoke all on public.expense_settings, public.expense_categories, public.expenses, public.expense_receipts, public.spend_pending_uploads, public.expense_events
  from public, anon, authenticated, service_role;
grant select, insert, update on public.expense_settings, public.expense_categories to service_role;
grant select, insert, update, delete on public.expenses to service_role;
grant select, insert, delete on public.expense_receipts to service_role;
-- update: lo exige el bloqueo de fila (for update) al registrar una subida.
grant select, insert, update, delete on public.spend_pending_uploads to service_role;
grant select, insert on public.expense_events to service_role;

create function public.spend_append_only() returns trigger language plpgsql security invoker set search_path = '' as $$
begin raise exception 'SPEND_APPEND_ONLY' using errcode = '23514'; end $$;
create trigger expense_events_immutable before update or delete on public.expense_events for each row execute function public.spend_append_only();
create trigger expense_events_no_truncate before truncate on public.expense_events for each statement execute function public.spend_append_only();

-- Segunda barrera: ni un error del servidor puede saltarse un estado, editar algo decidido o borrar algo enviado.
create function public.expenses_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- Un borrado en cascada (se elimina la membresía) llega desde otro trigger; el directo es solo para borradores.
    if pg_trigger_depth() = 1 and old.status <> 'DRAFT' then raise exception 'EXPENSE_NOT_EDITABLE' using errcode = '23514'; end if;
    return old;
  end if;
  if new.id <> old.id or new.organization_id <> old.organization_id or new.user_id <> old.user_id or new.client_key <> old.client_key or new.created_at <> old.created_at then
    raise exception 'EXPENSE_IMMUTABLE' using errcode = '23514'; end if;
  if old.status in ('APPROVED', 'REJECTED', 'CANCELLED') then raise exception 'EXPENSE_NOT_EDITABLE' using errcode = '23514'; end if;
  if new.version <> old.version + 1 then raise exception 'EXPENSE_STALE' using errcode = '23514'; end if;
  if new.status <> old.status and not ((old.status in ('DRAFT', 'RETURNED') and new.status = 'SUBMITTED')
     or (old.status = 'SUBMITTED' and new.status in ('APPROVED', 'REJECTED', 'RETURNED', 'CANCELLED'))) then
    raise exception 'EXPENSE_INVALID_TRANSITION' using errcode = '23514'; end if;
  if (new.concept, new.category_id, new.spent_on, new.amount_minor, new.currency, new.merchant, new.note, new.trip_id)
     is distinct from (old.concept, old.category_id, old.spent_on, old.amount_minor, old.currency, old.merchant, old.note, old.trip_id)
     and (old.status not in ('DRAFT', 'RETURNED') or new.status <> old.status) then
    raise exception 'EXPENSE_NOT_EDITABLE' using errcode = '23514'; end if;
  return new;
end $$;
create trigger expenses_guard before update or delete on public.expenses for each row execute function public.expenses_guard();

create function public.expense_receipts_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then raise exception 'EXPENSE_IMMUTABLE' using errcode = '23514'; end if;
  if tg_op = 'DELETE' then
    if pg_trigger_depth() = 1 and not exists (select 1 from public.expenses e where e.id = old.expense_id and e.status in ('DRAFT', 'RETURNED')) then
      raise exception 'EXPENSE_NOT_EDITABLE' using errcode = '23514'; end if;
    return old;
  end if;
  if not exists (select 1 from public.expenses e where e.id = new.expense_id and e.status in ('DRAFT', 'RETURNED')) then raise exception 'EXPENSE_NOT_EDITABLE' using errcode = '23514'; end if;
  return new;
end $$;
create trigger expense_receipts_guard before insert or update or delete on public.expense_receipts for each row execute function public.expense_receipts_guard();

create function public.spend_active_member(p_org uuid, p_actor uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.organization_memberships m join public.organizations o on o.id = m.organization_id and o.active
    where m.organization_id = p_org and m.user_id = p_actor and m.active)
$$;

-- Categorías de arranque; solo la primera vez que la empresa abre el módulo.
create function public.expense_ensure_defaults(p_org uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.expense_settings (organization_id) values (p_org) on conflict (organization_id) do nothing;
  if found then
    insert into public.expense_categories (organization_id, name, sort_order)
      select p_org, v.name, v.n * 10 from (values ('Comidas', 1), ('Transporte', 2), ('Hospedaje', 3), ('Materiales de trabajo', 4), ('Software y suscripciones', 5), ('Capacitación', 6), ('Otros', 7)) v(name, n)
      on conflict do nothing;
  end if;
end $$;

-- Crea o edita. La clave del cliente hace que un doble envío del formulario devuelva el mismo gasto.
create function public.expense_save(p_org uuid, p_actor uuid, p_expense uuid, p_version integer, p_client_key uuid, p_data jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare e public.expenses; n public.expenses; v_active boolean; v_changed text[];
begin
  if not public.spend_active_member(p_org, p_actor) then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  n.concept := p_data ->> 'concept'; n.category_id := (p_data ->> 'category_id')::uuid; n.spent_on := (p_data ->> 'spent_on')::date;
  n.amount_minor := (p_data ->> 'amount_minor')::bigint; n.currency := p_data ->> 'currency'; n.merchant := p_data ->> 'merchant'; n.note := p_data ->> 'note';
  n.trip_id := (p_data ->> 'trip_id')::uuid;
  if p_expense is null then
    select * into e from public.expenses where organization_id = p_org and user_id = p_actor and client_key = p_client_key;
    if found then return jsonb_build_object('id', e.id, 'version', e.version, 'created', false); end if;
  else
    select * into e from public.expenses where id = p_expense and organization_id = p_org and user_id = p_actor for update;
    if not found then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
    if e.status not in ('DRAFT', 'RETURNED') then raise exception 'EXPENSE_NOT_EDITABLE' using errcode = '23514'; end if;
    if e.version is distinct from p_version then raise exception 'EXPENSE_STALE' using errcode = '23514'; end if;
  end if;
  select c.active into v_active from public.expense_categories c where c.organization_id = p_org and c.id = n.category_id;
  if v_active is null or (not v_active and n.category_id is distinct from e.category_id) then raise exception 'EXPENSE_CATEGORY' using errcode = '23514'; end if;

  if p_expense is null then
    insert into public.expenses (organization_id, user_id, concept, category_id, spent_on, amount_minor, currency, merchant, note, trip_id, client_key)
      values (p_org, p_actor, n.concept, n.category_id, n.spent_on, n.amount_minor, n.currency, n.merchant, n.note, n.trip_id, p_client_key)
      on conflict (organization_id, user_id, client_key) do nothing returning * into e;
    if not found then
      select * into e from public.expenses where organization_id = p_org and user_id = p_actor and client_key = p_client_key;
      return jsonb_build_object('id', e.id, 'version', e.version, 'created', false);
    end if;
    insert into public.expense_events (organization_id, expense_id, user_id, actor_id, action, to_status, detail)
      values (p_org, e.id, p_actor, p_actor, 'CREATED', 'DRAFT', jsonb_build_object('amount_minor', e.amount_minor, 'currency', e.currency));
    return jsonb_build_object('id', e.id, 'version', e.version, 'created', true);
  end if;

  v_changed := array_remove(array[
    case when n.concept is distinct from e.concept then 'concept' end, case when n.category_id is distinct from e.category_id then 'category' end,
    case when n.spent_on is distinct from e.spent_on then 'spent_on' end, case when (n.amount_minor, n.currency) is distinct from (e.amount_minor, e.currency) then 'amount' end,
    case when n.merchant is distinct from e.merchant then 'merchant' end, case when n.note is distinct from e.note then 'note' end, case when n.trip_id is distinct from e.trip_id then 'trip' end], null);
  if cardinality(v_changed) = 0 then return jsonb_build_object('id', e.id, 'version', e.version, 'created', false); end if;
  update public.expenses set concept = n.concept, category_id = n.category_id, spent_on = n.spent_on, amount_minor = n.amount_minor, currency = n.currency,
    merchant = n.merchant, note = n.note, trip_id = n.trip_id, version = version + 1, updated_at = now() where id = e.id;
  insert into public.expense_events (organization_id, expense_id, user_id, actor_id, action, from_status, to_status, detail)
    values (p_org, e.id, p_actor, p_actor, 'UPDATED', e.status, e.status, jsonb_build_object('changed', to_jsonb(v_changed),
      'from', jsonb_build_object('amount_minor', e.amount_minor, 'currency', e.currency), 'to', jsonb_build_object('amount_minor', n.amount_minor, 'currency', n.currency)));
  return jsonb_build_object('id', e.id, 'version', e.version + 1, 'created', false);
end $$;

-- Una sola puerta para cambiar de estado. Bloquea la fila, así que dos decisiones a la vez dejan una sola.
create function public.expense_transition(p_org uuid, p_actor uuid, p_expense uuid, p_version integer, p_action text, p_reason text default null) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare e public.expenses; v_to text; v_auth text; v_reason text := nullif(btrim(coalesce(p_reason, ''), E' \t\r\n'), '');
begin
  if not public.spend_active_member(p_org, p_actor) then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into e from public.expenses where id = p_expense and organization_id = p_org for update;
  if not found then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  v_to := case p_action when 'submit' then 'SUBMITTED' when 'cancel' then 'CANCELLED' when 'approve' then 'APPROVED' when 'return' then 'RETURNED' when 'reject' then 'REJECTED' end;
  if v_to is null then raise exception 'EXPENSE_INVALID_TRANSITION' using errcode = '23514'; end if;

  if p_action in ('submit', 'cancel') then
    if e.user_id <> p_actor then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
    -- El segundo clic del mismo envío no es un error.
    if e.status = v_to and e.version = p_version + 1 then return jsonb_build_object('version', e.version, 'changed', false, 'status', e.status); end if;
    if (p_action = 'submit' and e.status not in ('DRAFT', 'RETURNED')) or (p_action = 'cancel' and e.status <> 'SUBMITTED') then
      raise exception 'EXPENSE_INVALID_TRANSITION' using errcode = '23514'; end if;
  else
    if e.user_id = p_actor then raise exception 'EXPENSE_SELF_APPROVAL' using errcode = '42501'; end if;
    v_auth := public.spend_authority(p_org, p_actor, e.user_id);
    -- Un borrador ajeno no existe para quien aprueba.
    if v_auth is null or e.status = 'DRAFT' then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
    if e.status = v_to and e.decided_by = p_actor and e.version = p_version + 1 then return jsonb_build_object('version', e.version, 'changed', false, 'status', e.status); end if;
    if e.status <> 'SUBMITTED' then raise exception 'EXPENSE_INVALID_TRANSITION' using errcode = '23514'; end if;
    if p_action in ('return', 'reject') and (v_reason is null or char_length(v_reason) not between 5 and 500) then raise exception 'EXPENSE_REASON_REQUIRED' using errcode = '23514'; end if;
  end if;
  if e.version is distinct from p_version then raise exception 'EXPENSE_STALE' using errcode = '23514'; end if;

  if p_action = 'submit' then
    if coalesce((select s.receipt_required from public.expense_settings s where s.organization_id = p_org), false)
       and not exists (select 1 from public.expense_receipts r where r.expense_id = e.id) then raise exception 'EXPENSE_RECEIPT_REQUIRED' using errcode = '23514'; end if;
    if not exists (select 1 from public.spend_approvers(p_org, e.user_id)) then raise exception 'EXPENSE_NO_APPROVER' using errcode = '23514'; end if;
  end if;

  update public.expenses set status = v_to, version = version + 1, updated_at = now(),
    submitted_at = case when p_action = 'submit' then now() else submitted_at end,
    decided_by = case when p_action in ('approve', 'return', 'reject') then p_actor end,
    decided_at = case when p_action in ('approve', 'return', 'reject') then now() end,
    decision_reason = case when p_action in ('return', 'reject') then v_reason end where id = e.id;
  insert into public.expense_events (organization_id, expense_id, user_id, actor_id, action, from_status, to_status, reason, detail)
    values (p_org, e.id, e.user_id, p_actor, v_to, e.status, v_to, case when p_action in ('return', 'reject') then v_reason end,
      jsonb_build_object('version', e.version + 1, 'amount_minor', e.amount_minor, 'currency', e.currency) || case when v_auth is null then '{}'::jsonb else jsonb_build_object('authority', v_auth) end);
  return jsonb_build_object('version', e.version + 1, 'changed', true, 'status', v_to);
end $$;

-- Solo borradores propios. Devuelve las rutas de los recibos para quitarlos del almacenamiento.
create function public.expense_delete_draft(p_org uuid, p_actor uuid, p_expense uuid) returns text[]
language plpgsql security invoker set search_path = '' as $$
declare e public.expenses; v_paths text[];
begin
  if not public.spend_active_member(p_org, p_actor) then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into e from public.expenses where id = p_expense and organization_id = p_org and user_id = p_actor for update;
  if not found then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  if e.status <> 'DRAFT' then raise exception 'EXPENSE_INVALID_TRANSITION' using errcode = '23514'; end if;
  select coalesce(array_agg(object_path), '{}') into v_paths from (
    select object_path from public.expense_receipts where expense_id = e.id
    union all select object_path from public.spend_pending_uploads where target = 'EXPENSE' and target_id = e.id and organization_id = p_org) x;
  delete from public.spend_pending_uploads where target = 'EXPENSE' and target_id = e.id and organization_id = p_org;
  insert into public.expense_events (organization_id, expense_id, user_id, actor_id, action, from_status, detail)
    values (p_org, e.id, p_actor, p_actor, 'DELETED', 'DRAFT', jsonb_build_object('amount_minor', e.amount_minor, 'currency', e.currency));
  delete from public.expenses where id = e.id;
  return v_paths;
end $$;

-- Registra un recibo YA verificado por el servidor. Bloquea el gasto para que no se envíe a media subida.
create function public.expense_receipt_add(p_org uuid, p_actor uuid, p_pending uuid, p_mime text, p_size bigint, p_sha text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare p public.spend_pending_uploads; e public.expenses;
begin
  select * into p from public.spend_pending_uploads where id = p_pending and organization_id = p_org and user_id = p_actor and target = 'EXPENSE' for update;
  if not found or p.expires_at < now() then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into e from public.expenses where id = p.target_id and organization_id = p_org and user_id = p_actor for update;
  if not found then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  if e.status not in ('DRAFT', 'RETURNED') then raise exception 'EXPENSE_NOT_EDITABLE' using errcode = '23514'; end if;
  if (select count(*) from public.expense_receipts where expense_id = e.id) >= 10 then raise exception 'EXPENSE_RECEIPT_LIMIT' using errcode = '23514'; end if;
  if exists (select 1 from public.expense_receipts where expense_id = e.id and sha256 = p_sha) then raise exception 'EXPENSE_RECEIPT_REPEATED' using errcode = '23514'; end if;
  insert into public.expense_receipts (id, organization_id, user_id, expense_id, object_path, filename, mime_type, byte_size, sha256)
    values (p.id, p_org, p_actor, e.id, p.object_path, p.filename, p_mime, p_size, p_sha);
  delete from public.spend_pending_uploads where id = p.id;
  insert into public.expense_events (organization_id, expense_id, user_id, actor_id, action, from_status, to_status, detail)
    values (p_org, e.id, p_actor, p_actor, 'RECEIPT_ADDED', e.status, e.status, jsonb_build_object('receipt_id', p.id, 'sha256', p_sha, 'bytes', p_size));
  return p.id;
end $$;

create function public.expense_receipt_remove(p_org uuid, p_actor uuid, p_receipt uuid) returns text
language plpgsql security invoker set search_path = '' as $$
declare r public.expense_receipts; e public.expenses;
begin
  if not public.spend_active_member(p_org, p_actor) then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into r from public.expense_receipts where id = p_receipt and organization_id = p_org and user_id = p_actor;
  if not found then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into e from public.expenses where id = r.expense_id for update;
  if e.status not in ('DRAFT', 'RETURNED') then raise exception 'EXPENSE_NOT_EDITABLE' using errcode = '23514'; end if;
  delete from public.expense_receipts where id = r.id;
  if not found then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  insert into public.expense_events (organization_id, expense_id, user_id, actor_id, action, from_status, to_status, detail)
    values (p_org, e.id, p_actor, p_actor, 'RECEIPT_REMOVED', e.status, e.status, jsonb_build_object('receipt_id', r.id, 'sha256', r.sha256));
  return r.object_path;
end $$;

-- Totales por moneda y estado con los mismos filtros de la lista. Nunca suma monedas distintas.
create function public.expense_totals(p_org uuid, p_users uuid[], p_status text[], p_category uuid default null, p_currency text default null, p_from date default null, p_to date default null)
returns table (currency text, status text, items bigint, total_minor text)
language sql stable security invoker set search_path = '' as $$
  select e.currency, e.status, count(*), sum(e.amount_minor)::text from public.expenses e
  where e.organization_id = p_org and (p_users is null or e.user_id = any (p_users)) and e.status = any (p_status)
    and (p_category is null or e.category_id = p_category) and (p_currency is null or e.currency = p_currency)
    and (p_from is null or e.spent_on >= p_from) and (p_to is null or e.spent_on <= p_to)
  group by e.currency, e.status order by e.currency, e.status
$$;

-- Configuración: solo owner/admin.
create function public.expense_configure(p_org uuid, p_actor uuid, p_action text, p_category uuid, p_name text, p_flag boolean) returns void
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid; v_name text := btrim(coalesce(p_name, ''));
begin
  if not exists (select 1 from public.organization_memberships m join public.organizations o on o.id = m.organization_id and o.active
    where m.organization_id = p_org and m.user_id = p_actor and m.active and m.role in ('owner', 'admin')) then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public.expense_ensure_defaults(p_org);
  -- Un cambio de configuración a la vez por empresa: así nunca se quedan sin categorías activas.
  perform 1 from public.expense_settings where organization_id = p_org for update;
  if p_action = 'receipt_required' then
    update public.expense_settings set receipt_required = p_flag, updated_by = p_actor, updated_at = now() where organization_id = p_org and receipt_required <> p_flag;
    if found then insert into public.expense_events (organization_id, actor_id, action, detail) values (p_org, p_actor, 'SETTINGS_CHANGED', jsonb_build_object('receipt_required', p_flag)); end if;
    return;
  end if;
  if p_action in ('category_create', 'category_rename') and char_length(v_name) not between 2 and 60 then raise exception 'EXPENSE_CATEGORY_NAME' using errcode = '23514'; end if;
  if p_action = 'category_create' then
    if (select count(*) from public.expense_categories where organization_id = p_org) >= 60 then raise exception 'EXPENSE_CATEGORY_LIMIT' using errcode = '23514'; end if;
    insert into public.expense_categories (organization_id, name) values (p_org, v_name) returning id into v_id;
    insert into public.expense_events (organization_id, actor_id, action, detail) values (p_org, p_actor, 'CATEGORY_CREATED', jsonb_build_object('category_id', v_id, 'name', v_name));
    return;
  end if;
  if not exists (select 1 from public.expense_categories where organization_id = p_org and id = p_category) then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_action = 'category_rename' then
    update public.expense_categories set name = v_name where id = p_category;
  elsif p_action = 'category_active' then
    if not p_flag and not exists (select 1 from public.expense_categories where organization_id = p_org and active and id <> p_category) then raise exception 'EXPENSE_CATEGORY_LAST' using errcode = '23514'; end if;
    update public.expense_categories set active = p_flag where id = p_category;
  else raise exception 'EXPENSE_INVALID_TRANSITION' using errcode = '23514'; end if;
  insert into public.expense_events (organization_id, actor_id, action, detail)
    values (p_org, p_actor, 'CATEGORY_UPDATED', jsonb_strip_nulls(jsonb_build_object('category_id', p_category, 'name', nullif(v_name, ''), 'active', p_flag)));
end $$;

revoke all on function public.spend_authority(uuid, uuid, uuid), public.spend_approvers(uuid, uuid), public.spend_append_only(), public.expenses_guard(), public.expense_receipts_guard(),
  public.spend_active_member(uuid, uuid), public.expense_ensure_defaults(uuid), public.expense_save(uuid, uuid, uuid, integer, uuid, jsonb),
  public.expense_transition(uuid, uuid, uuid, integer, text, text), public.expense_delete_draft(uuid, uuid, uuid), public.expense_receipt_add(uuid, uuid, uuid, text, bigint, text),
  public.expense_receipt_remove(uuid, uuid, uuid), public.expense_totals(uuid, uuid[], text[], uuid, text, date, date), public.expense_configure(uuid, uuid, text, uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function public.spend_authority(uuid, uuid, uuid), public.spend_approvers(uuid, uuid), public.spend_active_member(uuid, uuid), public.expense_ensure_defaults(uuid),
  public.expense_save(uuid, uuid, uuid, integer, uuid, jsonb), public.expense_transition(uuid, uuid, uuid, integer, text, text), public.expense_delete_draft(uuid, uuid, uuid),
  public.expense_receipt_add(uuid, uuid, uuid, text, bigint, text), public.expense_receipt_remove(uuid, uuid, uuid),
  public.expense_totals(uuid, uuid[], text[], uuid, text, date, date), public.expense_configure(uuid, uuid, text, uuid, text, boolean) to service_role;

-- Bucket privado: 10 MB, solo los tipos verificados. Sin políticas para anon/authenticated.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('expense-receipts', 'expense-receipts', false, 10485760, array['image/jpeg', 'image/png', 'image/heic', 'application/pdf', 'application/xml'])
on conflict (id) do nothing;
