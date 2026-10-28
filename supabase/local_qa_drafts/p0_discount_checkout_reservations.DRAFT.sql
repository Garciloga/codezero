-- GARCILOGA P0 DRAFT ONLY — DO NOT APPLY TO QA OR PRODUCTION.
-- Depends on supabase/local_qa_drafts/p0_commercial_tickets.DRAFT.sql.
-- A private capacity reservation is NOT a Stripe charge or completed redemption.
-- No checkout or webhook integration is enabled by this draft.
begin;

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
-- There is intentionally NO capture function; only a verified Stripe webhook
-- may eventually write captured status after separately reviewed integration.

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
   least(present_time+interval '15 minutes',coalesce(g.expires_at,'infinity'::timestamptz)),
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

-- No live Stripe key, checkout mutation, webhook, or remote migration.
commit;
