-- Garciloga P0 · Pendiente 13 · Descuentos comerciales individuales y empresariales.
-- INCREMENTAL migration. Idempotent (if not exists / create or replace); safe on a
-- database that already received the local QA drafts and on a fresh install.
-- Does not touch prices, subscriptions or customer data. Not applied remotely by this PR.
-- Promotes supabase/local_qa_drafts/p0_commercial_tickets.DRAFT.sql (discount part only;
-- the ticket snapshot already ships in 20261028090238) and
-- p0_discount_checkout_reservations.DRAFT.sql, and adds verified-webhook capture.
-- Rollback: supabase/manual/20261030120000_p0_commercial_discounts.rollback.sql
begin;

create table if not exists public.p0_discount_grants (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('user','team')),
  target_user_id uuid null references auth.users(id),
  organization_id uuid null references public.organizations(id),
  plan_name text not null check (plan_name in ('starter','pro')),
  percent_off smallint not null check (percent_off between 5 and 80 and percent_off % 5 = 0),
  stripe_coupon_id text not null check (length(stripe_coupon_id) between 3 and 128),
  starts_at timestamptz not null,
  expires_at timestamptz null,
  active boolean not null default false,
  redemptions integer not null default 0 check (redemptions >= 0),
  max_redemptions integer null check (max_redemptions > 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint p0_one_recipient check (
    (scope = 'user' and target_user_id is not null and organization_id is null) or
    (scope = 'team' and target_user_id is null and organization_id is not null)
  ),
  constraint p0_window check (expires_at is null or expires_at > starts_at),
  constraint p0_redemption_count check (max_redemptions is null or redemptions <= max_redemptions)
);
alter table public.p0_discount_grants enable row level security;
revoke all on table public.p0_discount_grants from anon, authenticated;
grant select, insert, update on table public.p0_discount_grants to service_role;
create index if not exists p0_discount_user_idx on public.p0_discount_grants (target_user_id, plan_name, starts_at) where active;
create index if not exists p0_discount_team_idx on public.p0_discount_grants (organization_id, plan_name, starts_at) where active;
-- Intentional zero user-facing policies: owner-only trusted service adapter (not implemented).
-- Before release: verify organization existence and owner authority, audited grants,
-- Private owner actions are atomic (insert/revoke plus audit in one transaction).
create table if not exists public.p0_discount_grant_events (
  id bigint generated always as identity primary key,
  grant_id uuid not null references public.p0_discount_grants(id),
  actor_id uuid not null references auth.users(id),
  action text not null check(action in ('created','revoked')),
  happened_at timestamptz not null default now()
);
alter table public.p0_discount_grant_events enable row level security;
revoke all on table public.p0_discount_grant_events from anon, authenticated;
grant select, insert on table public.p0_discount_grant_events to service_role;
grant usage, select on sequence public.p0_discount_grant_events_id_seq to service_role;
-- Incremental: databases that ran the draft have the narrower check; widen it in place.
alter table public.p0_discount_grant_events drop constraint if exists p0_discount_grant_events_action_check;
alter table public.p0_discount_grant_events add constraint p0_discount_grant_events_action_check
  check(action in ('created','revoked','captured'));
alter table public.p0_discount_grant_events add column if not exists reservation_id uuid null;
alter table public.p0_discount_grant_events alter column actor_id drop not null;

