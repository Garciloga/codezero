-- REVIEW DRAFT ONLY: DO NOT APPLY AS A PRODUCTION MIGRATION.
-- Enterprise modular quotes: append-only revisions with a version pointer.
--
-- Security model:
-- * No anon/authenticated Data API access; service_role only after a
--   verified server-side organization membership + actor role check.
-- * Every write must atomically lock quote header and compare revision.
-- * Only a platform-owner authorization can approve submitted revisions.
-- * Approval is NOT a Stripe payment nor an entitlement.
-- * Never accept organization_id / actor_id solely from request bodies.
-- * Run on a disposable database after reconciling the target schema.
--
-- The existing public.organizations(id) and auth.users(id) are referenced;
-- confirm constraints/privileges on the real target before migration.
create table if not exists public.enterprise_modular_quotes (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  current_revision integer not null default 1 check (current_revision >= 1),
  current_state text not null default 'draft'
    check(current_state in ('draft','submitted','owner_approved','rejected','expired','superseded')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at > created_at),
  unique(id,organization_id)
);

create index if not exists enterprise_modular_quotes_org_idx
  on public.enterprise_modular_quotes(organization_id,updated_at desc);

create table if not exists public.enterprise_modular_quote_revisions (
  quote_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  foreign key (quote_id,organization_id) references public.enterprise_modular_quotes(id,organization_id) on delete restrict,
  revision integer not null check(revision >= 1),
  state text not null check(state in ('draft','submitted','owner_approved','rejected','expired','superseded')),
  proposal_version text not null,
  request_key uuid not null,
  snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),
  request_snapshot jsonb not null check(jsonb_typeof(request_snapshot)='object'),
  quote_snapshot jsonb not null check(jsonb_typeof(quote_snapshot)='object'),
  customer_consent_at timestamptz,
  customer_consent_by uuid references auth.users(id),
  owner_approved_at timestamptz,
  owner_approved_by uuid references auth.users(id),
  decision_reason text check (decision_reason is null or char_length(decision_reason) between 10 and 500),
  actor_id uuid not null references auth.users(id),
  actor_kind text not null check(actor_kind in ('company_manager','platform_owner')),
  event_kind text not null check(event_kind in ('create','revise','submit','approve','reject','expire','supersede')),
  inserted_at timestamptz not null default now(),
  primary key(quote_id,revision),
  unique(quote_id,request_key),
  -- PostgreSQL CHECK accepts UNKNOWN. Require all keys explicitly before
  -- comparing snapshot data so JSON null/missing values cannot bypass checks.
  check (snapshot ? 'quoteId' and snapshot->>'quoteId' is not null
     and snapshot ? 'organizationId' and snapshot->>'organizationId' is not null
     and snapshot ? 'revision' and snapshot->>'revision' is not null
     and snapshot ? 'state' and snapshot->>'state' is not null
     and snapshot ? 'request' and jsonb_typeof(snapshot->'request')='object'
     and snapshot ? 'quote' and jsonb_typeof(snapshot->'quote')='object'),
  check(snapshot->>'quoteId'=quote_id::text),
  check(snapshot->>'organizationId'=organization_id::text),
  check((snapshot->>'revision')::integer=revision),
  check(snapshot->>'state'=state),
  check(snapshot->'request'=request_snapshot),
  check(snapshot->'quote'=quote_snapshot),
  check ((customer_consent_at is null)=(customer_consent_by is null)),
  check ((owner_approved_at is null)=(owner_approved_by is null)),
  check (event_kind <> 'approve' or (state='owner_approved' and owner_approved_at is not null and customer_consent_at is not null)),
  check (event_kind <> 'submit' or (state='submitted' and customer_consent_at is not null)),
  check (event_kind <> 'reject' or (state='rejected' and decision_reason is not null)),
  unique(quote_id,revision,organization_id)
);

create index if not exists enterprise_modular_quote_revisions_org_idx
  on public.enterprise_modular_quote_revisions(organization_id,inserted_at desc);

-- Cover FK lookups for safe deletion checks and predictable audit queries.
create index if not exists enterprise_modular_quote_revisions_quote_org_fk_idx
 on public.enterprise_modular_quote_revisions(quote_id,organization_id);
create index if not exists enterprise_modular_quote_revisions_actor_fk_idx
 on public.enterprise_modular_quote_revisions(actor_id);
create index if not exists enterprise_modular_quote_revisions_consent_fk_idx
 on public.enterprise_modular_quote_revisions(customer_consent_by);
create index if not exists enterprise_modular_quote_revisions_approver_fk_idx
 on public.enterprise_modular_quote_revisions(owner_approved_by);
create index if not exists enterprise_modular_quotes_creator_fk_idx
 on public.enterprise_modular_quotes(created_by);

-- Immutable history: never UPDATE or DELETE revisions, even with service_role.
-- DB owner/superuser can still bypass triggers; this is append-only protection,
-- not cryptographic immutability.
create or replace function public.block_enterprise_quote_revision_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'QUOTE_HISTORY_APPEND_ONLY' using errcode='23514';
end;
$$;
revoke all on function public.block_enterprise_quote_revision_mutation() from public,anon,authenticated;
drop trigger if exists enterprise_quote_revisions_no_mutation on public.enterprise_modular_quote_revisions;
create trigger enterprise_quote_revisions_no_mutation
before update or delete on public.enterprise_modular_quote_revisions
for each row execute function public.block_enterprise_quote_revision_mutation();

alter table public.enterprise_modular_quotes enable row level security;
alter table public.enterprise_modular_quote_revisions enable row level security;
revoke all on public.enterprise_modular_quotes from public,anon,authenticated;
revoke all on public.enterprise_modular_quote_revisions from public,anon,authenticated;
grant select,insert,update on public.enterprise_modular_quotes to service_role;
grant select,insert on public.enterprise_modular_quote_revisions to service_role;
-- No SELECT policies for end users: a trusted server must filter by
-- authenticated actor's verified org and roles before returning DTOs.
-- Important: quote header update and event INSERT must occur in ONE
-- transaction with SELECT ... FOR UPDATE and compare-and-swap revision.
-- Never implement as separate PostgREST requests without a transaction.
-- Production implementation: private controlled RPC / server transaction,
-- with verified actor identity, idempotency and exact JSON quote hash.
