-- Garciloga Office Division — base schema.
-- DRAFT — NOT APPLIED. Kept outside supabase/migrations on purpose so no deploy flow can run it by accident.
-- Scope: WHERE this is applied (garciloga-qa, a Supabase branch, or production with backup and rollback plan) is a tier-3
-- decision that belongs to the owner alone; nothing here applies itself and no agent may apply it.
-- Owner delegation (decision of 2026-10-27): Michael may sign, authorize release and release at any tier, but only through a
-- signed, expiring, revocable row in office_delegations, and never over QA, over the office's own controls, or over his own work.
-- Rules encoded here: agents never write task state directly; approval and release are separate owner events;
-- nobody reviews their own work; the audit log is append-only; no function depends on a shared admin key.
-- Identity: the owner is a row in office_owners; each agent signs in as its own auth user whose server-set
-- app_metadata carries office_agent_id (not user-editable). Agents get no shared or elevated credential.
-- The 'system' role exists in office_transitions for parity with lib/office-agents.mjs but office_role_ok() returns
-- false for it: tier-1 auto-advance would need its own reviewed migration, signed by the owner.

create table if not exists public.office_owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.office_agents (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{1,31}$'),
  display_name text not null,
  title text not null,
  tier text not null check (tier in ('core','bench')),
  active boolean not null default false,
  permissions text[] not null default '{}',
  reviewers text[] not null default '{}',
  model_tier text not null default 'strong' check (model_tier in ('light','strong')),
  instructions_version integer not null default 1 check (instructions_version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint office_agents_no_self_review check (not (id = any(reviewers))),
  constraint office_agents_no_forbidden_permissions check (not (permissions && array[
    'merge:main','deploy:production','write:production_data','migrate:production','stripe:live',
    'charge:activate','publish:social','send:bulk','send:external','spend','delete:customer_data',
    'change:permissions','change:approval_controls'
  ]::text[]))
);

create table if not exists public.office_tasks (
  id uuid primary key default gen_random_uuid(),
  dedupe_key text not null unique,
  title text not null check (char_length(title) between 3 and 200),
  kind text not null check (kind in ('code','marketing','finance','operations')),
  state text not null default 'BACKLOG'
    check (state in ('BACKLOG','ASSIGNED','IN_PROGRESS','REVIEW','QA','WAITING_APPROVAL','APPROVED','READY_FOR_RELEASE','RELEASED','BLOCKED','CHANGES_REQUESTED','REJECTED','CANCELLED')),
  previous_state text,
  author_id text references public.office_agents(id),
  assignee_id text references public.office_agents(id),
  risk_tier smallint not null default 2 check (risk_tier between 1 and 3),
  priority smallint not null default 3 check (priority between 1 and 5),
  branch text,
  commit_sha text check (commit_sha is null or commit_sha ~ '^[0-9a-f]{40}$'),
  pr_url text,
  evidence jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object'),
  qa_result text check (qa_result in ('PASS','FAIL','BLOCKED')),
  approval_event_id bigint,
  release_authorization_event_id bigint,
  due_at timestamptz,
  state_since timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists office_tasks_state_idx on public.office_tasks(state, state_since);
create index if not exists office_tasks_assignee_idx on public.office_tasks(assignee_id, state);

create table if not exists public.office_task_events (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.office_tasks(id) on delete restrict,
  actor_id text not null,
  actor_kind text not null check (actor_kind in ('agent','owner','system')),
  action text not null,
  from_state text,
  to_state text,
  tool text,
  result text not null check (result in ('OK','DENIED','ERROR')),
  artifact text,
  commit_sha text check (commit_sha is null or commit_sha ~ '^[0-9a-f]{40}$'),
  approval_state text,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists office_task_events_task_idx on public.office_task_events(task_id, id);

alter table public.office_tasks
  add constraint office_tasks_approval_event_fk foreign key (approval_event_id) references public.office_task_events(id),
  add constraint office_tasks_release_event_fk foreign key (release_authorization_event_id) references public.office_task_events(id);

create table if not exists public.office_transitions (
  from_state text not null,
  to_state text not null,
  role text not null check (role in ('assignee','coordinator','reviewer','qa','owner','system','participant')),
  primary key (from_state, to_state, role)
);

-- The owner's signature, delegated. Only office_sign_delegation / office_revoke_delegation write here (owner only).
create table if not exists public.office_delegations (
  id bigint generated always as identity primary key,
  delegate_id text not null check (delegate_id = 'michael') references public.office_agents(id),
  max_tier smallint not null default 3 check (max_tier between 1 and 3),
  require_ci boolean not null default true,
  signed_by uuid not null references public.office_owners(user_id),
  signed_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  note text,
  constraint office_delegations_short_lived check (expires_at > signed_at and expires_at <= signed_at + interval '90 days')
);
create unique index if not exists office_delegations_one_active on public.office_delegations(delegate_id) where revoked_at is null;

create or replace function public.office_delegations_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if old.revoked_at is null and new.revoked_at is not null
       and (new.id, new.delegate_id, new.max_tier, new.require_ci, new.signed_by, new.signed_at, new.expires_at, new.note)
           is not distinct from (old.id, old.delegate_id, old.max_tier, old.require_ci, old.signed_by, old.signed_at, old.expires_at, old.note) then
      return new; -- the only allowed change: revoking
    end if;
    raise exception 'office_delegations are append-only; revoke instead of editing' using errcode = '42501';
  end if;
  raise exception 'office_delegations are append-only' using errcode = '42501';
end $$;
drop trigger if exists office_delegations_guard_trg on public.office_delegations;
create trigger office_delegations_guard_trg before update or delete on public.office_delegations
  for each row execute function public.office_delegations_guard();
drop trigger if exists office_delegations_truncate_trg on public.office_delegations;
create trigger office_delegations_truncate_trg before truncate on public.office_delegations
  for each statement execute function public.office_delegations_guard();

-- BEGIN GENERATED TRANSITIONS (mirrors TRANSITIONS in lib/office-agents.mjs; tests/office-agents.test.mjs fails on drift)
insert into public.office_transitions (from_state, to_state, role) values
  ('BACKLOG', 'ASSIGNED', 'coordinator'),
  ('BACKLOG', 'ASSIGNED', 'owner'),
  ('ASSIGNED', 'IN_PROGRESS', 'assignee'),
  ('IN_PROGRESS', 'REVIEW', 'assignee'),
  ('REVIEW', 'QA', 'reviewer'),
  ('REVIEW', 'CHANGES_REQUESTED', 'reviewer'),
  ('QA', 'WAITING_APPROVAL', 'qa'),
  ('QA', 'CHANGES_REQUESTED', 'qa'),
  ('WAITING_APPROVAL', 'APPROVED', 'owner'),
  ('WAITING_APPROVAL', 'APPROVED', 'system'),
  ('WAITING_APPROVAL', 'CHANGES_REQUESTED', 'owner'),
  ('WAITING_APPROVAL', 'REJECTED', 'owner'),
  ('APPROVED', 'READY_FOR_RELEASE', 'owner'),
  ('READY_FOR_RELEASE', 'RELEASED', 'owner'),
  ('CHANGES_REQUESTED', 'IN_PROGRESS', 'assignee'),
  ('BACKLOG', 'BLOCKED', 'participant'),
  ('BACKLOG', 'CANCELLED', 'owner'),
  ('ASSIGNED', 'BLOCKED', 'participant'),
  ('ASSIGNED', 'CANCELLED', 'owner'),
  ('IN_PROGRESS', 'BLOCKED', 'participant'),
  ('IN_PROGRESS', 'CANCELLED', 'owner'),
  ('REVIEW', 'BLOCKED', 'participant'),
  ('REVIEW', 'CANCELLED', 'owner'),
  ('QA', 'BLOCKED', 'participant'),
  ('QA', 'CANCELLED', 'owner'),
  ('WAITING_APPROVAL', 'BLOCKED', 'participant'),
  ('WAITING_APPROVAL', 'CANCELLED', 'owner'),
  ('APPROVED', 'BLOCKED', 'participant'),
  ('APPROVED', 'CANCELLED', 'owner'),
  ('READY_FOR_RELEASE', 'BLOCKED', 'participant'),
  ('READY_FOR_RELEASE', 'CANCELLED', 'owner'),
  ('BLOCKED', 'CANCELLED', 'owner'),
  ('CHANGES_REQUESTED', 'BLOCKED', 'participant'),
  ('CHANGES_REQUESTED', 'CANCELLED', 'owner'),
  ('BACKLOG', 'CANCELLED', 'coordinator'),
  ('ASSIGNED', 'CANCELLED', 'coordinator'),
  ('BLOCKED', 'BACKLOG', 'coordinator'),
  ('BLOCKED', 'BACKLOG', 'owner'),
  ('BLOCKED', 'ASSIGNED', 'coordinator'),
  ('BLOCKED', 'ASSIGNED', 'owner'),
  ('BLOCKED', 'IN_PROGRESS', 'coordinator'),
  ('BLOCKED', 'IN_PROGRESS', 'owner'),
  ('BLOCKED', 'REVIEW', 'coordinator'),
  ('BLOCKED', 'REVIEW', 'owner'),
  ('BLOCKED', 'QA', 'coordinator'),
  ('BLOCKED', 'QA', 'owner'),
  ('BLOCKED', 'WAITING_APPROVAL', 'coordinator'),
  ('BLOCKED', 'WAITING_APPROVAL', 'owner'),
  ('BLOCKED', 'APPROVED', 'coordinator'),
  ('BLOCKED', 'APPROVED', 'owner'),
  ('BLOCKED', 'READY_FOR_RELEASE', 'coordinator'),
  ('BLOCKED', 'READY_FOR_RELEASE', 'owner'),
  ('BLOCKED', 'CHANGES_REQUESTED', 'coordinator'),
  ('BLOCKED', 'CHANGES_REQUESTED', 'owner')
on conflict do nothing;
-- END GENERATED TRANSITIONS

-- BEGIN GENERATED AGENTS (mirrors ROSTER in lib/office-agents.mjs)
insert into public.office_agents (id, display_name, title, tier, active, model_tier, permissions, reviewers) values
  ('erin', 'Erin Hannon', 'Coordinación, Sala de espera y vigilancia', 'core', true, 'light', array['read:repo','read:ci','write:notion','write:waiting_room','assign:tasks','report:daily']::text[], array['dwight']::text[]),
  ('jim', 'Jim Halpert', 'Líder de ingeniería y frontend', 'core', true, 'strong', array['read:repo','read:ci','read:vercel_preview','write:branch','draft:pr','run:tests','review:deliverable','write:waiting_room']::text[], array['dwight']::text[]),
  ('oscar', 'Oscar Martinez', 'Backend, datos y Supabase', 'core', true, 'strong', array['read:repo','read:ci','read:supabase_qa','write:branch','draft:pr','draft:migration','run:tests','write:waiting_room']::text[], array['dwight']::text[]),
  ('dwight', 'Dwight Schrute', 'Jefe de QA y seguridad (con veto)', 'core', true, 'strong', array['read:repo','read:ci','read:supabase_qa','run:tests','review:deliverable','block:deliverable','write:waiting_room']::text[], array['jim']::text[]),
  ('darryl', 'Darryl Philbin', 'CI, builds y vistas previas', 'core', true, 'light', array['read:repo','read:ci','read:vercel_preview','write:branch','draft:pr','run:tests','write:waiting_room']::text[], array['dwight']::text[]),
  ('kelly', 'Kelly Kapoor', 'Marketing y contenido (solo borradores)', 'core', true, 'strong', array['read:repo','draft:content','write:notion','write:waiting_room']::text[], array['dwight']::text[]),
  ('michael', 'Michael Scott', 'Dirección de operaciones (triage y resumen)', 'bench', false, 'light', array['read:repo','write:notion','assign:tasks','report:daily','write:waiting_room']::text[], array['dwight']::text[]),
  ('gabe', 'Gabe Lewis', 'Integraciones', 'bench', false, 'strong', array['read:repo','write:branch','draft:pr','write:waiting_room']::text[], array['dwight']::text[]),
  ('stanley', 'Stanley Hudson', 'Regresiones', 'bench', false, 'strong', array['read:repo','read:ci','run:tests','review:deliverable','write:waiting_room']::text[], array['dwight']::text[]),
  ('kevin', 'Kevin Malone', 'Pruebas de experiencia de usuario', 'bench', false, 'light', array['read:repo','read:vercel_preview','run:tests','review:deliverable','write:waiting_room']::text[], array['dwight']::text[]),
  ('toby', 'Toby Flenderson', 'Cumplimiento y privacidad', 'bench', false, 'strong', array['read:repo','read:supabase_qa','review:deliverable','write:waiting_room']::text[], array['dwight']::text[]),
  ('creed', 'Creed Bratton', 'Casos extremos (solo sandbox, sin escritura)', 'bench', false, 'strong', array['read:repo','run:tests','write:waiting_room']::text[], array['dwight']::text[]),
  ('pam', 'Pam Beesly', 'UX/UI', 'bench', false, 'strong', array['read:repo','read:vercel_preview','write:branch','draft:pr','write:waiting_room']::text[], array['kevin']::text[]),
  ('ryan', 'Ryan Howard', 'Growth y analítica', 'bench', false, 'strong', array['read:repo','draft:content','write:notion','write:waiting_room']::text[], array['dwight']::text[]),
  ('andy', 'Andy Bernard', 'Desarrollo comercial', 'bench', false, 'light', array['read:repo','draft:content','write:notion','write:waiting_room']::text[], array['dwight']::text[]),
  ('angela', 'Angela Martin', 'Finanzas y control operativo (solo análisis)', 'bench', false, 'strong', array['read:repo','write:notion','write:waiting_room']::text[], array['toby']::text[]),
  ('phyllis', 'Phyllis Vance', 'Experiencia del cliente (solo borradores)', 'bench', false, 'light', array['read:repo','draft:content','write:notion','write:waiting_room']::text[], array['dwight']::text[])
on conflict (id) do nothing;
-- END GENERATED AGENTS

-- ───────── Append-only audit log ─────────
create or replace function public.office_task_events_immutable() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'office: the audit log is append-only' using errcode = '42501';
end $$;

drop trigger if exists office_task_events_immutable_row on public.office_task_events;
create trigger office_task_events_immutable_row before update or delete on public.office_task_events
  for each row execute function public.office_task_events_immutable();
drop trigger if exists office_task_events_immutable_truncate on public.office_task_events;
create trigger office_task_events_immutable_truncate before truncate on public.office_task_events
  for each statement execute function public.office_task_events_immutable();

-- State, QA and approval columns change only inside the office_* functions below.
create or replace function public.office_tasks_state_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.state is distinct from old.state
      or new.qa_result is distinct from old.qa_result
      or new.approval_event_id is distinct from old.approval_event_id
      or new.release_authorization_event_id is distinct from old.release_authorization_event_id)
     and coalesce(current_setting('office.via_function', true), '') <> '1' then
    raise exception 'office: state, QA and approval change only through office_* functions' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists office_tasks_state_guard_trg on public.office_tasks;
create trigger office_tasks_state_guard_trg before update on public.office_tasks
  for each row execute function public.office_tasks_state_guard();

-- ───────── Identity ─────────
create or replace function public.office_actor_kind() returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public.office_owners where user_id = auth.uid()) then 'owner'
    when exists (select 1 from public.office_agents where id = nullif(auth.jwt() -> 'app_metadata' ->> 'office_agent_id', '')) then 'agent'
    else null end
$$;

create or replace function public.office_actor_id() returns text
language sql stable security definer set search_path = public as $$
  select case public.office_actor_kind()
    when 'owner' then auth.uid()::text
    when 'agent' then auth.jwt() -> 'app_metadata' ->> 'office_agent_id'
    else null end
$$;

-- Same rules as holdsRole() in lib/office-agents.mjs.
create or replace function public.office_role_ok(p_role text, t public.office_tasks) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_kind text := public.office_actor_kind();
  v_id text := public.office_actor_id();
  v_author text := coalesce(t.author_id, t.assignee_id);
  v_perms text[];
  v_independent boolean := false;
begin
  if v_kind is null then return false; end if;
  if v_kind = 'agent' then
    select permissions into v_perms from public.office_agents where id = v_id;
    v_independent := v_perms is not null
      and v_id is distinct from v_author
      and 'review:deliverable' = any(v_perms)
      and exists (select 1 from public.office_agents a where a.id = v_author and v_id = any(a.reviewers));
  end if;
  return coalesce(case p_role
    when 'owner' then v_kind = 'owner'
    when 'system' then false
    when 'assignee' then v_kind = 'agent' and v_perms is not null and v_id = coalesce(t.assignee_id, t.author_id)
    when 'coordinator' then v_kind = 'agent' and v_perms is not null and 'assign:tasks' = any(v_perms)
    when 'reviewer' then v_independent
    when 'qa' then v_independent and 'block:deliverable' = any(v_perms)
    when 'participant' then
      public.office_role_ok('assignee', t) or public.office_role_ok('coordinator', t)
      or public.office_role_ok('qa', t) or public.office_role_ok('owner', t)
    else false end, false);
end $$;

-- ───────── Evidence and redaction ─────────
create or replace function public.office_evidence_ok(p_kind text, p_evidence jsonb, p_stage text) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  v_required text[];
  k text;
  v text;
begin
  v_required := case p_kind || ':' || p_stage
    when 'code:review' then array['branch','sha','description']
    when 'code:waiting' then array['branch','sha','description','tests','risks','review']
    when 'marketing:review' then array['channel','finalText']
    when 'marketing:waiting' then array['channel','audience','finalText','visual','suggestedDate','rationale']
    when 'finance:review' then array['document']
    when 'finance:waiting' then array['document','impact','risks','requestedChanges','evidence']
    when 'operations:review' then array['procedure']
    when 'operations:waiting' then array['procedure','dependencies','expectedResult','risks','responsible']
    else null end;
  if v_required is null or p_evidence is null or jsonb_typeof(p_evidence) <> 'object' then return false; end if;
  foreach k in array v_required loop
    v := nullif(btrim(coalesce(p_evidence ->> k, '')), '');
    if v is null or v in ('[]', '{}', 'null') then return false; end if;
  end loop;
  if p_kind = 'code' then
    if (p_evidence ->> 'sha') !~ '^[0-9a-f]{40}$' then return false; end if;
    if p_stage = 'waiting' and coalesce(p_evidence -> 'tests' ->> 'status', '') not in ('PASS','FAIL','BLOCKED') then return false; end if;
  end if;
  return true;
end $$;

create or replace function public.office_redact(p text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(p,
    '(gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})', '[REDACTED]', 'g'),
    '((sk|rk|pk)_(live|test)_[A-Za-z0-9]{10,}|sk-[A-Za-z0-9_-]{20,})', '[REDACTED]', 'g'),
    'eyJ[A-Za-z0-9_-]{10,}[.][A-Za-z0-9_-]{10,}[.][A-Za-z0-9_-]{10,}', '[REDACTED]', 'g'),
    'Bearer[[:space:]]+[A-Za-z0-9._~+/=-]{16,}', '[REDACTED]', 'gi'),
    '(password|passwd|secret|token|api[_-]?key)[[:space:]]*[=:][[:space:]]*[^[:space:]]+', '[REDACTED]', 'gi')
