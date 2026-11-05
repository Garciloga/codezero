-- NARA COPILOT / META OAUTH / SCHEMA CANDIDATE ONLY.
-- NOT A SUPABASE MIGRATION. DO NOT APPLY TO PRODUCTION AS-IS.
-- Reconcile in QA, run advisors, then generate an official versioned migration
-- with Supabase CLI. OAuth endpoints fail closed until applied.
begin;

create table if not exists public.nara_social_oauth_attempts (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check(provider='meta'),
  state_hash text not null unique check(state_hash ~ '^[0-9a-f]{64}$'),
  status text not null check(status in ('pending','exchanging','declined','failed','completed')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists nara_social_oauth_attempts_actor_status_idx
  on public.nara_social_oauth_attempts(actor_user_id,status,expires_at);
alter table public.nara_social_oauth_attempts enable row level security;
revoke all on table public.nara_social_oauth_attempts from public,anon,authenticated;
grant select,insert,update,delete on table public.nara_social_oauth_attempts to service_role;

create table if not exists public.nara_social_connections (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check(provider='meta'),
  status text not null check(status in ('pending_page_selection','active','revoked','failed')),
  token_ciphertext text not null,
  token_iv text not null,
  token_tag text not null,
  token_expires_at timestamptz,
  scopes_requested text[] not null default '{}',
  updated_at timestamptz not null default now(),
  unique(actor_user_id,provider)
);
alter table public.nara_social_connections enable row level security;
revoke all on table public.nara_social_connections from public,anon,authenticated;
grant select,insert,update,delete on table public.nara_social_connections to service_role;

-- No end-user RLS policies: token storage is accessible only to server-side
-- service_role code after owner role checks. Admin and team members get no grants.
-- Do not add a Data API exposure grant for these tables.
-- No publication jobs or live scheduling are enabled by this candidate.
commit;
