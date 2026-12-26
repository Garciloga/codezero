-- P0 proportional discounts. Purpose-bound grants and atomic invoice adjustments.
-- This migration never issues charges. Existing grants remain first_purchase.
begin;
alter table public.p0_discount_grants add column if not exists purpose text not null default 'first_purchase';
alter table public.p0_discount_grants drop constraint if exists p0_discount_purpose_check;
alter table public.p0_discount_grants add constraint p0_discount_purpose_check
 check (purpose in ('first_purchase','add_seats','plan_upgrade'));
create index if not exists p0_discount_purpose_idx on public.p0_discount_grants (purpose,plan_name) where active;

-- An old first-purchase grant cannot be redeemed by a proportional operation.
-- Existing grant creation stays first_purchase. Only the owner can issue a
-- purpose-bound grant through this new RPC.
create or replace function public.p0_discount_grant_create_purpose(
 p_actor uuid,p_grant_id uuid,p_scope text,p_user uuid,p_organization uuid,p_plan text,
 p_percent integer,p_coupon text,p_start timestamptz,p_end timestamptz,p_max integer,
 p_purpose text
) returns uuid language plpgsql security invoker set search_path='' as $$
declare existing_purpose text;
begin
 if p_purpose is null or p_purpose not in ('add_seats','plan_upgrade')
 then raise exception 'INVALID_PURPOSE' using errcode='22023'; end if;
 select g.purpose into existing_purpose from public.p0_discount_grants g where g.id=p_grant_id for update;
 if found and existing_purpose is distinct from p_purpose
 then raise exception 'PURPOSE_CONFLICT' using errcode='23505'; end if;
 perform public.p0_discount_grant_create(p_actor,p_grant_id,p_scope,p_user,p_organization,p_plan,p_percent,p_coupon,p_start,p_end,p_max);
 update public.p0_discount_grants set purpose=p_purpose where id=p_grant_id and purpose='first_purchase';
 return p_grant_id;
end;$$;
revoke all on function public.p0_discount_grant_create_purpose(uuid,uuid,text,uuid,uuid,text,integer,text,timestamptz,timestamptz,integer,text) from public,anon,authenticated;
grant execute on function public.p0_discount_grant_create_purpose(uuid,uuid,text,uuid,uuid,text,integer,text,timestamptz,timestamptz,integer,text) to service_role;

create table if not exists public.p0_discount_adjustments (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique,
 grant_id uuid not null references public.p0_discount_grants(id),
 actor_id uuid not null references auth.users(id),
 stripe_subscription_id text not null check(stripe_subscription_id ~ '^sub_[A-Za-z0-9_]{8,128}$'),
 stripe_invoice_id text unique null,
 purpose text not null check(purpose in ('add_seats','plan_upgrade')),
 plan_name text not null check(plan_name in ('starter','pro')),
 currency text not null default 'mxn' check(currency='mxn'),
 gross_cents bigint not null check(gross_cents>0),
 credit_cents bigint not null check(credit_cents>0 and credit_cents<=gross_cents),
 status text not null default 'reserved' check(status in ('reserved','captured','released')),
 created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 updated_at timestamptz not null default clock_timestamp()
);
alter table public.p0_discount_adjustments enable row level security;
revoke all on public.p0_discount_adjustments from public,anon,authenticated;
grant select,insert,update on public.p0_discount_adjustments to service_role;
create index if not exists p0_adjustment_pending_idx on public.p0_discount_adjustments(grant_id,expires_at) where status='reserved';
create unique index if not exists p0_adjustment_capture_once_idx on public.p0_discount_adjustments(grant_id,actor_id) where status='captured';

create or replace function public.p0_discount_adjustment_reserve(
 p_actor uuid,p_grant_id uuid,p_request_id uuid,p_subscription_id text,
 p_purpose text,p_plan text,p_gross bigint,p_credit bigint
) returns uuid language plpgsql security invoker set search_path='' as $$
declare g public.p0_discount_grants%rowtype; a public.p0_discount_adjustments%rowtype; pending_count bigint; moment timestamptz;
begin
 if p_actor is null or p_grant_id is null or p_request_id is null or p_subscription_id !~ '^sub_[A-Za-z0-9_]{8,128}$'
   or p_purpose not in ('add_seats','plan_upgrade') or p_plan not in ('starter','pro')
   or p_gross is null or p_credit is null or p_gross<=0 or p_credit<=0 or p_credit>p_gross
 then raise exception 'INVALID_ADJUSTMENT' using errcode='22023'; end if;
 select * into g from public.p0_discount_grants where id=p_grant_id for update;
 if not found then raise exception 'GRANT_NOT_FOUND' using errcode='22023'; end if;
 moment=clock_timestamp();
 if g.active is distinct from true or g.purpose is distinct from p_purpose or g.plan_name is distinct from p_plan
   or g.starts_at>moment or (g.expires_at is not null and g.expires_at<=moment)
 then raise exception 'INVALID_PURPOSE_OR_GRANT' using errcode='42501'; end if;
 if not exists(select 1 from public.profiles where id=p_actor and status='active' and deleted_at is null)
 then raise exception 'INACTIVE_ACTOR' using errcode='42501'; end if;
 if g.scope='user' then
  if g.target_user_id is distinct from p_actor then raise exception 'WRONG_USER' using errcode='42501'; end if;
 elsif g.scope='team' then
  if not exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
   where m.user_id=p_actor and m.organization_id=g.organization_id and m.active and o.active)
  then raise exception 'WRONG_ORGANIZATION' using errcode='42501'; end if;
 else raise exception 'WRONG_SCOPE' using errcode='42501'; end if;
 select * into a from public.p0_discount_adjustments where request_id=p_request_id;
 if found then
  if a.actor_id=p_actor and a.grant_id=p_grant_id and a.stripe_subscription_id=p_subscription_id
     and a.purpose=p_purpose and a.plan_name=p_plan and a.gross_cents=p_gross and a.credit_cents=p_credit
     and a.status='reserved' and a.expires_at>moment
  then return a.id; end if;
  raise exception 'IDEMPOTENCY_CONFLICT' using errcode='23505';
 end if;
 select count(*) into pending_count from public.p0_discount_adjustments
 where grant_id=p_grant_id and status='reserved' and expires_at>moment;
 if g.max_redemptions is not null and g.redemptions+pending_count>=g.max_redemptions
 then raise exception 'CAPACITY_EXHAUSTED' using errcode='23514'; end if;
 insert into public.p0_discount_adjustments
 (request_id,grant_id,actor_id,stripe_subscription_id,purpose,plan_name,gross_cents,credit_cents,expires_at)
 values(p_request_id,p_grant_id,p_actor,p_subscription_id,p_purpose,p_plan,p_gross,p_credit,
 least(moment+interval '35 minutes',coalesce(g.expires_at,'infinity'::timestamptz)))
 returning id into a.id;
 return a.id;