$$;

create or replace function public.office_log_event(
  p_task uuid, p_actor text, p_kind text, p_action text, p_from text, p_to text,
  p_result text, p_reason text, p_commit text default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  insert into public.office_task_events (task_id, actor_id, actor_kind, action, from_state, to_state, result, reason, commit_sha)
  values (p_task, p_actor, p_kind, p_action, p_from, p_to, p_result, public.office_redact(p_reason), p_commit)
  returning id into v_id;
  return v_id;
end $$;

-- ───────── Public functions (the only write path) ─────────
create or replace function public.office_create_task(
  p_dedupe_key text, p_title text, p_kind text, p_assignee text,
  p_risk_tier smallint default 2, p_priority smallint default 3, p_due timestamptz default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_kind text := public.office_actor_kind();
  v_actor text := public.office_actor_id();
  v_perms text[];
  v_id uuid;
begin
  if v_kind is null then raise exception 'office: no authenticated actor' using errcode = '42501'; end if;
  if v_kind = 'agent' then
    select permissions into v_perms from public.office_agents where id = v_actor;
    if not ('assign:tasks' = any(coalesce(v_perms, '{}'))) then
      raise exception 'office: only the coordinator or the owner create tasks' using errcode = '42501';
    end if;
  end if;
  insert into public.office_tasks (dedupe_key, title, kind, author_id, assignee_id, risk_tier, priority, due_at)
  values (p_dedupe_key, p_title, p_kind, p_assignee, p_assignee, p_risk_tier, p_priority, p_due)
  on conflict (dedupe_key) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.office_tasks where dedupe_key = p_dedupe_key; -- idempotent: same key, same task
  else
    perform public.office_log_event(v_id, v_actor, v_kind, 'CREATED', null, 'BACKLOG', 'OK', null);
  end if;
  return v_id;
end $$;

create or replace function public.office_attach_evidence(
  p_task_id uuid, p_evidence jsonb, p_branch text default null, p_commit_sha text default null, p_pr_url text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t public.office_tasks%rowtype;
  v_kind text := public.office_actor_kind();
  v_actor text := public.office_actor_id();
begin
  if v_kind is null then raise exception 'office: no authenticated actor' using errcode = '42501'; end if;
  select * into t from public.office_tasks where id = p_task_id for update;
  if not found then raise exception 'office: unknown task' using errcode = 'P0002'; end if;
  if not public.office_role_ok('assignee', t) or t.state not in ('IN_PROGRESS','CHANGES_REQUESTED') then
    perform public.office_log_event(t.id, v_actor, v_kind, 'ATTACH_EVIDENCE', t.state, t.state, 'DENIED', 'only the assignee, while the task is open');
    return jsonb_build_object('ok', false, 'code', 'NOT_AUTHORIZED');
  end if;
  if p_commit_sha is not null and p_commit_sha !~ '^[0-9a-f]{40}$' then
    return jsonb_build_object('ok', false, 'code', 'INVALID_SHA');
  end if;
  update public.office_tasks set
    evidence = evidence || (coalesce(p_evidence, '{}'::jsonb) - 'ci'), -- CI is recorded only by an independent agent (office_record_ci)
    branch = coalesce(p_branch, branch),
    commit_sha = coalesce(p_commit_sha, commit_sha),
    pr_url = coalesce(p_pr_url, pr_url),
    updated_at = now()
  where id = t.id;
  perform public.office_log_event(t.id, v_actor, v_kind, 'ATTACH_EVIDENCE', t.state, t.state, 'OK', null, p_commit_sha);
  return jsonb_build_object('ok', true);
end $$;

-- QA result is recorded only by an independent agent holding the veto permission.
create or replace function public.office_record_qa(p_task_id uuid, p_result text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t public.office_tasks%rowtype;
  v_kind text := public.office_actor_kind();
  v_actor text := public.office_actor_id();
begin
  if v_kind is null then raise exception 'office: no authenticated actor' using errcode = '42501'; end if;
  if p_result not in ('PASS','FAIL','BLOCKED') then raise exception 'office: invalid QA result' using errcode = '22023'; end if;
  select * into t from public.office_tasks where id = p_task_id for update;
  if not found then raise exception 'office: unknown task' using errcode = 'P0002'; end if;
  if t.state <> 'QA' or not public.office_role_ok('qa', t) then
    perform public.office_log_event(t.id, v_actor, v_kind, 'QA_RESULT', t.state, t.state, 'DENIED', 'QA result needs an independent reviewer with veto, on a task in QA');
    return jsonb_build_object('ok', false, 'code', 'NOT_AUTHORIZED');
  end if;
  perform set_config('office.via_function', '1', true);
  update public.office_tasks set qa_result = p_result, updated_at = now() where id = t.id;
  perform public.office_log_event(t.id, v_actor, v_kind, 'QA_RESULT', t.state, t.state, 'OK', p_result || coalesce(': ' || p_note, ''));
  return jsonb_build_object('ok', true, 'qa_result', p_result);
end $$;

-- CI is attested by an independent agent that can read CI, never by the author of the work.
create or replace function public.office_record_ci(p_task_id uuid, p_status text, p_run_url text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t public.office_tasks%rowtype;
  v_kind text := public.office_actor_kind();
  v_actor text := public.office_actor_id();
  v_perms text[];
begin
  if v_kind is null then raise exception 'office: no authenticated actor' using errcode = '42501'; end if;
  if p_status not in ('success','failure','pending') then raise exception 'office: invalid CI status' using errcode = '22023'; end if;
  select * into t from public.office_tasks where id = p_task_id for update;
  if not found then raise exception 'office: unknown task' using errcode = 'P0002'; end if;
  if v_kind = 'agent' then select permissions into v_perms from public.office_agents where id = v_actor; end if;
  if v_kind <> 'agent' or not ('read:ci' = any(coalesce(v_perms, '{}')))
     or v_actor is not distinct from coalesce(t.author_id, t.assignee_id) or v_actor is not distinct from t.assignee_id
     or t.commit_sha is null or t.state not in ('REVIEW','QA','WAITING_APPROVAL','APPROVED','READY_FOR_RELEASE') then
    perform public.office_log_event(t.id, v_actor, v_kind, 'CI_RECORD', t.state, t.state, 'DENIED', 'CI is recorded by an independent agent with read:ci, for a task with a commit under review');
    return jsonb_build_object('ok', false, 'code', 'NOT_AUTHORIZED');
  end if;
  update public.office_tasks set
    evidence = evidence || jsonb_build_object('ci', jsonb_build_object('status', p_status, 'sha', t.commit_sha, 'run_url', public.office_redact(p_run_url), 'by', v_actor, 'at', now())),
    updated_at = now()
  where id = t.id;
  perform public.office_log_event(t.id, v_actor, v_kind, 'CI_RECORD', t.state, t.state, 'OK', 'ci=' || p_status, t.commit_sha);
  return jsonb_build_object('ok', true);
end $$;

-- ───────── Owner delegation ─────────
create or replace function public.office_active_delegation(p_agent text) returns public.office_delegations
language sql stable security definer set search_path = public as $$
  select d.* from public.office_delegations d
  where d.delegate_id = p_agent and d.revoked_at is null and now() < d.expires_at
  order by d.id desc limit 1
$$;

-- Same gates as delegateGuard() in lib/office-agents.mjs. Returns 'CODE: message' when blocked, null when allowed.
create or replace function public.office_delegation_guard(t public.office_tasks, p_to text, p_actor text) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  d public.office_delegations := public.office_active_delegation(p_actor);
  v_files jsonb := t.evidence -> 'files';
  v_file text;
begin
  if d.id is null then return 'DELEGATION_INVALID: no active, owner-signed, unexpired delegation for this agent'; end if;
  if p_actor = coalesce(t.author_id, t.assignee_id) then return 'DELEGATE_SELF_APPROVAL: a delegate cannot sign its own work'; end if;
  if t.risk_tier > d.max_tier then return 'DELEGATE_TIER_EXCEEDED: tier ' || t.risk_tier || ' is above the delegated tier ' || d.max_tier; end if;
  if t.kind = 'code' then
    if v_files is null or jsonb_typeof(v_files) <> 'array' or jsonb_array_length(v_files) = 0 then
      return 'DELEGATE_FILES_REQUIRED: code evidence must list the changed files';
    end if;
    for v_file in select jsonb_array_elements_text(v_files) loop
      if v_file ~ '^(lib|tests|docs)/office' or v_file ~* '^supabase/.*office' or v_file ~ '^\.github/workflows/' then
        return 'DELEGATE_CONTROLS_OWNER_ONLY: changes to the office controls, its migrations or the CI workflows are signed by the owner only';
      end if;
    end loop;
  end if;
  if p_to in ('APPROVED','READY_FOR_RELEASE','RELEASED','AUTHORIZE') then
    if t.qa_result is distinct from 'PASS' then return 'DELEGATE_QA_NOT_PASS: a delegate cannot override QA; only the owner can'; end if;
    if t.kind = 'code' and d.require_ci
       and not coalesce(t.evidence -> 'ci' ->> 'status' = 'success' and t.evidence -> 'ci' ->> 'sha' = t.commit_sha, false) then
      return 'DELEGATE_CI_REQUIRED: no independent CI success recorded for this exact commit';
    end if;
  end if;
  -- The delegate merges (READY_FOR_RELEASE = merged into main, waiting) but never deploys on its own initiative.
  if p_to = 'READY_FOR_RELEASE' and t.kind = 'code' and not exists (
       select 1 from public.office_task_events e
       where e.task_id = t.id and e.action = 'MERGE_RECORDED' and e.result = 'OK'
         and e.id > coalesce((select max(r.id) from public.office_task_events r where r.task_id = t.id and r.action = 'RELEASE_AUTHORIZATION' and r.result = 'OK'), 0)) then
    return 'DELEGATE_MERGE_NOT_RECORDED: record the merge commit on main before marking the task ready for release';
  end if;
  if p_to = 'RELEASED' and not exists (
       select 1 from public.office_task_events e
       where e.task_id = t.id and e.action = 'RELEASE_ORDER' and e.result = 'OK' and e.actor_kind = 'owner'
         and e.id > coalesce(t.release_authorization_event_id, 0)) then
    return 'DELEGATE_DEPLOY_NEEDS_OWNER_ORDER: deploying waits for the owner''s explicit order; the delegate never starts a deploy on its own';
  end if;
  return null;
end $$;

create or replace function public.office_sign_delegation(p_days integer default 14, p_max_tier smallint default 3, p_require_ci boolean default true, p_note text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if public.office_actor_kind() is distinct from 'owner' then raise exception 'office: only the owner signs a delegation' using errcode = '42501'; end if;
  if p_days not between 1 and 90 then raise exception 'office: a delegation lasts 1 to 90 days' using errcode = '22023'; end if;
  update public.office_delegations set revoked_at = now() where delegate_id = 'michael' and revoked_at is null;
  insert into public.office_delegations (delegate_id, max_tier, require_ci, signed_by, expires_at, note)
  values ('michael', p_max_tier, p_require_ci, auth.uid(), now() + make_interval(days => p_days), public.office_redact(p_note))
  returning id into v_id;
  return v_id;
end $$;

-- Kill switch: the owner revokes at any time; revoking is the only edit the table accepts.
create or replace function public.office_revoke_delegation() returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  if public.office_actor_kind() is distinct from 'owner' then raise exception 'office: only the owner revokes a delegation' using errcode = '42501'; end if;
  update public.office_delegations set revoked_at = now() where delegate_id = 'michael' and revoked_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Authorizing a release is its own signature event; it is never implied by approval. Owner, or the delegate under every gate.
create or replace function public.office_authorize_release(p_task_id uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t public.office_tasks%rowtype;
  v_kind text := public.office_actor_kind();
  v_actor text := public.office_actor_id();
  v_id bigint;
  v_deleg text;
  v_did bigint;
begin
  if v_kind is null then raise exception 'office: no authenticated actor' using errcode = '42501'; end if;
  select * into t from public.office_tasks where id = p_task_id for update;
  if not found then raise exception 'office: unknown task' using errcode = 'P0002'; end if;
  if v_kind = 'agent' then v_did := (public.office_active_delegation(v_actor)).id; end if;
  if t.state <> 'APPROVED' or not (v_kind = 'owner' or v_did is not null) then
    perform public.office_log_event(t.id, v_actor, v_kind, 'RELEASE_AUTHORIZATION', t.state, t.state, 'DENIED', 'only the owner (or the delegate under a signed delegation), on an APPROVED task');
    return jsonb_build_object('ok', false, 'code', 'OWNER_ONLY');
  end if;
  if v_kind = 'agent' then
    v_deleg := public.office_delegation_guard(t, 'AUTHORIZE', v_actor);
    if v_deleg is not null then
      perform public.office_log_event(t.id, v_actor, v_kind, 'RELEASE_AUTHORIZATION', t.state, t.state, 'DENIED', v_deleg);
      return jsonb_build_object('ok', false, 'code', split_part(v_deleg, ':', 1));
    end if;
  end if;
  v_id := public.office_log_event(t.id, v_actor, v_kind, 'RELEASE_AUTHORIZATION', t.state, t.state, 'OK',
    case when v_did is not null then 'DELEGATED by owner (delegation ' || v_did || ')' || coalesce(': ' || p_note, '') else p_note end, t.commit_sha);
  return jsonb_build_object('ok', true, 'event_id', v_id);
end $$;

-- The merge is executed outside the database (with a GitHub credential); this records it. READY_FOR_RELEASE means merged, NOT deployed.
create or replace function public.office_record_merge(p_task_id uuid, p_merge_sha text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t public.office_tasks%rowtype;
  v_kind text := public.office_actor_kind();
  v_actor text := public.office_actor_id();
  v_did bigint;
  v_deleg text;
  v_ok boolean;
begin
  if v_kind is null then raise exception 'office: no authenticated actor' using errcode = '42501'; end if;
  if p_merge_sha !~ '^[0-9a-f]{40}$' then return jsonb_build_object('ok', false, 'code', 'INVALID_SHA'); end if;
  select * into t from public.office_tasks where id = p_task_id for update;
  if not found then raise exception 'office: unknown task' using errcode = 'P0002'; end if;
  if v_kind = 'agent' then v_did := (public.office_active_delegation(v_actor)).id; end if;
  select exists (select 1 from public.office_task_events e where e.task_id = t.id and e.action = 'RELEASE_AUTHORIZATION' and e.result = 'OK' and e.id > coalesce(t.approval_event_id, 0)) into v_ok;
  if t.state <> 'APPROVED' or not v_ok or not (v_kind = 'owner' or v_did is not null) then
    perform public.office_log_event(t.id, v_actor, v_kind, 'MERGE_RECORDED', t.state, t.state, 'DENIED', 'a merge is recorded by the owner or the delegate, on an APPROVED task with its own release authorization');
    return jsonb_build_object('ok', false, 'code', 'NOT_AUTHORIZED');
  end if;
  if v_kind = 'agent' then
    v_deleg := public.office_delegation_guard(t, 'AUTHORIZE', v_actor);
    if v_deleg is not null then
      perform public.office_log_event(t.id, v_actor, v_kind, 'MERGE_RECORDED', t.state, t.state, 'DENIED', v_deleg);
      return jsonb_build_object('ok', false, 'code', split_part(v_deleg, ':', 1));
    end if;
  end if;
  perform public.office_log_event(t.id, v_actor, v_kind, 'MERGE_RECORDED', t.state, t.state, 'OK',
    case when v_did is not null then 'DELEGATED by owner (delegation ' || v_did || ')' || coalesce(': ' || p_note, '') else p_note end, p_merge_sha);
  return jsonb_build_object('ok', true, 'merge_sha', p_merge_sha);
end $$;

-- Only the owner orders a deploy. Without this event the delegate cannot move a task to RELEASED.
create or replace function public.office_order_release(p_task_id uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t public.office_tasks%rowtype;
  v_kind text := public.office_actor_kind();
  v_actor text := public.office_actor_id();
  v_id bigint;
begin
  if v_kind is null then raise exception 'office: no authenticated actor' using errcode = '42501'; end if;
  select * into t from public.office_tasks where id = p_task_id for update;
  if not found then raise exception 'office: unknown task' using errcode = 'P0002'; end if;
  if v_kind <> 'owner' or t.state <> 'READY_FOR_RELEASE' then
    perform public.office_log_event(t.id, v_actor, v_kind, 'RELEASE_ORDER', t.state, t.state, 'DENIED', 'only the owner orders a deploy, on a task that is merged and waiting');
    return jsonb_build_object('ok', false, 'code', 'OWNER_ONLY');
  end if;
  v_id := public.office_log_event(t.id, v_actor, v_kind, 'RELEASE_ORDER', t.state, t.state, 'OK', p_note, t.commit_sha);
  return jsonb_build_object('ok', true, 'event_id', v_id);
end $$;

create or replace function public.office_transition(
  p_task_id uuid, p_to_state text, p_reason text default null, p_override_reason text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t public.office_tasks%rowtype;
  v_kind text := public.office_actor_kind();
  v_actor text := public.office_actor_id();
  v_allowed boolean := false;
  v_edge boolean;
  v_code text;
  v_msg text;
  v_event bigint;
  v_rel bigint;
  v_owner_edge boolean := false;
  v_deleg text;
  v_did bigint;
  v_via boolean := false;
  r record;
begin
  if v_kind is null then raise exception 'office: no authenticated actor' using errcode = '42501'; end if;
  select * into t from public.office_tasks where id = p_task_id for update;
  if not found then raise exception 'office: unknown task' using errcode = 'P0002'; end if;

  select exists (select 1 from public.office_transitions e where e.from_state = t.state and e.to_state = p_to_state) into v_edge;

  if t.state in ('RELEASED','REJECTED','CANCELLED') then
    v_code := 'TERMINAL'; v_msg := t.state || ' is final';
  elsif not v_edge then
    v_code := 'ILLEGAL_TRANSITION'; v_msg := t.state || ' cannot move to ' || p_to_state;
  else
    for r in select role from public.office_transitions e where e.from_state = t.state and e.to_state = p_to_state loop
      if public.office_role_ok(r.role, t) then v_allowed := true; end if;
      if r.role = 'owner' then v_owner_edge := true; end if;
    end loop;
    -- Owner delegation: the owner's edges open for the delegate only if every gate in office_delegation_guard() passes.
    if not v_allowed and v_owner_edge and v_kind = 'agent' then
      v_did := (public.office_active_delegation(v_actor)).id;
      if v_did is not null then
        v_deleg := public.office_delegation_guard(t, p_to_state, v_actor);
        if v_deleg is null then v_allowed := true; v_via := true;
        else v_code := split_part(v_deleg, ':', 1); v_msg := btrim(substr(v_deleg, position(':' in v_deleg) + 1)); end if;
      end if;
    end if;
    if v_code is not null then
      null; -- denied by the delegation guard
    elsif not v_allowed then
      if v_kind = 'agent' and v_actor = coalesce(t.author_id, t.assignee_id)
         and exists (select 1 from public.office_transitions e where e.from_state = t.state and e.to_state = p_to_state and e.role in ('reviewer','qa')) then
        v_code := 'SELF_REVIEW'; v_msg := 'an agent cannot review or approve its own work';
      elsif p_to_state in ('APPROVED','READY_FOR_RELEASE','RELEASED') then
        v_code := 'OWNER_ONLY'; v_msg := 'only the owner moves a task to ' || p_to_state;
      else
        v_code := 'NOT_AUTHORIZED'; v_msg := v_kind || ':' || v_actor || ' may not move ' || t.state || ' to ' || p_to_state;
      end if;
    elsif t.state = 'BLOCKED' and p_to_state is distinct from t.previous_state then
      v_code := 'WRONG_RESUME_STATE'; v_msg := 'a blocked task resumes at ' || coalesce(t.previous_state, '?');
    elsif p_to_state in ('BLOCKED','CANCELLED','CHANGES_REQUESTED','REJECTED') and nullif(btrim(coalesce(p_reason, '')), '') is null then
      v_code := 'REASON_REQUIRED'; v_msg := p_to_state || ' needs a written reason';
    elsif p_to_state = 'REVIEW' and not public.office_evidence_ok(t.kind, t.evidence, 'review') then
      v_code := 'EVIDENCE_MISSING'; v_msg := 'minimum evidence for review is incomplete';
    elsif p_to_state = 'WAITING_APPROVAL' and not public.office_evidence_ok(t.kind, t.evidence, 'waiting') then
      v_code := 'EVIDENCE_MISSING'; v_msg := 'evidence for the Sala de espera is incomplete';
    elsif p_to_state = 'WAITING_APPROVAL' and t.qa_result is distinct from 'PASS' then
      v_code := 'QA_NOT_PASSED'; v_msg := 'QA result is ' || coalesce(t.qa_result, 'NO MEDIDO');
    elsif p_to_state = 'APPROVED' and t.qa_result is distinct from 'PASS'
          and nullif(btrim(coalesce(p_override_reason, '')), '') is null then
      v_code := 'QA_OVERRIDE_REASON_REQUIRED'; v_msg := 'approving over a non-PASS QA result needs an override reason';
    elsif p_to_state = 'READY_FOR_RELEASE' then
      select id into v_rel from public.office_task_events
        where task_id = t.id and action = 'RELEASE_AUTHORIZATION' and result = 'OK' order by id desc limit 1;
      if v_rel is null or v_rel <= coalesce(t.approval_event_id, 0) then
        v_code := 'RELEASE_AUTHORIZATION_REQUIRED'; v_msg := 'release needs its own authorization, separate from approval';
      end if;
    elsif p_to_state = 'RELEASED' and t.release_authorization_event_id is null then
      v_code := 'RELEASE_AUTHORIZATION_REQUIRED'; v_msg := 'no release authorization on record';
    end if;
  end if;

  if v_code is not null then
    v_event := public.office_log_event(t.id, v_actor, v_kind, t.state || '->' || p_to_state, t.state, p_to_state, 'DENIED', v_code || ': ' || v_msg);
    return jsonb_build_object('ok', false, 'code', v_code, 'message', v_msg, 'event_id', v_event);
  end if;

  v_event := public.office_log_event(
    t.id, v_actor, v_kind, t.state || '->' || p_to_state, t.state, p_to_state, 'OK',
    case when v_via then 'DELEGATED by owner (delegation ' || v_did || ')' || coalesce(': ' || p_reason, '')
         when p_to_state = 'APPROVED' and t.qa_result is distinct from 'PASS' then 'OWNER OVERRIDE: ' || p_override_reason else p_reason end,
    t.commit_sha);
  perform set_config('office.via_function', '1', true);
  update public.office_tasks set
    state = p_to_state,
    previous_state = case when p_to_state = 'BLOCKED' then t.state else null end,
    approval_event_id = case when p_to_state = 'APPROVED' then v_event else approval_event_id end,
    release_authorization_event_id = case when p_to_state = 'READY_FOR_RELEASE' then v_rel else release_authorization_event_id end,
    state_since = now(),
    updated_at = now()
  where id = t.id;
  return jsonb_build_object('ok', true, 'state', p_to_state, 'event_id', v_event);
end $$;

-- What the owner sees in the Zona de abordaje: approved and not merged, or merged and waiting for the deploy order.
create or replace view public.office_boarding_zone with (security_invoker = true) as
select t.id, t.title, t.kind, t.risk_tier, t.state,
  case t.state when 'APPROVED' then 'APROBADA_PENDIENTE_DE_FUSIONAR' else 'FUSIONADA_ESPERA_ORDEN_DE_DESPLIEGUE' end as stage,
  t.branch, t.commit_sha,
  (select e.commit_sha from public.office_task_events e where e.task_id = t.id and e.action = 'MERGE_RECORDED' and e.result = 'OK' order by e.id desc limit 1) as merge_sha,
  t.state_since
from public.office_tasks t
where t.state in ('APPROVED','READY_FOR_RELEASE')
order by t.risk_tier desc, t.state_since;

-- ───────── Row level security and grants ─────────
alter table public.office_owners enable row level security;
alter table public.office_agents enable row level security;
alter table public.office_tasks enable row level security;
alter table public.office_task_events enable row level security;
alter table public.office_transitions enable row level security;
alter table public.office_delegations enable row level security;

drop policy if exists office_agents_read on public.office_agents;
create policy office_agents_read on public.office_agents for select to authenticated using (public.office_actor_kind() is not null);
drop policy if exists office_tasks_read on public.office_tasks;
create policy office_tasks_read on public.office_tasks for select to authenticated using (public.office_actor_kind() is not null);
drop policy if exists office_task_events_read on public.office_task_events;
create policy office_task_events_read on public.office_task_events for select to authenticated using (public.office_actor_kind() is not null);
drop policy if exists office_transitions_read on public.office_transitions;
create policy office_transitions_read on public.office_transitions for select to authenticated using (public.office_actor_kind() is not null);
drop policy if exists office_delegations_read on public.office_delegations;
create policy office_delegations_read on public.office_delegations for select to authenticated using (public.office_actor_kind() is not null);
-- office_owners has no policy: nobody reads or writes it through the API.

revoke all on public.office_owners, public.office_agents, public.office_tasks, public.office_task_events, public.office_transitions, public.office_delegations, public.office_boarding_zone from anon, authenticated;
grant select on public.office_agents, public.office_tasks, public.office_task_events, public.office_transitions, public.office_delegations, public.office_boarding_zone to authenticated;

revoke all on function
  public.office_actor_kind(), public.office_actor_id(), public.office_role_ok(text, public.office_tasks),
  public.office_evidence_ok(text, jsonb, text), public.office_redact(text),
  public.office_log_event(uuid, text, text, text, text, text, text, text, text),
  public.office_create_task(text, text, text, text, smallint, smallint, timestamptz),
  public.office_attach_evidence(uuid, jsonb, text, text, text),
  public.office_record_qa(uuid, text, text),
  public.office_authorize_release(uuid, text),
  public.office_transition(uuid, text, text, text),
  public.office_record_ci(uuid, text, text),
  public.office_record_merge(uuid, text, text),
  public.office_order_release(uuid, text),
  public.office_active_delegation(text),
  public.office_delegation_guard(public.office_tasks, text, text),
  public.office_sign_delegation(integer, smallint, boolean, text),
  public.office_revoke_delegation()
from public, anon, authenticated;

-- Only what policies evaluate and what actors legitimately call:
grant execute on function public.office_actor_kind(), public.office_actor_id() to authenticated;
grant execute on function
  public.office_create_task(text, text, text, text, smallint, smallint, timestamptz),
  public.office_attach_evidence(uuid, jsonb, text, text, text),
  public.office_record_qa(uuid, text, text),
  public.office_authorize_release(uuid, text),
  public.office_transition(uuid, text, text, text),
  public.office_record_ci(uuid, text, text),
  public.office_record_merge(uuid, text, text),
  public.office_order_release(uuid, text),
  public.office_sign_delegation(integer, smallint, boolean, text),
  public.office_revoke_delegation()
to authenticated;
