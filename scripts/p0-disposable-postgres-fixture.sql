-- GARCILOGA P0 DISPOSABLE ONLY. Run only in a new, explicitly named
-- garciloga_p0_disposable_* PostgreSQL database on localhost.
-- Synthetic users; no customers, production data, or Stripe API calls.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create schema codezero_private;
grant usage on schema public,auth,codezero_private to authenticated,service_role;
create table auth.users(id uuid primary key);
create table public.profiles(
 id uuid primary key references auth.users(id),
 role text not null,status text not null,plan_name text not null,
 deleted_at timestamptz,learning_position_key text
);
create table public.organizations(id uuid primary key,active boolean not null);
create table public.organization_memberships(
 organization_id uuid references public.organizations(id),
 user_id uuid references auth.users(id),role text not null,
 active boolean not null,learning_position_key text,
 primary key(organization_id,user_id)
);
create table public.learning_job_profiles(position_key text primary key);
create table codezero_private.organization_access(
 organization_id uuid,viewer_id uuid,target_id uuid,
 primary key(organization_id,viewer_id,target_id)
);
create table public.support_tickets(
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 status text not null default 'open'
);
insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003');
insert into public.profiles(id,role,status,plan_name) values
 ('00000000-0000-4000-8000-000000000001','owner','active','pro'),
 ('00000000-0000-4000-8000-000000000002','student','active','starter'),
 ('00000000-0000-4000-8000-000000000003','student','active','starter');
insert into public.organizations(id,active) values
 ('00000000-0000-4000-8000-000000000020',true);
insert into public.organization_memberships(organization_id,user_id,role,active) values
 ('00000000-0000-4000-8000-000000000020',
  '00000000-0000-4000-8000-000000000001','owner',true);
insert into public.learning_job_profiles values('account_manager'),('customer_success');
grant select,insert,update,delete on all tables in schema public to service_role;
grant select on all tables in schema codezero_private to service_role;
grant select on auth.users to service_role;
grant usage,select on all sequences in schema public to service_role;
create function public.set_training_position(p_actor uuid,p_user uuid,p_org uuid,p_position text)
 returns void language plpgsql security invoker as $$begin null;end$$;
grant execute on function public.set_training_position(uuid,uuid,uuid,text) to service_role;
