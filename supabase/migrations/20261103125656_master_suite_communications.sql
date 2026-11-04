-- Superseded announcement storage: the canonical global communications center
-- already owns public.platform_announcements and its privacy/audit pipeline
-- (20261106090000_global_announcements.sql, currently installed in production).
-- This version is intentionally narrowed to the missing per-user welcome preference.
-- Do not recreate or modify platform_announcements, announcement receipts or CRM triggers.
begin;
create table if not exists public.welcome_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 hidden boolean not null default false,
 completed boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.welcome_preferences enable row level security;
revoke all on public.welcome_preferences from public,anon,authenticated;
grant select,insert,update on public.welcome_preferences to authenticated;
grant all on public.welcome_preferences to service_role;
drop policy if exists welcome_own on public.welcome_preferences;
create policy welcome_own on public.welcome_preferences for all to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
commit;
