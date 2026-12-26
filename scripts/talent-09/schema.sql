-- Proposed additive extension, owned/adopted by front 01 after QA. NOT a production migration.
begin;
create table public.talent_intelligence_scenarios (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  client_id uuid not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  engine_version text not null check (engine_version = 'talent.intelligence.v1'),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 128000),
  scenario jsonb not null check (jsonb_typeof(scenario) = 'object' and octet_length(scenario::text) <= 128000),
  unique (organization_id,client_id,id),
  foreign key (organization_id,client_id) references public.talent_clients(organization_id,id),
  check (snapshot->>'organizationId' = organization_id::text and snapshot->>'clientId' = client_id::text),
  check (snapshot ? 'organizationId' and snapshot ? 'clientId')
);
create index talent_intelligence_history on public.talent_intelligence_scenarios(organization_id,client_id,created_at desc);
create table public.talent_intelligence_exports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  client_id uuid not null,
  scenario_id uuid not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (organization_id,client_id,scenario_id) references public.talent_intelligence_scenarios(organization_id,client_id,id)
);
alter table public.talent_intelligence_scenarios enable row level security;
alter table public.talent_intelligence_exports enable row level security;
revoke all on public.talent_intelligence_scenarios,public.talent_intelligence_exports from public,anon,authenticated;
grant select,insert on public.talent_intelligence_scenarios,public.talent_intelligence_exports to authenticated;
-- No update/delete privileges: history and export audit are append-only.
create policy intelligence_read on public.talent_intelligence_scenarios for select to authenticated
using (talent_private.has_role(organization_id,array['owner']));
create policy intelligence_create on public.talent_intelligence_scenarios for insert to authenticated
with check (created_by=(select auth.uid()) and talent_private.has_role(organization_id,array['owner']));
create policy intelligence_exports_read on public.talent_intelligence_exports for select to authenticated
using (talent_private.has_role(organization_id,array['owner']));
create policy intelligence_exports_create on public.talent_intelligence_exports for insert to authenticated
with check (created_by=(select auth.uid()) and talent_private.has_role(organization_id,array['owner']));
commit;
