-- Explicit per-offer authorization mapping. No automatic or default mappings.
begin;
create table public.custom_commercial_offer_module_mappings (
 offer_id uuid not null references public.custom_commercial_offer_certifications(offer_id),
 module_key text not null check(module_key ~ '^[a-z][a-z0-9_]{1,62}$'),
 certification_version text not null check(length(btrim(certification_version)) between 1 and 100),
 mapping_kind text not null check(mapping_kind in ('structural','entitlement')),
 catalog_key text references public.commercial_modules(key),
 entitlement_keys text[] not null default '{}',
 primary key(offer_id,module_key),
 unique(offer_id,catalog_key),
 check((mapping_kind='structural' and catalog_key is null and cardinality(entitlement_keys)=0) or
       (mapping_kind='entitlement' and catalog_key is not null and cardinality(entitlement_keys)>0))
);
alter table public.custom_commercial_offer_module_mappings enable row level security;
revoke all on public.custom_commercial_offer_module_mappings from public,anon,authenticated;
grant select on public.custom_commercial_offer_module_mappings to service_role;
-- No rows are seeded; certification must reconcile actual backend rights and
-- legacy grants, not simply copy the public commercial module labels.
commit;
