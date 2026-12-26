-- Talent foundation (front 01): shared tenant model, RBAC and RLS for the recruiting module.
-- DRAFT for disposable QA only. Do NOT apply to production until the integration guide
-- (docs/talent/FOUNDATION.md) preflight has been executed and the owner has signed off.
--
-- Design invariants
--  * Tenant = public.organizations. Every talent row carries organization_id and every
--    intra-tenant reference is a composite FK (organization_id, id) so a row can never point
--    at another tenant's row, whatever the caller sends.
--  * Talent roles live in talent_private.member_roles, written only by the server
--    (service_role). Authorization never reads auth.users.raw_user_meta_data / user_metadata.
--  * RLS is enabled on every table; nothing is granted to anon; authenticated only gets
--    the privileges listed below, each narrowed by a policy (deny-by-default).
--  * Helpers are SECURITY INVOKER. The only SECURITY DEFINER function is the pipeline-event
--    trigger, which must append to a table no client may write (justified below).
--  * Money (subscriptions, billing, placements, warranties, outcomes, offers) is server-only.
begin;

-- Preflight: refuse to run against a database without the validated workspace baseline.
do $$
begin
  if to_regclass('public.organizations') is null
     or to_regclass('public.organization_memberships') is null
     or to_regclass('public.profiles') is null
     or to_regprocedure('auth.uid()') is null then
    raise exception 'TALENT_PREFLIGHT: workspace baseline (organizations, organization_memberships, profiles, auth.uid) missing';
  end if;
  if to_regclass('public.talent_vacancies') is not null then
    raise exception 'TALENT_PREFLIGHT: talent schema already present';
  end if;
end $$;

create schema if not exists talent_private;
revoke all on schema talent_private from public, anon;
grant usage on schema talent_private to authenticated, service_role;

-- ---------------------------------------------------------------- roles & flags
create table talent_private.member_roles (
  organization_id uuid not null,
  user_id uuid not null,
  role text not null check (role in ('owner','recruiter','hiring_manager')),
  active boolean not null default true,
  granted_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id),
  foreign key (organization_id, user_id)
    references public.organization_memberships(organization_id, user_id) on delete cascade
);

create table public.talent_feature_flags (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  flag text not null check (flag ~ '^talent\.[a-z0-9_.]{2,60}$'),
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (organization_id, flag)
);

-- Invoker helpers: they read only the caller's own member_roles row (policy below),
-- so they cannot be used to enumerate other users or tenants.
create function talent_private.role_in(p_org uuid)
returns text language sql stable security invoker set search_path = '' as $$
  select r.role from talent_private.member_roles r
  join public.profiles p on p.id = r.user_id and p.status = 'active'
  where r.organization_id = p_org and r.user_id = (select auth.uid()) and r.active
$$;

create function talent_private.has_role(p_org uuid, p_roles text[])
returns boolean language sql stable security invoker set search_path = '' as $$
  select coalesce(talent_private.role_in(p_org) = any(p_roles), false)
$$;

-- ---------------------------------------------------------------- core entities
create table public.talent_clients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(name) between 2 and 160),
  status text not null default 'active' check (status in ('active','paused','archived')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, name)
);

create table public.talent_vacancies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  client_id uuid not null,
  title text not null check (length(title) between 2 and 160),
  status text not null default 'draft' check (status in ('draft','open','on_hold','filled','cancelled')),
  openings integer not null default 1 check (openings between 1 and 500),
  salary_min_cents bigint check (salary_min_cents >= 0),
  salary_max_cents bigint check (salary_max_cents >= 0),
  currency text not null default 'MXN' check (currency ~ '^[A-Z]{3}$'),
  version integer not null default 1,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, client_id) references public.talent_clients(organization_id, id),
  check (salary_max_cents is null or salary_min_cents is null or salary_max_cents >= salary_min_cents)
);
create index talent_vacancies_org_status_idx on public.talent_vacancies(organization_id, status);
create index talent_vacancies_client_idx on public.talent_vacancies(organization_id, client_id);