create or replace function public.p0_discount_grant_create(
 p_actor uuid,p_grant_id uuid,p_scope text,p_user uuid,p_organization uuid,p_plan text,
 p_percent integer,p_coupon text,p_start timestamptz,p_end timestamptz,p_max integer
) returns uuid
language plpgsql security invoker set search_path=''
as $$
declare changed integer;
begin
 if not exists (select 1 from public.profiles p where p.id=p_actor and p.role='owner' and p.status='active' and p.deleted_at is null)
 then raise exception 'OWNER_REQUIRED' using errcode='P0001'; end if;
 if p_grant_id is null or p_actor is null or (p_scope is null or p_scope not in ('user','team')) or (p_plan is null or p_plan not in ('starter','pro'))
   or p_percent is null or p_percent not between 5 and 80 or p_percent % 5 <> 0
   or p_coupon is null or length(p_coupon) not between 3 and 128
   or p_start is null or (p_end is not null and (p_end<=p_start or p_end<=clock_timestamp()))
   or (p_max is not null and p_max not between 1 and 10000)
 then raise exception 'INVALID_GRANT' using errcode='22023'; end if;
 if p_scope='user' then
  if p_user is null or p_organization is not null or not exists(
   select 1 from public.profiles where id=p_user and status='active' and deleted_at is null)
  then raise exception 'INVALID_USER' using errcode='22023'; end if;
 else
  if p_user is not null or p_organization is null or not exists(
   select 1 from public.organizations o join public.organization_memberships m on m.organization_id=o.id
   where o.id=p_organization and o.active=true and m.active=true)
  then raise exception 'INVALID_TEAM' using errcode='22023'; end if;
 end if;
 insert into public.p0_discount_grants
 (id,scope,target_user_id,organization_id,plan_name,percent_off,stripe_coupon_id,
 starts_at,expires_at,active,max_redemptions,created_by)
 values (p_grant_id,p_scope,p_user,p_organization,p_plan,p_percent,p_coupon,p_start,p_end,true,p_max,p_actor)
 on conflict (id) do nothing;
 get diagnostics changed = row_count;
 if changed=0 then
   if not exists(select 1 from public.p0_discount_grants g
    where g.id=p_grant_id and g.active=true and g.created_by=p_actor and g.scope=p_scope
     and g.target_user_id is not distinct from p_user
     and g.organization_id is not distinct from p_organization
     and g.plan_name=p_plan and g.percent_off=p_percent and g.stripe_coupon_id=p_coupon
     and g.starts_at=p_start and g.expires_at is not distinct from p_end
     and g.max_redemptions is not distinct from p_max)
   then raise exception 'IDEMPOTENCY_PAYLOAD_CONFLICT_OR_REVOKED' using errcode='23505'; end if;
   return p_grant_id;
 end if;
 insert into public.p0_discount_grant_events(grant_id,actor_id,action)
 values (p_grant_id,p_actor,'created');
 return p_grant_id;
end;
$$;
revoke all on function public.p0_discount_grant_create(uuid,uuid,text,uuid,uuid,text,integer,text,timestamptz,timestamptz,integer) from public, anon, authenticated;
grant execute on function public.p0_discount_grant_create(uuid,uuid,text,uuid,uuid,text,integer,text,timestamptz,timestamptz,integer) to service_role;

create or replace function public.p0_discount_grant_revoke(p_actor uuid,p_grant_id uuid)
returns boolean
language plpgsql security invoker set search_path=''
as $$
declare changed integer;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active' and deleted_at is null)
 then raise exception 'OWNER_REQUIRED' using errcode='P0001'; end if;
 update public.p0_discount_grants set active=false,updated_at=now()
 where id=p_grant_id and active=true;
 get diagnostics changed = row_count;
 if changed=0 then
   if exists(select 1 from public.p0_discount_grants where id=p_grant_id and active=false) then return true; end if;
   raise exception 'GRANT_NOT_FOUND' using errcode='22023';
 end if;
 insert into public.p0_discount_grant_events(grant_id,actor_id,action)
 values (p_grant_id,p_actor,'revoked');
 return true;
end;
$$;
revoke all on function public.p0_discount_grant_revoke(uuid,uuid) from public, anon, authenticated;
grant execute on function public.p0_discount_grant_revoke(uuid,uuid) to service_role;

create table if not exists public.p0_discount_checkout_reservations (
 id uuid primary key default gen_random_uuid(),
 checkout_request_id uuid not null unique,
 grant_id uuid not null references public.p0_discount_grants(id),
 user_id uuid not null references auth.users(id),
 plan_name text not null check (plan_name in ('starter','pro')),
 status text not null default 'reserved'
  check (status in ('reserved','released','captured')),
 created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 updated_at timestamptz not null default clock_timestamp(),
 constraint p0_checkout_reservation_window check (expires_at > created_at)
);
alter table public.p0_discount_checkout_reservations enable row level security;
revoke all on table public.p0_discount_checkout_reservations from public, anon, authenticated;
grant select,insert,update on public.p0_discount_checkout_reservations to service_role;
create index if not exists p0_discount_reservations_capacity_idx
 on public.p0_discount_checkout_reservations(grant_id,expires_at)
 where status='reserved';

