-- Disposable PostgreSQL fixture only. The complete existing academic migration
-- is loaded afterwards; this is not a Supabase Auth installation/certification.
create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema codezero_private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.profiles(id uuid primary key,status text not null,role text not null,full_name text,plan_name text);
create table public.organizations(id uuid primary key,active boolean not null default true);
create table public.organization_memberships(organization_id uuid,user_id uuid,active boolean,role text,display_name text,primary key(organization_id,user_id));
create table public.learning_assignments(organization_id uuid,user_id uuid,activity_key text,activity_type text constraint learning_assignments_activity_type_check check(activity_type in ('lesson','exam','project')),activity_id bigint,title text,competency text,primary key(organization_id,user_id,activity_key));
create table public.learning_evidence(organization_id uuid,user_id uuid,activity_key text,completed boolean,score integer,observed_at timestamptz default now(),primary key(organization_id,user_id,activity_key));
create table codezero_private.organization_access(organization_id uuid,viewer_id uuid,target_id uuid);
create table public.organization_audit_log(organization_id uuid,actor_id uuid,target_id uuid,action text,metadata jsonb);
insert into public.profiles(id,status,role) values('11111111-1111-4111-8111-111111111111','active','learner'),('22222222-2222-4222-8222-222222222222','active','admin');
insert into auth.users(id) select id from public.profiles;
insert into auth.sessions values('66666666-6666-4666-8666-666666666666','11111111-1111-4111-8111-111111111111',null),('88888888-8888-4888-8888-888888888888','22222222-2222-4222-8222-222222222222',null),('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222',null);
grant usage on schema auth,codezero_private to authenticated,service_role;
grant select on codezero_private.organization_access to authenticated;
grant all on all tables in schema public,codezero_private to service_role;
