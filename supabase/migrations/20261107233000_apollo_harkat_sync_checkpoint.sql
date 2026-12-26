-- Read-only Apollo import cursor, solely for owner-controlled Harkat prospect synchronization.
begin;
create table if not exists public.crm_connector_sync_state (
  provider text not null check (provider='apollo'),
  resource text not null check (resource in ('accounts','contacts')),
  next_page integer not null default 1 check (next_page between 1 and 500),
  last_completed_at timestamptz,
  last_fetched integer not null default 0 check (last_fetched>=0),
  last_created integer not null default 0 check (last_created>=0),
  last_reused integer not null default 0 check (last_reused>=0),
  last_archived integer not null default 0 check (last_archived>=0),
  last_review integer not null default 0 check (last_review>=0),
  primary key (provider,resource)
);
alter table public.crm_connector_sync_state enable row level security;
revoke all on public.crm_connector_sync_state from public,anon,authenticated;
grant select,insert,update on public.crm_connector_sync_state to service_role;
insert into public.crm_connector_sync_state(provider,resource)
values ('apollo','accounts'),('apollo','contacts')
on conflict (provider,resource) do nothing;
commit;
