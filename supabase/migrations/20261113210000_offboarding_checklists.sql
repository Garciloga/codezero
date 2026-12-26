-- Checklist de salida (offboarding) por persona (Garciloga).
--
-- Complementa, no reemplaza:
--   * company_departures (baja programada del asiento y su sucesor): ese flujo mueve licencias y cobros.
--   * business_ops_onboardings: la incorporación ya tiene plantillas, tareas por área y evidencia; por eso aquí NO hay onboarding.
-- Este checklist cubre lo que ninguno de los dos cubre: devolver equipo, revocar accesos, traspaso, entrevista de salida y
-- finiquito, con responsable, fecha y estado por tarea.
--
-- Quién gestiona una salida: la misma regla que las bajas programadas (public.company_can_offboard): owner/admin de la empresa, o
-- manager/supervisor con la concesión `can_offboard` sobre el equipo de la persona. La persona solo ve su checklist si
-- gestión se lo comparte (`subject_visible`), y solo las tareas que le tocan a ella.
--
-- Seguridad (mismo patrón que emp_doc_*): RLS activado y sin acceso para anon/authenticated; solo el servidor con service role,
-- que vuelve a comprobar sesión, empresa y alcance en cada llamada.

create table if not exists public.hr_offboarding_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  subject_user_id uuid not null,
  last_day date not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'COMPLETED', 'CANCELLED')),
  -- Una salida puede prepararse antes de comunicarla: la persona no la ve hasta que gestión la comparta.
  subject_visible boolean not null default false,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  cancelled_by uuid references auth.users(id),
  cancelled_at timestamptz,
  constraint hr_offboarding_runs_subject_fk foreign key (organization_id, subject_user_id)
    references public.organization_memberships(organization_id, user_id) on delete cascade,
  unique (organization_id, id),
  check ((status = 'COMPLETED') = (completed_at is not null)),
  check ((status = 'CANCELLED') = (cancelled_at is not null))
);
-- Una sola salida abierta por persona.
create unique index if not exists hr_offboarding_one_open
  on public.hr_offboarding_runs (organization_id, subject_user_id) where status = 'OPEN';
create index if not exists hr_offboarding_runs_org_idx
  on public.hr_offboarding_runs (organization_id, status, last_day);

create table if not exists public.hr_offboarding_tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  run_id uuid not null,
  title text not null check (char_length(btrim(title)) between 2 and 160),
  description text check (description is null or char_length(description) <= 500),
  area text not null check (area in ('HR', 'IT', 'MANAGER', 'EMPLOYEE')),
  due_on date not null,
  required boolean not null default true,
  sort_order integer not null default 0,
  status text not null default 'PENDING' check (status in ('PENDING', 'DONE', 'SKIPPED')),
  resolved_by uuid references auth.users(id),
  resolved_at timestamptz,
  note text check (note is null or char_length(note) <= 500),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint hr_offboarding_tasks_run_fk foreign key (organization_id, run_id)
    references public.hr_offboarding_runs(organization_id, id) on delete cascade,
  check ((status = 'PENDING') = (resolved_at is null)),
  check ((status = 'PENDING') = (resolved_by is null)),
  -- Omitir una tarea exige explicar por qué.
  check (status <> 'SKIPPED' or (note is not null and char_length(btrim(note)) >= 3))
);
create index if not exists hr_offboarding_tasks_run_idx on public.hr_offboarding_tasks (organization_id, run_id, sort_order);

-- Bitácora de la salida. Append-only, también para service_role.
create table if not exists public.hr_offboarding_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  run_id uuid not null,
  task_id uuid,
  actor_id uuid not null references auth.users(id),
  action text not null check (action in (
    'STARTED', 'SHARED', 'TASK_DONE', 'TASK_SKIPPED', 'TASK_REOPENED', 'TASK_ADDED', 'COMPLETED', 'CANCELLED')),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint hr_offboarding_events_run_fk foreign key (organization_id, run_id)
    references public.hr_offboarding_runs(organization_id, id) on delete cascade
);
create index if not exists hr_offboarding_events_run_idx on public.hr_offboarding_events (organization_id, run_id, created_at desc);

alter table public.hr_offboarding_runs enable row level security;
alter table public.hr_offboarding_tasks enable row level security;
alter table public.hr_offboarding_events enable row level security;
revoke all on public.hr_offboarding_runs from anon, authenticated;
revoke all on public.hr_offboarding_tasks from anon, authenticated;
revoke all on public.hr_offboarding_events from anon, authenticated;

create or replace function public.hr_offboarding_events_append_only()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  raise exception 'HR_OFFBOARDING_EVENTS_APPEND_ONLY' using errcode = '23514';
end;
$$;
drop trigger if exists hr_offboarding_events_immutable on public.hr_offboarding_events;
create trigger hr_offboarding_events_immutable before update or delete
on public.hr_offboarding_events for each row execute function public.hr_offboarding_events_append_only();
drop trigger if exists hr_offboarding_events_no_truncate on public.hr_offboarding_events;
create trigger hr_offboarding_events_no_truncate before truncate
on public.hr_offboarding_events for each statement execute function public.hr_offboarding_events_append_only();
revoke all on function public.hr_offboarding_events_append_only() from public, anon, authenticated;

-- Salida: identidad inmutable, estado final no se reabre, y no se cierra con tareas obligatorias pendientes.
create or replace function public.hr_offboarding_run_guard()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if new.organization_id <> old.organization_id or new.subject_user_id <> old.subject_user_id
     or new.created_by <> old.created_by or new.created_at <> old.created_at then
    raise exception 'HR_OFFBOARDING_RUN_IDENTITY_IMMUTABLE' using errcode = '23514';
  end if;
  if old.status <> 'OPEN' and (new.status <> old.status or new.completed_at is distinct from old.completed_at
     or new.cancelled_at is distinct from old.cancelled_at or new.last_day <> old.last_day
     or new.subject_visible <> old.subject_visible) then
    raise exception 'HR_OFFBOARDING_RUN_FINAL' using errcode = '23514';
  end if;
  if new.status = 'COMPLETED' and old.status = 'OPEN' and exists (
    select 1 from public.hr_offboarding_tasks t
    where t.organization_id = old.organization_id and t.run_id = old.id and t.required and t.status = 'PENDING') then
    raise exception 'HR_OFFBOARDING_REQUIRED_PENDING' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists hr_offboarding_run_guard_trg on public.hr_offboarding_runs;
create trigger hr_offboarding_run_guard_trg before update on public.hr_offboarding_runs
for each row execute function public.hr_offboarding_run_guard();
revoke all on function public.hr_offboarding_run_guard() from public, anon, authenticated;

-- Tareas: solo se agregan o cambian mientras la salida está abierta; la identidad de la tarea no cambia.
create or replace function public.hr_offboarding_task_guard()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare run_status text;
begin
  select status into run_status from public.hr_offboarding_runs
    where organization_id = new.organization_id and id = new.run_id;
  if run_status is distinct from 'OPEN' then
    raise exception 'HR_OFFBOARDING_RUN_CLOSED' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and (new.organization_id <> old.organization_id or new.run_id <> old.run_id
     or new.area <> old.area or new.created_by <> old.created_by) then
    raise exception 'HR_OFFBOARDING_TASK_IDENTITY_IMMUTABLE' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists hr_offboarding_task_guard_trg on public.hr_offboarding_tasks;
create trigger hr_offboarding_task_guard_trg before insert or update on public.hr_offboarding_tasks
for each row execute function public.hr_offboarding_task_guard();
revoke all on function public.hr_offboarding_task_guard() from public, anon, authenticated;
