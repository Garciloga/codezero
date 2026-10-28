-- P0 DRAFT ONLY — do not apply remotely without reconciliation, local SQL tests and explicit approval.
-- NOT a production migration. Supabase Data API grants and RLS have separate protections.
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
-- Stripe coupon once-only, single redemption claim, and webhook event idempotency.

alter table public.support_tickets
  add column if not exists plan_at_creation text;

create or replace function public.p0_capture_ticket_plan_at_creation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    select p.plan_name into new.plan_at_creation
      from public.profiles p where p.id = new.user_id;
    if new.plan_at_creation is null then
      raise exception 'TICKET_PLAN_SNAPSHOT_UNAVAILABLE' using errcode = 'P0001';
    end if;
  elsif new.plan_at_creation is distinct from old.plan_at_creation
     or new.user_id is distinct from old.user_id
     or new.created_at is distinct from old.created_at then
    raise exception 'TICKET_HISTORY_IMMUTABLE' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists p0_ticket_plan_at_creation on public.support_tickets;
create trigger p0_ticket_plan_at_creation
before insert or update on public.support_tickets
for each row execute function public.p0_capture_ticket_plan_at_creation();

-- Do NOT retrospectively fill old rows from current profiles: that would fabricate history.
-- Review existing mutate_support_ticket SECURITY DEFINER context and profile SELECT rights;
-- validate trigger with service, owner, actor spoofing, old tickets and concurrent plan changes.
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

-- These functions are called using an isolated sandbox service key only.
-- Stripe Test coupon metadata MUST be checked by the server before p0_discount_grant_create.
-- Never enable Checkout discount redemption until a transactional reservation
-- and verified webhook consumer are implemented and tested.

commit;