create or replace function public.p0_discount_reserve_checkout(
 p_actor uuid,p_grant_id uuid,p_checkout_request_id uuid,p_plan text
) returns uuid
language plpgsql security invoker set search_path=''
as $p0_reserve$
declare
 g public.p0_discount_grants%rowtype;
 r public.p0_discount_checkout_reservations%rowtype;
 pending_count bigint;
 present_time timestamptz;
begin
 if p_actor is null or p_grant_id is null or p_checkout_request_id is null
    or p_plan is null or p_plan not in ('starter','pro')
 then raise exception 'INVALID_RESERVATION_REQUEST' using errcode='22023'; end if;

 -- All reservations sharing the same grant serialize on this row lock.
 -- Checkout reservation never outlives the discount grant's own expiry.
 -- Recheck grant, membership, expiry and cap after the lock is acquired.
 select * into g from public.p0_discount_grants where id=p_grant_id for update;
 if not found then raise exception 'DISCOUNT_GRANT_NOT_FOUND' using errcode='22023'; end if;
 present_time=clock_timestamp();
 if g.active is distinct from true or g.plan_name<>p_plan
    or g.starts_at>present_time
    or (g.expires_at is not null and g.expires_at<=present_time)
 then raise exception 'DISCOUNT_GRANT_NOT_ELIGIBLE' using errcode='42501'; end if;

 if not exists(select 1 from public.profiles p
               where p.id=p_actor and p.status='active' and p.deleted_at is null)
 then raise exception 'DISCOUNT_CUSTOMER_INACTIVE' using errcode='42501'; end if;
 if g.scope='user' then
  if g.target_user_id is distinct from p_actor
  then raise exception 'DISCOUNT_NOT_ASSIGNED_TO_USER' using errcode='42501'; end if;
 elsif g.scope='team' then
  if not exists(
    select 1 from public.organization_memberships m
      join public.organizations o on o.id=m.organization_id
     where m.organization_id=g.organization_id
       and m.user_id=p_actor and m.active=true and o.active=true
  ) then raise exception 'DISCOUNT_TEAM_MEMBERSHIP_REQUIRED' using errcode='42501'; end if;
 else
  raise exception 'DISCOUNT_SCOPE_INVALID' using errcode='42501';
 end if;

 select * into r from public.p0_discount_checkout_reservations
  where checkout_request_id=p_checkout_request_id;
 if found then
  if r.grant_id=p_grant_id and r.user_id=p_actor and r.plan_name=p_plan
     and r.status='reserved' and r.expires_at>present_time
  then return r.id; end if;
  raise exception 'DISCOUNT_CHECKOUT_REQUEST_CONFLICT' using errcode='23505';
 end if;

 select count(*) into pending_count from public.p0_discount_checkout_reservations
  where grant_id=p_grant_id and status='reserved' and expires_at>present_time;
 if g.max_redemptions is not null
    and (g.redemptions + pending_count)>=g.max_redemptions
 then raise exception 'DISCOUNT_CAPACITY_EXHAUSTED' using errcode='23514'; end if;

 insert into public.p0_discount_checkout_reservations
  (checkout_request_id,grant_id,user_id,plan_name,created_at,expires_at,updated_at)
 values
  (p_checkout_request_id,p_grant_id,p_actor,p_plan,
   present_time,
   least(present_time+interval '35 minutes',coalesce(g.expires_at,'infinity'::timestamptz)),
   present_time)
 returning id into r.id;
 return r.id;
end;
$p0_reserve$;
revoke all on function public.p0_discount_reserve_checkout(uuid,uuid,uuid,text)
 from public, anon, authenticated;
grant execute on function public.p0_discount_reserve_checkout(uuid,uuid,uuid,text)
 to service_role;

create or replace function public.p0_discount_release_checkout(
 p_actor uuid,p_checkout_request_id uuid
) returns boolean
language plpgsql security invoker set search_path=''
as $p0_release$
declare
 known public.p0_discount_checkout_reservations%rowtype;
 locked public.p0_discount_checkout_reservations%rowtype;
