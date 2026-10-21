create extension if not exists pgcrypto;
create extension if not exists "uuid-ossp";
do $$ begin
 create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
 create role authenticator noinherit login; create role supabase_admin superuser; create role dashboard_user;
exception when duplicate_object then null; end $$;
grant anon, authenticated, service_role to authenticator;
create schema if not exists auth; create schema if not exists extensions; create schema if not exists storage;
grant usage on schema auth, extensions, storage, public to anon, authenticated, service_role;
create table if not exists auth.users(
 id uuid primary key default gen_random_uuid(), instance_id uuid, aud text, role text, email text unique,
 encrypted_password text, email_confirmed_at timestamptz, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}',
 created_at timestamptz default now(), updated_at timestamptz default now(), last_sign_in_at timestamptz, phone text, deleted_at timestamptz, is_anonymous boolean default false);
create or replace function auth.uid() returns uuid language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'))::uuid $$;
create or replace function auth.role() returns text language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role')) $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
grant execute on all functions in schema auth to anon, authenticated, service_role;
create table if not exists storage.buckets(id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now(), updated_at timestamptz default now(), owner uuid);
create table if not exists storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid, metadata jsonb, created_at timestamptz default now(), updated_at timestamptz default now());
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
grant all on storage.objects, storage.buckets to service_role; grant select,insert,update,delete on storage.objects to authenticated;
-- pg_cron is unavailable locally: scheduled jobs are recorded, not executed.
create schema if not exists cron;
create table if not exists cron.job(jobname text primary key, schedule text, command text);
create or replace function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job values(n,s,c) on conflict(jobname) do update set schedule=excluded.schedule, command=excluded.command; select 1::bigint $$;
create or replace function cron.unschedule(n text) returns boolean language sql as $$ delete from cron.job where jobname=n; select true $$;
-- Supabase default privileges: RLS and later REVOKEs in the migrations do the restricting.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
grant all on schema public to anon, authenticated, service_role;