end;$$;
revoke all on function public.p0_discount_adjustment_reserve(uuid,uuid,uuid,text,text,text,bigint,bigint) from public,anon,authenticated;
grant execute on function public.p0_discount_adjustment_reserve(uuid,uuid,uuid,text,text,text,bigint,bigint) to service_role;

create or replace function public.p0_discount_adjustment_capture(
 p_reservation_id uuid,p_actor uuid,p_invoice_id text,p_subscription_id text,p_credit bigint
) returns boolean language plpgsql security invoker set search_path='' as $$
declare known public.p0_discount_adjustments%rowtype; a public.p0_discount_adjustments%rowtype; changes integer;
begin
 if p_reservation_id is null or p_actor is null or p_invoice_id !~ '^in_[A-Za-z0-9_]{8,128}$'
   or p_subscription_id !~ '^sub_[A-Za-z0-9_]{8,128}$' or p_credit is null or p_credit<=0
 then raise exception 'INVALID_CAPTURE' using errcode='22023'; end if;
 select * into known from public.p0_discount_adjustments where id=p_reservation_id;
 if not found or known.actor_id is distinct from p_actor or known.stripe_subscription_id is distinct from p_subscription_id
   or known.credit_cents is distinct from p_credit
 then raise exception 'CAPTURE_NOT_AUTHORIZED' using errcode='42501'; end if;
 perform 1 from public.p0_discount_grants where id=known.grant_id for update;
 select * into a from public.p0_discount_adjustments where id=p_reservation_id for update;
 if a.status='captured' then
  if a.stripe_invoice_id=p_invoice_id then return true; end if;
  raise exception 'INVOICE_CONFLICT' using errcode='23505'; end if;
 if a.status='released' then raise exception 'RESERVATION_RELEASED' using errcode='42501'; end if;
 update public.p0_discount_adjustments set status='captured',stripe_invoice_id=p_invoice_id,updated_at=clock_timestamp() where id=a.id;
 update public.p0_discount_grants set redemptions=redemptions+1,updated_at=now() where id=a.grant_id;
 get diagnostics changes=row_count;
 if changes<>1 then raise exception 'CAPTURE_FAILED' using errcode='P0001'; end if;
 return true;
end;$$;
revoke all on function public.p0_discount_adjustment_capture(uuid,uuid,text,text,bigint) from public,anon,authenticated;
grant execute on function public.p0_discount_adjustment_capture(uuid,uuid,text,text,bigint) to service_role;

create or replace function public.p0_discount_adjustment_release(p_actor uuid,p_request_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $p0_release$
declare known public.p0_discount_adjustments%rowtype; a public.p0_discount_adjustments%rowtype;
begin
 select * into known from public.p0_discount_adjustments where request_id=p_request_id;
 if not found or known.actor_id is distinct from p_actor
 then raise exception 'RESERVATION_NOT_FOUND' using errcode='42501'; end if;
 perform 1 from public.p0_discount_grants where id=known.grant_id for update;
 select * into a from public.p0_discount_adjustments where request_id=p_request_id for update;
 if a.status='captured' then raise exception 'ALREADY_CAPTURED' using errcode='42501'; end if;
 if a.status='released' then return true; end if;
 update public.p0_discount_adjustments set status='released',updated_at=clock_timestamp() where id=a.id;
 return true;
end;$p0_release$;
revoke all on function public.p0_discount_adjustment_release(uuid,uuid) from public,anon,authenticated;
grant execute on function public.p0_discount_adjustment_release(uuid,uuid) to service_role;

-- Guard the original checkout reservation RPC at DB level too.
create or replace function public.p0_discount_reservation_first_purchase_guard()
returns trigger language plpgsql security invoker set search_path='' as $p0_guard$
begin
 if not exists(select 1 from public.p0_discount_grants g
   where g.id=new.grant_id and g.purpose='first_purchase')
 then raise exception 'FIRST_PURCHASE_GRANT_REQUIRED' using errcode='42501'; end if;
 return new;
end;$p0_guard$;
revoke all on function public.p0_discount_reservation_first_purchase_guard() from public,anon,authenticated;
drop trigger if exists p0_discount_first_purchase_only on public.p0_discount_checkout_reservations;
create trigger p0_discount_first_purchase_only before insert or update of grant_id
on public.p0_discount_checkout_reservations
for each row execute function public.p0_discount_reservation_first_purchase_guard();
commit;
