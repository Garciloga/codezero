-- Garciloga Talent · Solicitudes empresariales de headhunting (03-11-2026).
-- Aplicar en QA primero. NO crea vacantes públicas, candidatos, pagos ni facturas.
-- El cliente utiliza API de servidor con sesión y membresía verificada; la Data API pública NO tiene acceso.
begin;
create table if not exists public.talent_employer_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  requested_by uuid not null references auth.users(id),
  request_key uuid not null,
  fingerprint text not null check (length(fingerprint)=64),
  position_key text not null check (length(position_key) between 1 and 120),
  position_title text not null check (length(position_title) between 2 and 160),
  service_kind text not null check (service_kind in ('evaluation','presentation','both')),
  openings integer not null check (openings between 1 and 500),
  requirements text[] not null,
  competencies text[] not null,
  responsibilities text[] not null,
  observable_criteria text[] not null,
  status text not null default 'requested'
    check (status in ('requested','quoted','approved','in_progress','shortlist_ready','completed','rejected','canceled')),
  quote_terms text,
  owner_notes text,
  handled_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, requested_by, request_key),
  check (cardinality(requirements)>0 and cardinality(competencies)>0
    and cardinality(responsibilities)>0 and cardinality(observable_criteria)>0)
);
create index if not exists talent_employer_requests_org_recent
  on public.talent_employer_requests (organization_id,created_at desc);
create index if not exists talent_employer_requests_owner_queue
  on public.talent_employer_requests (status,created_at desc);

create table if not exists public.talent_employer_request_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.talent_employer_requests(id),
  actor_id uuid not null references auth.users(id),
  old_status text,
  new_status text not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists talent_employer_request_events_lookup
  on public.talent_employer_request_events (request_id,created_at desc);

alter table public.talent_employer_requests enable row level security;
alter table public.talent_employer_request_events enable row level security;
revoke all on public.talent_employer_requests from public,anon,authenticated;
revoke all on public.talent_employer_request_events from public,anon,authenticated;
revoke all on sequence public.talent_employer_request_events_id_seq from public,anon,authenticated;
grant select,insert,update on public.talent_employer_requests to service_role;
grant select,insert on public.talent_employer_request_events to service_role;
grant usage,select on sequence public.talent_employer_request_events_id_seq to service_role;
-- Sin políticas para anon/authenticated: sin acceso directo. Servicio solo en backend autorizado.
commit;
