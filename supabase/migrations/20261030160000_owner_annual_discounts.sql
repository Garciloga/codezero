-- Owner-only annual discounts are independent of monthly authorizations.
-- Does not create or change any subscription, invoice, charge or price.
begin;
alter table public.p0_discount_grants
 add column if not exists billing_interval text not null default 'month';
alter table public.p0_discount_grants
 drop constraint if exists p0_discount_grant_billing_interval_check;
alter table public.p0_discount_grants
 add constraint p0_discount_grant_billing_interval_check
 check(billing_interval in ('month','year'));
alter table public.p0_discount_checkout_reservations
 add column if not exists billing_interval text not null default 'month';
alter table public.p0_discount_checkout_reservations
 drop constraint if exists p0_discount_reservation_billing_interval_check;
alter table public.p0_discount_checkout_reservations
 add constraint p0_discount_reservation_billing_interval_check
 check(billing_interval in ('month','year'));
create index if not exists p0_discount_interval_selection_idx
 on public.p0_discount_grants(billing_interval,purpose,plan_name) where active;

create or replace function public.p0_discount_grant_create_annual(
 p_actor uuid,p_grant_id uuid,p_scope text,p_user uuid,p_organization uuid,p_plan text,
 p_percent integer,p_coupon text,p_start timestamptz,p_end timestamptz,p_max integer
) returns uuid
language plpgsql security invoker set search_path='' as $annual_grant$
declare previous text;
begin
 if p_scope is distinct from 'user' or p_user is null or p_organization is not null
   or p_max is distinct from 1
 then raise exception 'SINGLE_USER_SINGLE_USE_REQUIRED' using errcode='22023'; end if;
 select billing_interval into previous from public.p0_discount_grants where id=p_grant_id for update;
 if found and previous<>'year' then
  raise exception 'ANNUAL_GRANT_ID_CONFLICT' using errcode='23505'; end if;
 perform public.p0_discount_grant_create(
 p_actor,p_grant_id,p_scope,p_user,p_organization,p_plan,p_percent,p_coupon,p_start,p_end,p_max);
 update public.p0_discount_grants set billing_interval='year'
 where id=p_grant_id and scope='user' and target_user_id=p_user
  and purpose='first_purchase' and max_redemptions=1;
 if not found then raise exception 'ANNUAL_GRANT_NOT_WRITTEN' using errcode='42501'; end if;
 return p_grant_id;
end;$annual_grant$;
revoke all on function public.p0_discount_grant_create_annual(uuid,uuid,text,uuid,uuid,text,integer,text,timestamptz,timestamptz,integer)
 from public,anon,authenticated;
grant execute on function public.p0_discount_grant_create_annual(uuid,uuid,text,uuid,uuid,text,integer,text,timestamptz,timestamptz,integer)
 to service_role;

-- Enforce matching interval for the existing monthly reserve as well as annual.
create or replace function public.p0_discount_reservation_first_purchase_guard()
returns trigger language plpgsql security invoker set search_path='' as $annual_checkout_guard$
begin
 if not exists(select 1 from public.p0_discount_grants g
   where g.id=new.grant_id and g.purpose='first_purchase'
    and g.billing_interval=new.billing_interval)
 then raise exception 'FIRST_PURCHASE_INTERVAL_MISMATCH' using errcode='42501'; end if;
 return new;
end;$annual_checkout_guard$;

create or replace function public.p0_discount_reserve_annual_checkout(
 p_actor uuid,p_grant_id uuid,p_checkout_request_id uuid,p_plan text
) returns uuid
language plpgsql security invoker set search_path='' as $annual_reserve$
declare
 g public.p0_discount_grants%rowtype;
 r public.p0_discount_checkout_reservations%rowtype;
 pending_count bigint;
 moment timestamptz;
begin
 if p_actor is null or p_grant_id is null or p_checkout_request_id is null
   or p_plan not in ('starter','pro')
 then raise exception 'INVALID_ANNUAL_REQUEST' using errcode='22023'; end if;
 select * into g from public.p0_discount_grants where id=p_grant_id for update;
 if not found then raise exception 'ANNUAL_GRANT_NOT_FOUND' using errcode='22023'; end if;
 moment=clock_timestamp();
 if g.active is distinct from true or g.purpose is distinct from 'first_purchase'
   or g.billing_interval is distinct from 'year' or g.scope is distinct from 'user'
   or g.plan_name is distinct from p_plan or g.target_user_id is distinct from p_actor
   or g.max_redemptions is distinct from 1 or g.starts_at>moment
   or (g.expires_at is not null and g.expires_at<=moment)
 then raise exception 'ANNUAL_GRANT_NOT_ELIGIBLE' using errcode='42501'; end if;
 if not exists(select 1 from public.profiles p where p.id=p_actor
   and p.status='active' and p.deleted_at is null)
 then raise exception 'ANNUAL_RECIPIENT_INACTIVE' using errcode='42501'; end if;
 select * into r from public.p0_discount_checkout_reservations
 where checkout_request_id=p_checkout_request_id;
 if found then
  if r.grant_id=p_grant_id and r.user_id=p_actor and r.plan_name=p_plan
   and r.billing_interval='year' and r.status='reserved' and r.expires_at>moment
  then return r.id; end if;
  raise exception 'ANNUAL_REQUEST_REPLAY_CONFLICT' using errcode='23505';
 end if;
 select count(*) into pending_count from public.p0_discount_checkout_reservations
 where grant_id=p_grant_id and status='reserved' and expires_at>moment;
 if g.redemptions+pending_count>=1 then
  raise exception 'ANNUAL_GRANT_ALREADY_USED' using errcode='23514'; end if;
 insert into public.p0_discount_checkout_reservations
 (checkout_request_id,grant_id,user_id,plan_name,billing_interval,created_at,expires_at,updated_at)
 values(p_checkout_request_id,p_grant_id,p_actor,p_plan,'year',moment,
 least(moment+interval '35 minutes',coalesce(g.expires_at,'infinity'::timestamptz)),moment)
 returning id into r.id;
 return r.id;
end;$annual_reserve$;
revoke all on function public.p0_discount_reserve_annual_checkout(uuid,uuid,uuid,text)
 from public,anon,authenticated;
grant execute on function public.p0_discount_reserve_annual_checkout(uuid,uuid,uuid,text)
 to service_role;
commit;
