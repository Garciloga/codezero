-- DRAFT — Bloque 3, Frente 5 (kits/recetas). No aplicar en producción.
-- Timestamp provisional: regenerar con `supabase migration new inventory_360_kits`
-- en integración. QA-only candidate; all access stays closed; no production grants.
-- Los kits NO llevan precios ni costos: solo cantidades y unidades. Si un diseño
-- futuro necesita un campo de costo, se añade como dato configurable sin valores.
begin;
create table public.inventory_kits (
 organization_id uuid not null references public.organizations(id),
 id uuid not null default gen_random_uuid(),
 name text not null check(length(btrim(name)) between 1 and 160),
 description text check(description is null or length(description)<=500),
 status text not null default 'draft' check(status in ('draft','active','archived')),
 current_version integer not null default 0 check(current_version>=0),
 created_by uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,id),
 foreign key(organization_id,created_by) references public.organization_memberships(organization_id,user_id)
);
create table public.inventory_kit_versions (
 organization_id uuid not null,
 kit_id uuid not null,
 version integer not null check(version>=1),
 status text not null default 'draft' check(status in ('draft','active','archived')),
 output_product_id uuid,
 output_quantity bigint check(output_quantity is null or output_quantity>0),
 output_unit_scale smallint not null default 0 check(output_unit_scale between 0 and 6),
 created_by uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,kit_id,version),
 foreign key(organization_id,kit_id) references public.inventory_kits(organization_id,id),
 foreign key(organization_id,output_product_id) references public.inventory_products(organization_id,id),
 foreign key(organization_id,created_by) references public.organization_memberships(organization_id,user_id),
 check((output_product_id is null)=(output_quantity is null))
);
create table public.inventory_kit_lines (
 organization_id uuid not null,
 kit_id uuid not null,
 version integer not null check(version>=1),
 product_id uuid not null,
 quantity bigint not null check(quantity>0),
 unit text not null check(length(btrim(unit)) between 1 and 32),
 unit_scale smallint not null default 0 check(unit_scale between 0 and 6),
 primary key(organization_id,kit_id,version,product_id),
 foreign key(organization_id,kit_id,version) references public.inventory_kit_versions(organization_id,kit_id,version),
 foreign key(organization_id,product_id) references public.inventory_products(organization_id,id)
);
-- A production consumes its components in one transaction; reversal appends
-- compensating events, it never deletes history. status produced -> reversed only.
create table public.inventory_kit_productions (
 organization_id uuid not null,
 id uuid not null default gen_random_uuid(),
 kit_id uuid not null,
 version integer not null check(version>=1),
 location_id uuid not null,
 quantity bigint not null check(quantity>0),
 status text not null default 'produced' check(status in ('produced','reversed')),
 actor_id uuid not null,
 reason text not null check(length(btrim(reason))>0),
 reversal_reason text,
 reversal_event_id uuid,
 created_at timestamptz not null default clock_timestamp(),
 reversed_at timestamptz,
 primary key(organization_id,id),
 foreign key(organization_id,kit_id,version) references public.inventory_kit_versions(organization_id,kit_id,version),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,actor_id) references public.organization_memberships(organization_id,user_id),
 check((status='reversed')=(reversal_reason is not null)),
 check((status='reversed')=(reversed_at is not null))
);
create index inventory_kit_productions_kit_idx on public.inventory_kit_productions(organization_id,kit_id,created_at,id);
create index inventory_kit_lines_product_idx on public.inventory_kit_lines(organization_id,product_id);
-- Versions and their lines are immutable: a change is a new version row.
-- Reuse the append-only guard from the closed ledger (20261124143309).
create trigger inventory_kit_versions_immutable before update or delete on public.inventory_kit_versions for each row execute function codezero_private.inventory_reject_history_change();
create trigger inventory_kit_versions_no_truncate before truncate on public.inventory_kit_versions for each statement execute function codezero_private.inventory_reject_history_change();
create trigger inventory_kit_lines_immutable before update or delete on public.inventory_kit_lines for each row execute function codezero_private.inventory_reject_history_change();
create trigger inventory_kit_lines_no_truncate before truncate on public.inventory_kit_lines for each statement execute function codezero_private.inventory_reject_history_change();
do $$
declare t text;
begin
 foreach t in array array['inventory_kits','inventory_kit_versions','inventory_kit_lines','inventory_kit_productions'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public, anon, authenticated, service_role',t);
 end loop;
end $$;
commit;
