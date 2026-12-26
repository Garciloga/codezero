-- Business-module entitlements are allocated explicitly by Garciloga management.
-- A global release switch alone must never grant a tenant an unpurchased module.
create table public.business_module_entitlements (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 operations_enabled boolean not null default false,
 intelligence_enabled boolean not null default false,
 approved_at timestamptz,
 approved_by uuid,
 note text check(length(note)<=500),
 updated_at timestamptz not null default now(),
 constraint business_entitlement_approval_required check
 ((not operations_enabled and not intelligence_enabled) or (approved_at is not null and approved_by is not null))
);
alter table public.business_module_entitlements enable row level security;
create policy business_module_entitlement_read on public.business_module_entitlements
 for select to authenticated using (public.business_ops_role(organization_id) is not null);
revoke all on public.business_module_entitlements from public,anon,authenticated;
grant select on public.business_module_entitlements to authenticated;
grant all on public.business_module_entitlements to service_role;
-- No insert/update/delete privileges for authenticated or anon: admin-only manual allocation.