create table public.talent_vacancy_members (
  organization_id uuid not null,
  vacancy_id uuid not null,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (organization_id, vacancy_id, user_id),
  foreign key (organization_id, vacancy_id) references public.talent_vacancies(organization_id, id) on delete cascade,
  foreign key (organization_id, user_id) references talent_private.member_roles(organization_id, user_id) on delete cascade
);
create index talent_vacancy_members_user_idx on public.talent_vacancy_members(user_id, organization_id);

create function talent_private.can_view_vacancy(p_org uuid, p_vacancy uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select talent_private.has_role(p_org, array['owner','recruiter'])
    or (talent_private.has_role(p_org, array['hiring_manager']) and exists (
      select 1 from public.talent_vacancy_members m
      where m.organization_id = p_org and m.vacancy_id = p_vacancy and m.user_id = (select auth.uid())))
$$;

create table public.talent_candidates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null check (length(full_name) between 1 and 160),
  email text not null check (email = lower(email) and length(email) between 3 and 254),
  phone text check (length(phone) <= 40),
  source text not null default 'manual' check (source in ('manual','referral','job_board','career_site','import')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, email)
);

-- Candidate <-> auth user link. Private, written only by the server after a verified-email
-- claim (never from user_metadata). Kept outside talent_candidates so candidate checks do not
-- recurse through the candidates/applications policies.
create table talent_private.candidate_links (
  organization_id uuid not null,
  candidate_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  linked_at timestamptz not null default now(),
  primary key (organization_id, candidate_id),
  foreign key (organization_id, candidate_id) references public.talent_candidates(organization_id, id) on delete cascade
);
create index talent_candidate_links_user_idx on talent_private.candidate_links(user_id);

create function talent_private.is_candidate(p_org uuid, p_candidate uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from talent_private.candidate_links l
    where l.organization_id = p_org and l.candidate_id = p_candidate and l.user_id = (select auth.uid()))
$$;

create table public.talent_consents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  candidate_id uuid not null,
  purpose text not null check (purpose in ('processing','sharing_with_client','talent_pool','assessments','marketing')),
  granted boolean not null,
  policy_version text not null check (length(policy_version) between 1 and 40),
  recorded_by uuid references auth.users(id),
  recorded_at timestamptz not null default now(),
  foreign key (organization_id, candidate_id) references public.talent_candidates(organization_id, id) on delete cascade
);
-- Append-only ledger; the latest row per purpose wins (talent_consent_state view).
create index talent_consents_latest_idx on public.talent_consents(organization_id, candidate_id, purpose, recorded_at desc);

create view public.talent_consent_state with (security_invoker = true) as
  select distinct on (organization_id, candidate_id, purpose)
    organization_id, candidate_id, purpose, granted, policy_version, recorded_at
  from public.talent_consents
  order by organization_id, candidate_id, purpose, recorded_at desc, id desc;

create table public.talent_applications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  vacancy_id uuid not null,
  candidate_id uuid not null,
  stage text not null default 'sourced' check (stage in
    ('sourced','screening','interview','assessment','shortlisted','offer','hired','rejected','withdrawn')),
  version integer not null default 1,
  last_request_id uuid,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, vacancy_id) references public.talent_vacancies(organization_id, id),
  foreign key (organization_id, candidate_id) references public.talent_candidates(organization_id, id)
);
-- Race guard: one live application per candidate and vacancy.
create unique index talent_applications_one_active_idx on public.talent_applications(vacancy_id, candidate_id)
  where stage not in ('rejected','withdrawn');
create index talent_applications_vacancy_stage_idx on public.talent_applications(organization_id, vacancy_id, stage);
create index talent_applications_candidate_idx on public.talent_applications(organization_id, candidate_id);

create table public.talent_pipeline_events (
  id bigint generated always as identity primary key,
  organization_id uuid not null,
  application_id uuid not null,
  from_stage text,
  to_stage text not null,
  version integer not null,
  actor_id uuid,
  request_id uuid,
  occurred_at timestamptz not null default now(),
  foreign key (organization_id, application_id) references public.talent_applications(organization_id, id) on delete cascade,
  unique (application_id, version)
);
create index talent_pipeline_events_app_idx on public.talent_pipeline_events(organization_id, application_id, occurred_at);

