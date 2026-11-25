-- Inventory 360: additive, closed-by-default foundation.
-- No feature activation, entitlement grants, or browser access.
begin;
create table public.inventory_locations (
 organization_id uuid not null references public.organizations(id),
 id uuid not null default gen_random_uuid(),
 branch_id uuid not null,
 parent_id uuid,
 code text not null check (length(btrim(code)) between 1 and 60),
 name text not null check (length(btrim(name)) between 1 and 160),
 kind text not null check (kind in ('warehouse','office','store_floor','zone','shelf')),
 responsible_user_id uuid, deputy_user_id uuid,
 contact_email text, contact_phone text,
 active boolean not null default true,
 primary key (organization_id,id), unique(organization_id,code),
 unique(organization_id,branch_id,id),
 foreign key (organization_id,branch_id) references public.tt_branches(organization_id,id),
 foreign key (organization_id,branch_id,parent_id) references public.inventory_locations(organization_id,branch_id,id),
 foreign key (organization_id,responsible_user_id) references public.organization_memberships(organization_id,user_id),
 foreign key (organization_id,deputy_user_id) references public.organization_memberships(organization_id,user_id),
 check (parent_id is null or parent_id<>id),
 check (deputy_user_id is null or deputy_user_id is distinct from responsible_user_id)
);
create table public.inventory_categories (
 organization_id uuid not null references public.organizations(id),
 id uuid not null default gen_random_uuid(),
 scope text not null check(scope in ('assets','operations')),
 name text not null check(length(btrim(name)) between 1 and 120),
 active boolean not null default true,
 primary key (organization_id,id),unique(organization_id,scope,id),unique(organization_id,scope,name)
);
create table public.inventory_suppliers (
 organization_id uuid not null references public.organizations(id),
 id uuid not null default gen_random_uuid(),
 name text not null check(length(btrim(name)) between 1 and 160),
 tax_reference text, payment_terms text, lead_days integer check(lead_days>=0),
 active boolean not null default true,
 primary key(organization_id,id)
);
create table public.inventory_supplier_contacts (
 organization_id uuid not null, id uuid not null default gen_random_uuid(),
 supplier_id uuid not null, name text not null check(length(btrim(name)) between 1 and 160),
 email text, phone text, position text, is_primary boolean not null default false,
 primary key(organization_id,id),
 foreign key(organization_id,supplier_id) references public.inventory_suppliers(organization_id,id)
);
create unique index inventory_supplier_primary_contact on public.inventory_supplier_contacts(organization_id,supplier_id) where is_primary;
create table public.inventory_assets (
 organization_id uuid not null references public.organizations(id),
 id uuid not null default gen_random_uuid(), tag text not null check(length(btrim(tag)) between 1 and 100),
 name text not null check(length(btrim(name)) between 1 and 160),
 category_id uuid not null, scope text generated always as ('assets'::text) stored,
 manufacturer text, model text, serial text, supplier_id uuid,
 acquired_on date, warranty_until date, cost_minor bigint check(cost_minor>=0),
 currency text check(currency ~ '^[A-Z]{3}$'), notes text,
 primary key(organization_id,id),
 foreign key(organization_id,scope,category_id) references public.inventory_categories(organization_id,scope,id),
 foreign key(organization_id,supplier_id) references public.inventory_suppliers(organization_id,id),
 check((cost_minor is null)=(currency is null)),
 check(serial is null or length(btrim(serial))>0),
 check(serial is null or (manufacturer is not null and length(btrim(manufacturer))>0))
);
create unique index inventory_assets_tag_normalized on public.inventory_assets(organization_id,upper(btrim(tag)));
create unique index inventory_assets_serial_normalized on public.inventory_assets(organization_id,category_id,upper(btrim(manufacturer)),upper(btrim(serial))) where serial is not null;
create table public.inventory_products (
 organization_id uuid not null references public.organizations(id),
 id uuid not null default gen_random_uuid(),
 scope text not null check(scope in ('assets','operations')),
 sku text not null check(length(btrim(sku)) between 1 and 100),
 name text not null check(length(btrim(name)) between 1 and 160),
 category_id uuid not null, barcode text, unit text not null check(length(btrim(unit)) between 1 and 32),
 unit_scale smallint not null default 0 check(unit_scale between 0 and 6),
 tracks_lots boolean not null default false, active boolean not null default true,
 primary key(organization_id,id),
 foreign key(organization_id,scope,category_id) references public.inventory_categories(organization_id,scope,id)
);
create unique index inventory_products_sku_normalized on public.inventory_products(organization_id,upper(btrim(sku)));
create unique index inventory_products_barcode on public.inventory_products(organization_id,barcode) where barcode is not null;
create table public.inventory_product_suppliers (
 organization_id uuid not null, product_id uuid not null, supplier_id uuid not null,
 supplier_sku text, pack_units bigint not null default 1 check(pack_units>0),
 minimum_units bigint not null default 0 check(minimum_units>=0), lead_days integer check(lead_days>=0),
 primary key(organization_id,product_id,supplier_id),
 foreign key(organization_id,product_id) references public.inventory_products(organization_id,id),
 foreign key(organization_id,supplier_id) references public.inventory_suppliers(organization_id,id)
);
create table public.inventory_lots (
 organization_id uuid not null, id uuid not null default gen_random_uuid(), product_id uuid not null,
 lot_code text not null check(length(btrim(lot_code))>0), expires_on date,
 primary key(organization_id,id),unique(organization_id,product_id,id),unique(organization_id,product_id,lot_code),
 foreign key(organization_id,product_id) references public.inventory_products(organization_id,id)
);
create table public.inventory_reorder_policies (
 organization_id uuid not null, product_id uuid not null, location_id uuid not null,
 minimum_units bigint not null default 0 check(minimum_units>=0),
 target_units bigint not null check(target_units>=minimum_units),
 safety_units bigint not null default 0 check(safety_units>=0),
 lead_days integer not null default 0 check(lead_days>=0),
 primary key(organization_id,product_id,location_id),
 foreign key(organization_id,product_id) references public.inventory_products(organization_id,id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id)
);
create table public.inventory_location_grants (
 organization_id uuid not null,user_id uuid not null,location_id uuid not null,
 scope text not null check(scope in ('assets','operations')),
 can_view boolean not null default false,can_operate boolean not null default false,
 can_approve boolean not null default false,can_view_cost boolean not null default false,
 primary key(organization_id,user_id,location_id,scope),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id),
 check(can_view or not(can_operate or can_approve or can_view_cost))
);
-- Fail closed: no authenticated or anonymous access until the capability registry,
-- scoped server authorization, audited writes, and policies are implemented.
do $$
declare t text;
begin
 foreach t in array array['inventory_locations','inventory_categories','inventory_suppliers','inventory_supplier_contacts','inventory_assets','inventory_products','inventory_product_suppliers','inventory_lots','inventory_reorder_policies','inventory_location_grants'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public, anon, authenticated, service_role',t);
 end loop;
end $$;
commit;
