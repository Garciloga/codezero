-- Minimal stubs of Supabase + prior perf schema so perf migrations run in a throwaway Postgres.
create extension if not exists pgcrypto;
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
create schema if not exists auth; create schema if not exists codezero_private;
create or replace function auth.uid() returns uuid language sql stable as
 $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create table public.organizations(id uuid primary key default gen_random_uuid());
create table public.organization_memberships(organization_id uuid references public.organizations(id),
 user_id uuid, active boolean default true, is_admin boolean default false, has_perf_seat boolean default true,
 display_name text, primary key(organization_id,user_id));
create function codezero_private.perf_is_org_admin(p_org uuid) returns boolean language sql stable as
 $$ select exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=auth.uid() and is_admin) $$;
create function codezero_private.perf_active_member(p_org uuid) returns boolean language sql stable as
 $$ select exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=auth.uid() and active) $$;
create function codezero_private.org_module_access(p_org uuid,p_user uuid,p_mod text) returns boolean language sql stable as
 $$ select exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_user and active and has_perf_seat) $$;
create table public.perf_review_cycles(id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id), name text not null, starts_on date not null,
 ends_on date not null, state text not null default 'draft', includes_peers boolean not null default true,
 created_by uuid not null, unique(organization_id,id));
create table public.perf_reviews(id uuid primary key default gen_random_uuid(), organization_id uuid not null,
 cycle_id uuid not null references public.perf_review_cycles(id), subject_id uuid not null, reviewer_id uuid not null,
 kind text not null);
alter table public.perf_reviews add column state text not null default 'submitted';
create table public.perf_review_scores(review_id uuid references public.perf_reviews(id), competency_key text not null,
 weight text not null default 'core', required_level numeric not null default 3, score int);
create function codezero_private.perf_is_leader(p_org uuid, p_target uuid) returns boolean language sql stable as
 $$ select codezero_private.perf_is_org_admin(p_org) $$;
-- Screening extras
alter table public.organizations add column name text default 'Empresa QA';
alter table public.organization_memberships add column role text default 'member', add column has_screening_seat boolean default false;
create table public.commercial_modules(key text primary key, product text, kind text, flow text, seat_based boolean,
 entitlement_keys text[], active boolean default true, catalog_version text);
create function codezero_private.departure_access_allowed(p_org uuid) returns boolean language sql stable as $$ select true $$;
create or replace function codezero_private.org_module_access(p_org uuid,p_user uuid,p_mod text) returns boolean language sql stable as
 $$ select exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_user and active
    and case p_mod when 'screening_background' then has_screening_seat else has_perf_seat end) $$;
-- Enterprise live license stubs (only columns used by the 360 reconcile trigger)
create table public.enterprise_live_order_intents(id uuid primary key default gen_random_uuid(), organization_id uuid not null, sku_key text not null);
create table public.enterprise_live_license_grants(organization_id uuid not null, order_id uuid not null references public.enterprise_live_order_intents(id),
 entitlement_key text not null, status text not null, paid_until timestamptz not null, primary key(order_id,entitlement_key));