create table public.talent_interviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  application_id uuid not null,
  interviewer_id uuid references auth.users(id),
  kind text not null check (kind in ('screening','technical','cultural','client','final')),
  scheduled_at timestamptz not null,
  duration_minutes integer not null default 45 check (duration_minutes between 10 and 480),
  status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled','no_show')),
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, application_id) references public.talent_applications(organization_id, id) on delete cascade
);
create index talent_interviews_app_idx on public.talent_interviews(organization_id, application_id, scheduled_at);

create table public.talent_assessments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  application_id uuid not null,
  interview_id uuid,
  author_id uuid not null references auth.users(id),
  competency text not null check (length(competency) between 1 and 80),
  score integer check (score between 0 and 100),
  recommendation text check (recommendation in ('strong_yes','yes','no','strong_no')),
  notes text check (length(notes) <= 8000),
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, application_id) references public.talent_applications(organization_id, id) on delete cascade,
  foreign key (organization_id, interview_id) references public.talent_interviews(organization_id, id) on delete set null (interview_id)
);
create index talent_assessments_app_idx on public.talent_assessments(organization_id, application_id);

create table public.talent_evidence (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  application_id uuid not null,
  assessment_id uuid,
  kind text not null check (kind in ('cv','portfolio','work_sample','reference','certificate','note')),
  storage_path text check (storage_path is null or storage_path ~ '^talent/[0-9a-f-]{36}/'),
  -- Candidate-visible evidence is what the candidate submitted; internal notes stay internal.
  candidate_visible boolean not null default false,
  submitted_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (organization_id, application_id) references public.talent_applications(organization_id, id) on delete cascade,
  foreign key (organization_id, assessment_id) references public.talent_assessments(organization_id, id) on delete set null (assessment_id),
  check (storage_path is null or split_part(storage_path, '/', 2) = organization_id::text)
);
create index talent_evidence_app_idx on public.talent_evidence(organization_id, application_id);

create table public.talent_shortlists (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  vacancy_id uuid not null,
  status text not null default 'draft' check (status in ('draft','sent','reviewed','closed')),
  sent_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, vacancy_id) references public.talent_vacancies(organization_id, id) on delete cascade
);
create table public.talent_shortlist_items (
  organization_id uuid not null,
  shortlist_id uuid not null,
  application_id uuid not null,
  position integer not null check (position between 1 and 100),
  client_feedback text check (client_feedback in ('advance','hold','decline')),
  primary key (shortlist_id, application_id),
  unique (shortlist_id, position),
  foreign key (organization_id, shortlist_id) references public.talent_shortlists(organization_id, id) on delete cascade,
  foreign key (organization_id, application_id) references public.talent_applications(organization_id, id) on delete cascade
);

create table public.talent_offers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  application_id uuid not null,
  status text not null default 'draft' check (status in ('draft','sent','accepted','declined','expired','withdrawn')),
  salary_cents bigint not null check (salary_cents >= 0),
  currency text not null default 'MXN' check (currency ~ '^[A-Z]{3}$'),
  start_date date,
  expires_at timestamptz,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, application_id) references public.talent_applications(organization_id, id)
);
-- Race guard: at most one accepted offer per application.
create unique index talent_offers_one_accepted_idx on public.talent_offers(application_id) where status = 'accepted';
create index talent_offers_app_idx on public.talent_offers(organization_id, application_id);

create table public.talent_placements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  application_id uuid not null,
  offer_id uuid not null,
  start_date date not null,
  fee_cents bigint not null check (fee_cents >= 0),
  currency text not null default 'MXN' check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'active' check (status in ('active','replaced','refunded','closed')),
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (application_id),
  foreign key (organization_id, application_id) references public.talent_applications(organization_id, id),
  foreign key (organization_id, offer_id) references public.talent_offers(organization_id, id)
);

