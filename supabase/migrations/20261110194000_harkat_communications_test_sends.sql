-- Harkat test-send audit. A draft can be tested only to the owner's
-- corporate inbox after owner action and explicit server-side feature flags.
begin;
create table if not exists public.harkat_communication_test_sends (
 id uuid primary key,
 campaign_id uuid not null references public.harkat_communication_campaigns(id) on delete cascade,
 actor_user_id uuid not null references public.profiles(id),
 recipient_email text not null check (recipient_email='isaac.garciloga@garciloga.com'),
 state text not null default 'reserved'
  check (state in ('reserved','accepted','uncertain')),
 provider_message_id text,
 created_at timestamptz not null default now(),
 accepted_at timestamptz
);
create index if not exists harkat_communication_test_sends_recent_idx
 on public.harkat_communication_test_sends(created_at desc);
alter table public.harkat_communication_test_sends enable row level security;
revoke all on public.harkat_communication_test_sends from public,anon,authenticated;
grant select,insert,update on public.harkat_communication_test_sends to service_role;
commit;
