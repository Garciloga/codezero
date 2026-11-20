-- Minimal Supabase platform objects so the FULL repo migration history replays in a throwaway Postgres.
create extension if not exists pgcrypto; create extension if not exists "uuid-ossp"; create extension if not exists citext; create extension if not exists pg_trgm;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
do $$ begin create role authenticator noinherit; exception when duplicate_object then null; end $$;
do $$ begin create role supabase_admin; exception when duplicate_object then null; end $$;
do $$ begin create role postgres_fdw_user; exception when duplicate_object then null; end $$;
grant anon, authenticated, service_role to authenticator;
create schema if not exists extensions; create schema if not exists auth; create schema if not exists storage;
create schema if not exists cron; create schema if not exists net; create schema if not exists vault; create schema if not exists realtime;
grant usage on schema public, auth, storage, extensions to anon, authenticated, service_role;
create table auth.users(id uuid primary key default gen_random_uuid(), instance_id uuid, aud text, role text, email text, encrypted_password text,
 email_confirmed_at timestamptz, last_sign_in_at timestamptz, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}',
 is_super_admin boolean, created_at timestamptz default now(), updated_at timestamptz default now(), phone text, confirmed_at timestamptz,
 banned_until timestamptz, deleted_at timestamptz, is_anonymous boolean default false, is_sso_user boolean default false);
create table auth.sessions(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, created_at timestamptz default now(), updated_at timestamptz, not_after timestamptz);
create table auth.refresh_tokens(id bigserial primary key, user_id text, session_id uuid, token text, revoked boolean, created_at timestamptz default now());
create table auth.audit_log_entries(id uuid primary key default gen_random_uuid(), payload json, created_at timestamptz default now(), ip_address text);
create table auth.identities(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, provider text, identity_data jsonb, email text);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(coalesce(current_setting('request.jwt.claim.sub',true),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')),'')::uuid $$;
create or replace function auth.role() returns text language sql stable as $$ select coalesce(current_setting('request.jwt.claim.role',true),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role')) $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
create or replace function auth.email() returns text language sql stable as $$ select auth.jwt()->>'email' $$;
create table storage.buckets(id text primary key, name text not null unique, owner uuid, public boolean default false, file_size_limit bigint,
 allowed_mime_types text[], avif_autodetection boolean default false, created_at timestamptz default now(), updated_at timestamptz default now(), type text);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid, owner_id text,
 metadata jsonb, user_metadata jsonb, path_tokens text[] generated always as (string_to_array(name,'/')) stored, version text,
 created_at timestamptz default now(), updated_at timestamptz default now(), last_accessed_at timestamptz default now());
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
create or replace function storage.filename(name text) returns text language sql immutable as $$ select (string_to_array(name,'/'))[array_length(string_to_array(name,'/'),1)] $$;
create or replace function storage.extension(name text) returns text language sql immutable as $$ select reverse(split_part(reverse(name),'.',1)) $$;
create table cron.job(jobid bigserial primary key, schedule text, command text, jobname text unique, active boolean default true, username text default current_user);
create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint language plpgsql as $$
declare v bigint; begin insert into cron.job(jobname,schedule,command) values(job_name,schedule,command)
 on conflict(jobname) do update set schedule=excluded.schedule,command=excluded.command returning jobid into v; return v; end $$;
create or replace function cron.unschedule(job_name text) returns boolean language plpgsql as $$ begin delete from cron.job where jobname=job_name; return found; end $$;
create or replace function cron.unschedule(job_id bigint) returns boolean language plpgsql as $$ begin delete from cron.job where jobid=job_id; return found; end $$;
create table net._http_response(id bigint primary key, status_code int, content text, created timestamptz default now(), error_msg text, timed_out boolean);
create or replace function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ select 1::bigint $$;
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ select 1::bigint $$;
create table vault.secrets(id uuid primary key default gen_random_uuid(), name text unique, description text, secret text, created_at timestamptz default now());
create view vault.decrypted_secrets as select id, name, description, secret, secret as decrypted_secret, created_at from vault.secrets;
create or replace function vault.create_secret(new_secret text, new_name text default null, new_description text default '') returns uuid language sql as
 $$ insert into vault.secrets(name,description,secret) values(new_name,new_description,new_secret) returning id $$;
create publication supabase_realtime;
