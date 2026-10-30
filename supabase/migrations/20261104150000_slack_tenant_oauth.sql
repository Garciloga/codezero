-- Slack: one independently managed workspace per customer organization.
-- No browser or authenticated SQL access to credentials, even when RLS is bypassed.
begin;

create table public.organization_slack_oauth_states (
  state_hash text primary key check (state_hash ~ '^[a-f0-9]{64}$'),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
create index organization_slack_oauth_states_expiry_idx on public.organization_slack_oauth_states(expires_at);

create table public.organization_slack_connections (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  slack_team_id text not null check(slack_team_id ~ '^[A-Z0-9]{5,32}$'),
  slack_team_name text not null check(length(slack_team_name) between 1 and 160),
  slack_enterprise_id text check(slack_enterprise_id ~ '^[A-Z0-9]{5,32}$'),
  bot_user_id text check(bot_user_id ~ '^[A-Z0-9]{5,32}$'),
  granted_scopes text not null check(length(granted_scopes) between 1 and 1200),
  access_token_ciphertext text,
  refresh_token_ciphertext text,
  access_token_expires_at timestamptz,
  notification_channel_id text check(notification_channel_id ~ '^C[A-Z0-9]{8,31}
  connected_at timestamptz not null default now(),
  disconnected_at timestamptz,
  updated_at timestamptz not null default now(),
  check (not notifications_enabled or notification_channel_id is not null),
  check (notification_channel_id is not null or notification_channel_name is null),
  check(disconnected_at is null or (access_token_ciphertext is null and refresh_token_ciphertext is null and notifications_enabled = false))
);
-- A Slack team must never be actively attached to two Garciloga companies.
create unique index organization_slack_workspace_owner_idx
  on public.organization_slack_connections(slack_team_id) where disconnected_at is null;

alter table public.organization_slack_oauth_states enable row level security;
alter table public.organization_slack_connections enable row level security;
revoke all on public.organization_slack_oauth_states, public.organization_slack_connections from public, anon, authenticated;
grant select, insert, update, delete on public.organization_slack_oauth_states to service_role;
grant select, insert, update, delete on public.organization_slack_connections to service_role;
-- There are deliberately no user-facing RLS policies. All access goes through
-- server routes which check current company owner/admin membership.
commit;
),
  notification_channel_name text check(length(notification_channel_name) between 1 and 80),
  notification_categories text[] not null default '{}'::text[]
    check (notification_categories <@ array['assignment','certification','ticket','weekly','recognition']::text[]),
  notifications_enabled boolean not null default false,
  last_test_at timestamptz,
  connected_by uuid not null references auth.users(id),
  connected_at timestamptz not null default now(),
  disconnected_at timestamptz,
  updated_at timestamptz not null default now(),
  check(disconnected_at is null or (access_token_ciphertext is null and refresh_token_ciphertext is null))
);
-- A Slack team must never be actively attached to two Garciloga companies.
create unique index organization_slack_workspace_owner_idx
  on public.organization_slack_connections(slack_team_id) where disconnected_at is null;

alter table public.organization_slack_oauth_states enable row level security;
alter table public.organization_slack_connections enable row level security;
revoke all on public.organization_slack_oauth_states, public.organization_slack_connections from public, anon, authenticated;
grant select, insert, update, delete on public.organization_slack_oauth_states to service_role;
grant select, insert, update, delete on public.organization_slack_connections to service_role;
-- There are deliberately no user-facing RLS policies. All access goes through
-- server routes which check current company owner/admin membership.
commit;