begin
 if p_actor is null or p_checkout_request_id is null
 then raise exception 'INVALID_RESERVATION_REQUEST' using errcode='22023'; end if;
 select * into known from public.p0_discount_checkout_reservations
  where checkout_request_id=p_checkout_request_id;
 if not found or known.user_id is distinct from p_actor
 then raise exception 'DISCOUNT_RESERVATION_NOT_FOUND' using errcode='42501'; end if;

 -- Consistent lock ordering: grant first, then reservation.
 perform 1 from public.p0_discount_grants where id=known.grant_id for update;
 select * into locked from public.p0_discount_checkout_reservations
  where checkout_request_id=p_checkout_request_id for update;
 if not found or locked.user_id is distinct from p_actor
 then raise exception 'DISCOUNT_RESERVATION_NOT_FOUND' using errcode='42501'; end if;
 if locked.status='captured'
 then raise exception 'CAPTURED_DISCOUNT_CANNOT_BE_RELEASED' using errcode='42501'; end if;
 if locked.status='released' then return true; end if;
 update public.p0_discount_checkout_reservations set status='released',
  updated_at=clock_timestamp() where id=locked.id;
 return true;
end;
$p0_release$;
revoke all on function public.p0_discount_release_checkout(uuid,uuid)
 from public, anon, authenticated;
grant execute on function public.p0_discount_release_checkout(uuid,uuid)
 to service_role;

-- Capture: only the verified Stripe webhook (service role) records a redemption.
alter table public.p0_discount_checkout_reservations
  add column if not exists stripe_checkout_session_id text null;
create unique index if not exists p0_discount_reservations_session_uidx
  on public.p0_discount_checkout_reservations(stripe_checkout_session_id)
  where stripe_checkout_session_id is not null;
-- A person can redeem a given grant once, even across concurrent checkouts.
create unique index if not exists p0_discount_reservations_single_use_uidx
  on public.p0_discount_checkout_reservations(grant_id,user_id)
  where status='captured';

create or replace function public.p0_discount_capture_checkout(
 p_reservation_id uuid,p_user uuid,p_checkout_session_id text
) returns boolean
language plpgsql security invoker set search_path=''
as $p0_capture$
declare
 known public.p0_discount_checkout_reservations%rowtype;
 locked public.p0_discount_checkout_reservations%rowtype;
begin
 if p_reservation_id is null or p_user is null or p_checkout_session_id is null
    or p_checkout_session_id !~ '^cs_(test|live)_[A-Za-z0-9]{8,200}$'
 then raise exception 'INVALID_CAPTURE_REQUEST' using errcode='22023'; end if;
 select * into known from public.p0_discount_checkout_reservations where id=p_reservation_id;
 if not found or known.user_id is distinct from p_user
 then raise exception 'DISCOUNT_RESERVATION_NOT_FOUND' using errcode='42501'; end if;
 -- Same lock order as reserve/release: grant first, then reservation.
 perform 1 from public.p0_discount_grants where id=known.grant_id for update;
 select * into locked from public.p0_discount_checkout_reservations where id=p_reservation_id for update;
 if locked.status='captured' then
  if locked.stripe_checkout_session_id=p_checkout_session_id then return true; end if;
  raise exception 'DISCOUNT_ALREADY_CAPTURED' using errcode='23505';
 end if;
 -- A paid Stripe session already applied the coupon; record the fact even if the
 -- private 35-minute hold lapsed, so history matches what Stripe charged.
 update public.p0_discount_checkout_reservations
    set status='captured',stripe_checkout_session_id=p_checkout_session_id,updated_at=clock_timestamp()
  where id=locked.id;
 update public.p0_discount_grants set redemptions=redemptions+1,updated_at=now()
  where id=locked.grant_id and (max_redemptions is null or redemptions<max_redemptions);
 insert into public.p0_discount_grant_events(grant_id,actor_id,action,reservation_id)
 values (locked.grant_id,p_user,'captured',locked.id);
 return true;
end;
$p0_capture$;
revoke all on function public.p0_discount_capture_checkout(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.p0_discount_capture_checkout(uuid,uuid,text) to service_role;

commit;