create table public.talent_warranties (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  placement_id uuid not null,
  ends_on date not null,
  status text not null default 'active' check (status in ('active','claimed','fulfilled','expired','void')),
  claimed_at timestamptz,
  claim_reason text check (length(claim_reason) <= 2000),
  unique (placement_id),
  foreign key (organization_id, placement_id) references public.talent_placements(organization_id, id) on delete cascade
);

create table public.talent_outcomes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  placement_id uuid not null,
  checkpoint text not null check (checkpoint in ('day_30','day_60','day_90','day_180','day_365')),
  retained boolean not null,
  performance_rating integer check (performance_rating between 1 and 5),
  recorded_at timestamptz not null default now(),
  unique (placement_id, checkpoint),
  foreign key (organization_id, placement_id) references public.talent_placements(organization_id, id) on delete cascade
);

create table public.talent_subscriptions (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  plan text not null check (plan in ('starter','growth','agency','enterprise')),
  status text not null check (status in ('trialing','active','past_due','canceled','paused')),
  provider_customer_id text,
  provider_subscription_id text unique,
  current_period_end timestamptz,
  last_provider_event_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.talent_billing_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('subscription_invoice','placement_fee','warranty_credit','refund','adjustment')),
  amount_cents bigint not null,
  currency text not null default 'MXN' check (currency ~ '^[A-Z]{3}$'),
  placement_id uuid,
  provider_event_id text unique,   -- idempotency for webhooks / retries
  occurred_at timestamptz not null default now(),
  foreign key (organization_id, placement_id) references public.talent_placements(organization_id, id)
);
create index talent_billing_events_org_idx on public.talent_billing_events(organization_id, occurred_at);

-- ---------------------------------------------------------------- pipeline integrity
create function talent_private.stage_transition_allowed(p_from text, p_to text)
returns boolean language sql immutable set search_path = '' as $$
  select case
    when p_from = p_to then false
    when p_from in ('hired','rejected','withdrawn') then false
    when p_to in ('rejected','withdrawn') then true
    else (p_from, p_to) in (
      ('sourced','screening'),('screening','interview'),('screening','assessment'),
      ('interview','assessment'),('interview','shortlisted'),('assessment','interview'),
      ('assessment','shortlisted'),('shortlisted','interview'),('shortlisted','offer'),
      ('offer','hired'),('offer','shortlisted'))
  end
$$;

create function talent_private.guard_application()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
    if new.stage <> 'sourced' then raise exception 'TALENT_INVALID_INITIAL_STAGE'; end if;
    return new;
  end if;
  if new.organization_id <> old.organization_id or new.vacancy_id <> old.vacancy_id
     or new.candidate_id <> old.candidate_id or new.created_by is distinct from old.created_by then
    raise exception 'TALENT_IMMUTABLE_OWNERSHIP';
  end if;
  if new.stage is distinct from old.stage then
    if not talent_private.stage_transition_allowed(old.stage, new.stage) then
      raise exception 'TALENT_INVALID_TRANSITION %->%', old.stage, new.stage;
    end if;
    if new.stage = 'hired' and not exists (select 1 from public.talent_offers o
        where o.application_id = new.id and o.status = 'accepted') then
      raise exception 'TALENT_HIRE_REQUIRES_ACCEPTED_OFFER';
    end if;
  end if;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end $$;
create trigger talent_applications_guard before insert or update on public.talent_applications
  for each row execute function talent_private.guard_application();

-- SECURITY DEFINER justification: the audit trail must be written on every stage change,
-- but clients must never insert/forge pipeline events. The function is a trigger (cannot be
-- invoked directly), has a pinned empty search_path and only inserts NEW-derived values.
create function talent_private.log_pipeline_event()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    insert into public.talent_pipeline_events(organization_id, application_id, from_stage, to_stage, version, actor_id, request_id)
    values (new.organization_id, new.id, case when tg_op = 'UPDATE' then old.stage end, new.stage,
            new.version, (select auth.uid()), new.last_request_id);
  end if;
  return null;
