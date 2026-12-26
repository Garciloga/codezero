-- Immutable audit for every Business Operations / Intelligence entitlement change.
create table public.business_module_entitlement_audit (
 id bigint generated always as identity primary key,
 organization_id uuid not null references public.organizations(id) on delete cascade,
 actor_id uuid,
 old_operations boolean,
 new_operations boolean,
 old_intelligence boolean,
 new_intelligence boolean,
 reason text,
 changed_at timestamptz not null default now()
);
create index business_module_entitlement_audit_org_idx on public.business_module_entitlement_audit(organization_id,changed_at desc);
alter table public.business_module_entitlement_audit enable row level security;
revoke all on public.business_module_entitlement_audit from public,anon,authenticated;
grant all on public.business_module_entitlement_audit to service_role;
create or replace function public.business_module_entitlement_audit_trg() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.business_module_entitlement_audit
 (organization_id,actor_id,old_operations,new_operations,old_intelligence,new_intelligence,reason)
 values(new.organization_id,new.approved_by,
 case when tg_op='INSERT' then null else old.operations_enabled end,new.operations_enabled,
 case when tg_op='INSERT' then null else old.intelligence_enabled end,new.intelligence_enabled,new.note);
 return new;
end $$;
create trigger business_module_entitlement_audit_after
 after insert or update on public.business_module_entitlements
 for each row execute function public.business_module_entitlement_audit_trg();
revoke all on function public.business_module_entitlement_audit_trg() from public,anon,authenticated;
