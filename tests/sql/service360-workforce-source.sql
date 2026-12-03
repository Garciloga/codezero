-- Minimal attendance layout in the disposable runner. These columns mirror the
-- Time Tracking and Presence Shield tables read by the workforce migration.
create type public.tt_session_state as enum ('OUT_OF_SHIFT','WORKING','ON_BREAK','ON_MEAL','COMPLETED','AUTO_CLOSED_ANOMALY');
create type public.tt_punch_type as enum ('CLOCK_IN','BREAK_START','BREAK_END','JOB_SWITCH','CLOCK_OUT');
create table public.tt_employees (
  id uuid primary key, organization_id uuid not null, user_id uuid, active boolean not null default true,
  unique (organization_id,id), unique (organization_id,user_id)
);
create table public.tt_shifts_scheduled (
  id uuid primary key, organization_id uuid not null, employee_id uuid not null,
  start_utc timestamptz not null, end_utc timestamptz not null, status text not null,
  unique(organization_id,id),
  foreign key (organization_id,employee_id) references public.tt_employees(organization_id,id)
);
create table public.tt_work_sessions (
  id uuid primary key, organization_id uuid not null, employee_id uuid not null, scheduled_shift_id uuid,
  state public.tt_session_state not null, clock_in_utc timestamptz, clock_out_utc timestamptz,
  requires_review boolean not null default false, hr_review_blocked boolean not null default false,
  unique (organization_id,id),
  foreign key (organization_id,employee_id) references public.tt_employees(organization_id,id),
  foreign key (organization_id,scheduled_shift_id) references public.tt_shifts_scheduled(organization_id,id)
);
create table public.tt_time_punches_raw (
  organization_id uuid not null, employee_id uuid not null, work_session_id uuid, client_punch_id text not null,
  punch_type public.tt_punch_type not null, verdict text not null, source text not null, recorded_at_utc timestamptz not null,
  unique (employee_id,client_punch_id),
  foreign key (organization_id,employee_id) references public.tt_employees(organization_id,id),
  foreign key (organization_id,work_session_id) references public.tt_work_sessions(organization_id,id)
);
create table public.tt_presence_shield_evidence (
  organization_id uuid not null, employee_id uuid not null, client_punch_id text not null, recorded_at_utc timestamptz not null,
  result text not null, distance_meters integer, unique (employee_id,client_punch_id),
  foreign key (organization_id,employee_id) references public.tt_employees(organization_id,id)
);
alter table public.tt_employees enable row level security;
alter table public.tt_shifts_scheduled enable row level security;
alter table public.tt_work_sessions enable row level security;
alter table public.tt_time_punches_raw enable row level security;
alter table public.tt_presence_shield_evidence enable row level security;
revoke all on public.tt_employees,public.tt_shifts_scheduled,public.tt_work_sessions,public.tt_time_punches_raw,
  public.tt_presence_shield_evidence from public,anon,authenticated;