end $$;
revoke all on function talent_private.log_pipeline_event() from public, anon, authenticated;
create trigger talent_applications_log after insert or update on public.talent_applications
  for each row execute function talent_private.log_pipeline_event();

-- Ownership guard for generic org-scoped rows: tenant and parent ids are immutable.
create function talent_private.freeze_tenant()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.organization_id <> old.organization_id then raise exception 'TALENT_IMMUTABLE_OWNERSHIP'; end if;
  return new;
end $$;
create function talent_private.freeze_candidate_identity()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.organization_id <> old.organization_id then raise exception 'TALENT_IMMUTABLE_OWNERSHIP'; end if;
  new.updated_at := now();
  return new;
end $$;

-- Ownership sync: a deactivated or removed workspace membership loses its talent role.
-- Memberships are written only by the server, so this invoker trigger runs as service_role.
create function talent_private.sync_membership_role()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if not new.active then
    update talent_private.member_roles set active = false
      where organization_id = new.organization_id and user_id = new.user_id and active;
  end if;
  return null;
end $$;
create trigger talent_membership_sync after update of active on public.organization_memberships
  for each row when (old.active and not new.active) execute function talent_private.sync_membership_role();
create trigger talent_candidates_freeze before update on public.talent_candidates
  for each row execute function talent_private.freeze_candidate_identity();
create trigger talent_clients_freeze before update on public.talent_clients
  for each row execute function talent_private.freeze_tenant();
create function talent_private.guard_vacancy()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.organization_id <> old.organization_id then raise exception 'TALENT_IMMUTABLE_OWNERSHIP'; end if;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end $$;
create trigger talent_vacancies_guard before update on public.talent_vacancies
  for each row execute function talent_private.guard_vacancy();

