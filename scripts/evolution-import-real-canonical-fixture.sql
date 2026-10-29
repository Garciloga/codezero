-- DISPOSABLE POSTGRES ONLY. Synthetic prerequisite schema for loading
-- EXACT checked-in canonical import migration, not a replacement importer.
-- Database must be empty, localhost, with a disposal-only name.
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema codezero_private;
-- Minimal prerequisite ONLY: the real published catalog is defined by
-- 20261009051500_position_programs.sql. This fixture does not claim to load
-- that full learning migration or award credentials.
create table codezero_private.position_programs(position_key text primary key);
insert into codezero_private.position_programs(position_key)
 values('customer_success'),('account_manager');

create function auth.uid() returns uuid language sql stable set search_path='' as
$$select nullif(pg_catalog.current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated,service_role;
grant execute on function auth.uid() to authenticated,service_role;

create table auth.users(
 id uuid primary key,
 email text not null unique,
 email_confirmed_at timestamptz
);
create table public.profiles(
 id uuid primary key references auth.users(id),
 status text not null,
 role text not null
);
create table public.organizations(
 id uuid primary key,
 name text not null,
 active boolean not null
);
create table public.organization_memberships(
 organization_id uuid not null references public.organizations(id),
 user_id uuid not null references public.profiles(id),
 role text not null,
 active boolean not null,
 primary key(organization_id,user_id)
);
create table public.organization_teams(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 name text not null,
 unique(organization_id,id),
 unique(organization_id,name)
);
create table public.organization_team_grants(
 organization_id uuid not null,
 team_id uuid not null,
 user_id uuid not null,
 can_invite boolean not null default false
);
create table public.organization_contracts(
 organization_id uuid primary key references public.organizations(id),
 reference text not null unique,
 seat_limit integer not null check(seat_limit between 1 and 100000),
 plan_name text not null,
 valid_until timestamptz not null,
 active boolean not null,
 recorded_by uuid not null references auth.users(id),
 updated_at timestamptz not null default now()
);
create table public.organization_invitations(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 email text not null,
 role text not null,
 reports_to uuid,
 team_id uuid,
 accepted_at timestamptz,
 revoked_at timestamptz,
 expires_at timestamptz not null,
 job_title text,
 invited_name text
);
create table public.organization_audit_log(
 id bigint generated always as identity primary key,
 organization_id uuid not null references public.organizations(id),
 actor_id uuid not null references auth.users(id),
 action text not null,
 metadata jsonb not null default '{}'::jsonb
);

-- Only SYNTHETIC accounts/organizations, not real person records.
insert into auth.users(id,email,email_confirmed_at) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','owner@example.test',now()),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','admin@example.test',now()),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','staff@example.test',now()),
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','other@example.test',now());
insert into public.profiles(id,status,role)
 select id,'active','user' from auth.users;
insert into public.organizations(id,name,active) values
 ('11111111-1111-4111-8111-111111111111','Synthetic Org A',true),
 ('22222222-2222-4222-8222-222222222222','Synthetic Org B',true);
insert into public.organization_memberships(organization_id,user_id,role,active) values
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','owner',true),
 ('11111111-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','admin',true),
 ('11111111-1111-4111-8111-111111111111','cccccccc-cccc-4ccc-8ccc-cccccccccccc','manager',true),
 ('22222222-2222-4222-8222-222222222222','dddddddd-dddd-4ddd-8ddd-dddddddddddd','owner',true);
insert into public.organization_teams(organization_id,name) values
 ('11111111-1111-4111-8111-111111111111','SALES'),
 ('11111111-1111-4111-8111-111111111111','SUPPORT');
insert into public.organization_contracts(
 organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by
) values (
 '11111111-1111-4111-8111-111111111111','evolution-real-migration-test',4,'pro',
 now()+interval '1 month',true,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
commit;
