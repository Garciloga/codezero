-- Nara Copilot: fail-closed publication queue.
-- Deliberately service-only until authenticated owner endpoints are completed.
create schema if not exists nara;
revoke all on schema nara from public, anon, authenticated;
grant usage on schema nara to service_role;

create table if not exists nara.publication_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null check (length(trim(workspace_id)) > 0),
  channel text not null check (channel in ('linkedin','facebook','instagram','tiktok')),
  account_id text not null check (length(trim(account_id)) > 0),
  account_identity text not null check (account_identity ~ '^[a-z0-9:_-]{3,120}
  provider text not null check (provider in ('buffer','metricool')),
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  revision integer not null default 1 check (revision > 0),
  status text not null default 'draft' check (status in (
    'draft','pending_approval','approved','scheduled','dispatching',
    'reconcile','published','retry_wait','failed','cancelled'
  )),
  due_at timestamptz not null,
  payload jsonb not null default '{}'::jsonb,
  approved_revision integer,
  approved_by uuid,
  approved_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz,
  dispatch_key text,
  claim_token uuid,
  lease_until timestamptz,
  proof_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_approval check (
    (approved_revision is null and approved_by is null and approved_at is null)
    or (approved_revision = revision and approved_by is not null and approved_at is not null)
  ),
  constraint approved_states_require_approval check (
    status not in ('approved','scheduled','dispatching','reconcile','retry_wait','published')
    or approved_revision = revision
  )
);

-- Protect active and sent content against duplicate submissions.
create unique index if not exists nara_publication_jobs_active_dedupe
  on nara.publication_jobs (workspace_id, channel, account_identity, content_hash)
  where status not in ('failed', 'cancelled');
create unique index if not exists nara_publication_jobs_dispatch_key
  on nara.publication_jobs (dispatch_key) where dispatch_key is not null;
create index if not exists nara_publication_jobs_due
  on nara.publication_jobs (due_at, id) where status = 'scheduled';
create index if not exists nara_publication_jobs_reconcile
  on nara.publication_jobs (updated_at) where status = 'reconcile';

create table if not exists nara.publication_receipts (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references nara.publication_jobs(id) on delete restrict,
  provider text not null check (provider in ('buffer','metricool')),
  provider_post_id text not null check (length(trim(provider_post_id)) > 0),
  network_url text,
  provider_confirmed_at timestamptz not null,
  retrieved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (provider, provider_post_id)
);
alter table nara.publication_jobs drop constraint if exists nara_receipt_fk;
alter table nara.publication_jobs add constraint nara_receipt_fk
  foreign key (proof_id) references nara.publication_receipts(id);

create table if not exists nara.publication_audit_events (
  id bigint generated always as identity primary key,
  job_id uuid not null references nara.publication_jobs(id) on delete restrict,
  actor_id uuid,
  event_type text not null,
  old_status text,
  new_status text,
  revision integer not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists nara_publication_audit_by_job
  on nara.publication_audit_events (job_id, id);

-- Make receipts and audit logs immutable, even for the privileged application client.
create or replace function nara.reject_record_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'immutable_record';
end $$;
drop trigger if exists nara_receipt_immutable on nara.publication_receipts;
create trigger nara_receipt_immutable before update or delete
  on nara.publication_receipts for each row execute function nara.reject_record_mutation();
drop trigger if exists nara_audit_immutable on nara.publication_audit_events;
create trigger nara_audit_immutable before update or delete
  on nara.publication_audit_events for each row execute function nara.reject_record_mutation();

alter table nara.publication_jobs enable row level security;
alter table nara.publication_receipts enable row level security;
alter table nara.publication_audit_events enable row level security;
revoke all on all tables in schema nara from public, anon, authenticated;
revoke all on all sequences in schema nara from public, anon, authenticated;
grant all on all tables in schema nara to service_role;
grant usage, select on all sequences in schema nara to service_role;
-- No authenticated-user policies: these tables are inaccessible to client sessions.
-- Server-only routes must verify user + owner role + workspace before service_role access.
),
  provider text not null check (provider in ('buffer','metricool')),
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  revision integer not null default 1 check (revision > 0),
  status text not null default 'draft' check (status in (
    'draft','pending_approval','approved','scheduled','dispatching',
    'reconcile','published','retry_wait','failed','cancelled'
  )),
  due_at timestamptz not null,
  payload jsonb not null default '{}'::jsonb,
  approved_revision integer,
  approved_by uuid,
  approved_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz,
  dispatch_key text,
  claim_token uuid,
  lease_until timestamptz,
  proof_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_approval check (
    (approved_revision is null and approved_by is null and approved_at is null)
    or (approved_revision = revision and approved_by is not null and approved_at is not null)
  ),
  constraint approved_states_require_approval check (
    status not in ('approved','scheduled','dispatching','reconcile','retry_wait','published')
    or approved_revision = revision
  )
);

-- Protect active and sent content against duplicate submissions.
create unique index if not exists nara_publication_jobs_active_dedupe
  on nara.publication_jobs (workspace_id, channel, account_id, content_hash)
  where status not in ('failed', 'cancelled');
create unique index if not exists nara_publication_jobs_dispatch_key
  on nara.publication_jobs (dispatch_key) where dispatch_key is not null;
create index if not exists nara_publication_jobs_due
  on nara.publication_jobs (due_at, id) where status = 'scheduled';
create index if not exists nara_publication_jobs_reconcile
  on nara.publication_jobs (updated_at) where status = 'reconcile';

create table if not exists nara.publication_receipts (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references nara.publication_jobs(id) on delete restrict,
  provider text not null check (provider in ('buffer','metricool')),
  provider_post_id text not null check (length(trim(provider_post_id)) > 0),
  network_url text,
  provider_confirmed_at timestamptz not null,
  retrieved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (provider, provider_post_id)
);
alter table nara.publication_jobs drop constraint if exists nara_receipt_fk;
alter table nara.publication_jobs add constraint nara_receipt_fk
  foreign key (proof_id) references nara.publication_receipts(id);

create table if not exists nara.publication_audit_events (
  id bigint generated always as identity primary key,
  job_id uuid not null references nara.publication_jobs(id) on delete restrict,
  actor_id uuid,
  event_type text not null,
  old_status text,
  new_status text,
  revision integer not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists nara_publication_audit_by_job
  on nara.publication_audit_events (job_id, id);

-- Make receipts and audit logs immutable, even for the privileged application client.
create or replace function nara.reject_record_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'immutable_record';
end $$;
drop trigger if exists nara_receipt_immutable on nara.publication_receipts;
create trigger nara_receipt_immutable before update or delete
  on nara.publication_receipts for each row execute function nara.reject_record_mutation();
drop trigger if exists nara_audit_immutable on nara.publication_audit_events;
create trigger nara_audit_immutable before update or delete
  on nara.publication_audit_events for each row execute function nara.reject_record_mutation();

alter table nara.publication_jobs enable row level security;
alter table nara.publication_receipts enable row level security;
alter table nara.publication_audit_events enable row level security;
revoke all on all tables in schema nara from public, anon, authenticated;
revoke all on all sequences in schema nara from public, anon, authenticated;
grant all on all tables in schema nara to service_role;
grant usage, select on all sequences in schema nara to service_role;
-- No authenticated-user policies: these tables are inaccessible to client sessions.
-- Server-only routes must verify user + owner role + workspace before service_role access.