-- Optimistic-concurrency + idempotent stage move (invoker: RLS still applies).
create function public.talent_move_application_v1(p_application uuid, p_expected_version integer, p_to_stage text, p_request_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare r public.talent_applications;
begin
  if p_expected_version is null or p_expected_version < 1 or p_request_id is null then
    raise exception 'TALENT_INVALID_INPUT';
  end if;
  select * into r from public.talent_applications where id = p_application for update;
  if not found then raise exception 'TALENT_NOT_FOUND'; end if;
  if r.last_request_id = p_request_id then
    if r.stage <> p_to_stage then raise exception 'TALENT_IDEMPOTENCY_CONFLICT'; end if;
    return jsonb_build_object('id', r.id, 'stage', r.stage, 'version', r.version, 'replay', true);
  end if;
  if r.version <> p_expected_version then raise exception 'TALENT_VERSION_CONFLICT'; end if;
  update public.talent_applications set stage = p_to_stage, last_request_id = p_request_id
    where id = p_application returning * into r;
  if not found then raise exception 'TALENT_FORBIDDEN'; end if;
  return jsonb_build_object('id', r.id, 'stage', r.stage, 'version', r.version, 'replay', false);
end $$;

-- ---------------------------------------------------------------- RLS
alter table talent_private.member_roles enable row level security;
alter table talent_private.candidate_links enable row level security;
alter table public.talent_feature_flags enable row level security;
alter table public.talent_clients enable row level security;
alter table public.talent_vacancies enable row level security;
alter table public.talent_vacancy_members enable row level security;
alter table public.talent_candidates enable row level security;
alter table public.talent_consents enable row level security;
alter table public.talent_applications enable row level security;
alter table public.talent_pipeline_events enable row level security;
alter table public.talent_interviews enable row level security;
alter table public.talent_assessments enable row level security;
alter table public.talent_evidence enable row level security;
alter table public.talent_shortlists enable row level security;
alter table public.talent_shortlist_items enable row level security;
alter table public.talent_offers enable row level security;
alter table public.talent_placements enable row level security;
alter table public.talent_warranties enable row level security;
alter table public.talent_outcomes enable row level security;
alter table public.talent_subscriptions enable row level security;
alter table public.talent_billing_events enable row level security;

revoke all on all tables in schema talent_private from public, anon, authenticated;
revoke all on public.talent_feature_flags, public.talent_clients, public.talent_vacancies, public.talent_vacancy_members,
  public.talent_candidates, public.talent_consents, public.talent_consent_state, public.talent_applications,
  public.talent_pipeline_events, public.talent_interviews, public.talent_assessments, public.talent_evidence,
  public.talent_shortlists, public.talent_shortlist_items, public.talent_offers, public.talent_placements,
  public.talent_warranties, public.talent_outcomes, public.talent_subscriptions, public.talent_billing_events
  from public, anon, authenticated;
revoke all on all functions in schema talent_private from public, anon;
revoke all on function public.talent_move_application_v1(uuid, integer, text, uuid) from public, anon;

grant select on talent_private.member_roles, talent_private.candidate_links to authenticated;
grant execute on function talent_private.role_in(uuid), talent_private.has_role(uuid, text[]),
  talent_private.can_view_vacancy(uuid, uuid), talent_private.is_candidate(uuid, uuid),
  talent_private.stage_transition_allowed(text, text), talent_private.guard_application(),
  talent_private.freeze_tenant(), talent_private.freeze_candidate_identity(), talent_private.guard_vacancy()
  to authenticated, service_role;
grant execute on function talent_private.sync_membership_role() to service_role;
grant execute on function public.talent_move_application_v1(uuid, integer, text, uuid) to authenticated, service_role;

grant select on public.talent_feature_flags, public.talent_clients, public.talent_vacancies, public.talent_vacancy_members,
  public.talent_candidates, public.talent_consents, public.talent_consent_state, public.talent_applications,
  public.talent_pipeline_events, public.talent_interviews, public.talent_assessments, public.talent_evidence,
  public.talent_shortlists, public.talent_shortlist_items, public.talent_offers, public.talent_placements,
  public.talent_warranties, public.talent_outcomes, public.talent_subscriptions, public.talent_billing_events
  to authenticated;
grant insert, update on public.talent_clients, public.talent_vacancies, public.talent_candidates,
  public.talent_interviews, public.talent_shortlists, public.talent_shortlist_items to authenticated;
grant insert (organization_id, vacancy_id, candidate_id, created_by) on public.talent_applications to authenticated;
grant update (stage, last_request_id) on public.talent_applications to authenticated;
grant insert on public.talent_assessments, public.talent_evidence, public.talent_consents to authenticated;
grant insert, delete on public.talent_vacancy_members to authenticated;
grant all on all tables in schema talent_private to service_role;
grant all on public.talent_feature_flags, public.talent_clients, public.talent_vacancies, public.talent_vacancy_members,
  public.talent_candidates, public.talent_consents, public.talent_applications, public.talent_pipeline_events,
  public.talent_interviews, public.talent_assessments, public.talent_evidence, public.talent_shortlists,
  public.talent_shortlist_items, public.talent_offers, public.talent_placements, public.talent_warranties,
  public.talent_outcomes, public.talent_subscriptions, public.talent_billing_events to service_role;
grant select on public.talent_consent_state to service_role;

create policy own_role on talent_private.member_roles for select to authenticated
  using (user_id = (select auth.uid()));
create policy own_candidate_link on talent_private.candidate_links for select to authenticated
  using (user_id = (select auth.uid()));

create policy flags_read on public.talent_feature_flags for select to authenticated
  using (talent_private.role_in(organization_id) is not null);

-- Clients: staff read; owner/recruiter write.
create policy clients_read on public.talent_clients for select to authenticated
  using (talent_private.role_in(organization_id) is not null);
create policy clients_insert on public.talent_clients for insert to authenticated
  with check (talent_private.has_role(organization_id, array['owner','recruiter']) and created_by = (select auth.uid()));
create policy clients_update on public.talent_clients for update to authenticated
  using (talent_private.has_role(organization_id, array['owner','recruiter']))
  with check (talent_private.has_role(organization_id, array['owner','recruiter']));

-- Vacancies: owner/recruiter all; hiring_manager only assigned.
create policy vacancies_read on public.talent_vacancies for select to authenticated
  using (talent_private.can_view_vacancy(organization_id, id));
create policy vacancies_insert on public.talent_vacancies for insert to authenticated
  with check (talent_private.has_role(organization_id, array['owner','recruiter']) and created_by = (select auth.uid()));
create policy vacancies_update on public.talent_vacancies for update to authenticated
  using (talent_private.has_role(organization_id, array['owner','recruiter']))
  with check (talent_private.has_role(organization_id, array['owner','recruiter']));

create policy vacancy_members_read on public.talent_vacancy_members for select to authenticated
  using (talent_private.has_role(organization_id, array['owner','recruiter']) or user_id = (select auth.uid()));
create policy vacancy_members_insert on public.talent_vacancy_members for insert to authenticated
  with check (talent_private.has_role(organization_id, array['owner','recruiter']));
create policy vacancy_members_delete on public.talent_vacancy_members for delete to authenticated
  using (talent_private.has_role(organization_id, array['owner','recruiter']));

-- Candidates: owner/recruiter; HM only for candidates applied to an assigned vacancy; candidate own row.
create policy candidates_read on public.talent_candidates for select to authenticated using (
  talent_private.has_role(organization_id, array['owner','recruiter'])
  or talent_private.is_candidate(organization_id, id)
  or exists (select 1 from public.talent_applications a
     where a.organization_id = talent_candidates.organization_id and a.candidate_id = talent_candidates.id
       and talent_private.can_view_vacancy(a.organization_id, a.vacancy_id)));
create policy candidates_insert on public.talent_candidates for insert to authenticated
  with check (talent_private.has_role(organization_id, array['owner','recruiter']) and created_by = (select auth.uid()));
create policy candidates_update on public.talent_candidates for update to authenticated
  using (talent_private.has_role(organization_id, array['owner','recruiter']))
  with check (talent_private.has_role(organization_id, array['owner','recruiter']));

-- Consent: append-only ledger. Candidate records own decisions; recruiter records on behalf.
create policy consents_read on public.talent_consents for select to authenticated using (
  talent_private.has_role(organization_id, array['owner','recruiter'])
  or talent_private.is_candidate(organization_id, candidate_id));
create policy consents_insert on public.talent_consents for insert to authenticated with check (
  recorded_by = (select auth.uid()) and (
    talent_private.is_candidate(organization_id, candidate_id)
    or talent_private.has_role(organization_id, array['owner','recruiter'])));

-- Applications.
create policy applications_read on public.talent_applications for select to authenticated using (
  talent_private.can_view_vacancy(organization_id, vacancy_id)
  or talent_private.is_candidate(organization_id, candidate_id));
create policy applications_insert on public.talent_applications for insert to authenticated with check (
  talent_private.has_role(organization_id, array['owner','recruiter']) and created_by = (select auth.uid()));
create policy applications_update on public.talent_applications for update to authenticated
  using (talent_private.has_role(organization_id, array['owner','recruiter']))
  with check (talent_private.has_role(organization_id, array['owner','recruiter']));

create policy pipeline_read on public.talent_pipeline_events for select to authenticated using (
  exists (select 1 from public.talent_applications a where a.organization_id = talent_pipeline_events.organization_id
    and a.id = talent_pipeline_events.application_id and talent_private.can_view_vacancy(a.organization_id, a.vacancy_id)));

-- Interviews: staff with vacancy access; candidate sees own schedule.
create policy interviews_read on public.talent_interviews for select to authenticated using (
  exists (select 1 from public.talent_applications a where a.organization_id = talent_interviews.organization_id
    and a.id = talent_interviews.application_id and (talent_private.can_view_vacancy(a.organization_id, a.vacancy_id)
      or talent_private.is_candidate(a.organization_id, a.candidate_id))));
create policy interviews_insert on public.talent_interviews for insert to authenticated
  with check (talent_private.has_role(organization_id, array['owner','recruiter']));
create policy interviews_update on public.talent_interviews for update to authenticated
  using (talent_private.has_role(organization_id, array['owner','recruiter']))
  with check (talent_private.has_role(organization_id, array['owner','recruiter']));

-- Assessments: internal only (never candidate). HM may author on assigned vacancies.
create policy assessments_read on public.talent_assessments for select to authenticated using (
  exists (select 1 from public.talent_applications a where a.organization_id = talent_assessments.organization_id
    and a.id = talent_assessments.application_id and talent_private.can_view_vacancy(a.organization_id, a.vacancy_id)));
create policy assessments_insert on public.talent_assessments for insert to authenticated with check (
  author_id = (select auth.uid()) and exists (select 1 from public.talent_applications a
    where a.organization_id = talent_assessments.organization_id and a.id = talent_assessments.application_id
      and talent_private.can_view_vacancy(a.organization_id, a.vacancy_id)));

create policy evidence_read on public.talent_evidence for select to authenticated using (
  exists (select 1 from public.talent_applications a where a.organization_id = talent_evidence.organization_id
    and a.id = talent_evidence.application_id and (talent_private.can_view_vacancy(a.organization_id, a.vacancy_id)
      or (talent_evidence.candidate_visible and talent_private.is_candidate(a.organization_id, a.candidate_id)))));
create policy evidence_insert on public.talent_evidence for insert to authenticated with check (
  submitted_by = (select auth.uid()) and exists (select 1 from public.talent_applications a
    where a.organization_id = talent_evidence.organization_id and a.id = talent_evidence.application_id
      and (talent_private.can_view_vacancy(a.organization_id, a.vacancy_id)
        or (talent_evidence.candidate_visible and talent_private.is_candidate(a.organization_id, a.candidate_id)))));

create policy shortlists_read on public.talent_shortlists for select to authenticated
  using (talent_private.can_view_vacancy(organization_id, vacancy_id));
create policy shortlists_insert on public.talent_shortlists for insert to authenticated
  with check (talent_private.has_role(organization_id, array['owner','recruiter']));
create policy shortlists_update on public.talent_shortlists for update to authenticated
  using (talent_private.has_role(organization_id, array['owner','recruiter']))
  with check (talent_private.has_role(organization_id, array['owner','recruiter']));
create policy shortlist_items_read on public.talent_shortlist_items for select to authenticated using (
  exists (select 1 from public.talent_shortlists s where s.organization_id = talent_shortlist_items.organization_id
    and s.id = talent_shortlist_items.shortlist_id and talent_private.can_view_vacancy(s.organization_id, s.vacancy_id)));
create policy shortlist_items_insert on public.talent_shortlist_items for insert to authenticated
  with check (talent_private.has_role(organization_id, array['owner','recruiter']));
-- HM records client_feedback via server action; direct update limited to owner/recruiter.
create policy shortlist_items_update on public.talent_shortlist_items for update to authenticated
  using (talent_private.has_role(organization_id, array['owner','recruiter']))
  with check (talent_private.has_role(organization_id, array['owner','recruiter']));

-- Offers: staff with vacancy access read; candidate reads own sent/answered offers. Writes server-only.
create policy offers_read on public.talent_offers for select to authenticated using (
  exists (select 1 from public.talent_applications a where a.organization_id = talent_offers.organization_id
    and a.id = talent_offers.application_id and (talent_private.can_view_vacancy(a.organization_id, a.vacancy_id)
      or (talent_offers.status <> 'draft' and talent_private.is_candidate(a.organization_id, a.candidate_id)))));

-- Commercial data: owner (and recruiter for operational placement data). Writes server-only.
create policy placements_read on public.talent_placements for select to authenticated
  using (talent_private.has_role(organization_id, array['owner','recruiter']));
create policy warranties_read on public.talent_warranties for select to authenticated
  using (talent_private.has_role(organization_id, array['owner','recruiter']));
create policy outcomes_read on public.talent_outcomes for select to authenticated
  using (talent_private.has_role(organization_id, array['owner','recruiter']));
create policy subscriptions_read on public.talent_subscriptions for select to authenticated
  using (talent_private.has_role(organization_id, array['owner']));
create policy billing_read on public.talent_billing_events for select to authenticated
  using (talent_private.has_role(organization_id, array['owner']));

commit;
