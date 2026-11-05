-- Nara Copilot: Meta OAuth one-time state and encrypted Page/User tokens.
-- QA installed via Supabase migration version 20261105035518; production not applied by this PR.
-- App remains fail-closed until Meta app OAuth and explicit owner permissions are configured.

create table if not exists public.nara_social_oauth_attempts (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider = 'meta'),
  state_hash text not null unique check (state_hash ~ '^[0-9a-f]{64}$'),
  status text not null check (status in ('pending','exchanging','declined','failed','completed')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists nara_social_oauth_attempts_actor_status_idx
  on public.nara_social_oauth_attempts (actor_user_id,status,expires_at);
alter table public.nara_social_oauth_attempts enable row level security;
revoke all on table public.nara_social_oauth_attempts from public,anon,authenticated;
grant select,insert,update,delete on table public.nara_social_oauth_attempts to service_role;

create table if not exists public.nara_social_connections (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider = 'meta'),
  status text not null check (status in ('pending_page_selection','pending_publish_review','active','revoked','failed')),
  token_ciphertext text,
  token_iv text,
  token_tag text,
  token_expires_at timestamptz,
  scopes_requested text[] not null default '{}',
  selected_page_id text check (selected_page_id is null or selected_page_id ~ '^[1-9][0-9]{3,29}$'),
  selected_page_name text check (selected_page_name is null or length(selected_page_name) between 1 and 160),
  selected_ig_id text check (selected_ig_id is null or selected_ig_id ~ '^[1-9][0-9]{3,29}$'),
  selected_networks text[] not null default '{}',
  page_token_ciphertext text,
  page_token_iv text,
  page_token_tag text,
  permissions_verified_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(actor_user_id,provider),
  constraint nara_social_connections_token_envelope_check check (
    (token_ciphertext is null and token_iv is null and token_tag is null) or
    (token_ciphertext is not null and token_iv is not null and token_tag is not null)
  ),
  constraint nara_social_connections_page_envelope_check check (
    (page_token_ciphertext is null and page_token_iv is null and page_token_tag is null) or
    (page_token_ciphertext is not null and page_token_iv is not null and page_token_tag is not null)
  ),
  constraint nara_social_connections_revoked_clear_check check (
    status <> 'revoked' or (
      token_ciphertext is null and token_iv is null and token_tag is null
      and page_token_ciphertext is null and page_token_iv is null and page_token_tag is null
      and selected_page_id is null and selected_ig_id is null
      and cardinality(selected_networks)=0
    )
  ),
  constraint nara_social_connections_review_requires_selection check (
    status <> 'pending_publish_review' or (
      selected_page_id is not null and page_token_ciphertext is not null
      and cardinality(selected_networks) between 1 and 2
      and permissions_verified_at is not null
    )
  ),
  constraint nara_social_connections_selected_networks_check check (
    selected_networks <@ array['facebook','instagram']::text[]
    and cardinality(selected_networks) <= 2
  )
);
alter table public.nara_social_connections enable row level security;
revoke all on table public.nara_social_connections from public,anon,authenticated;
grant select,insert,update,delete on table public.nara_social_connections to service_role;

-- No RLS policies: application users have NO access to either secrets table.
-- Owner-only server code uses the service-role client after explicit role checks.
-- One selected Meta Page per owner. Direct publishing remains disabled.
