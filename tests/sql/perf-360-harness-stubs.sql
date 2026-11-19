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
