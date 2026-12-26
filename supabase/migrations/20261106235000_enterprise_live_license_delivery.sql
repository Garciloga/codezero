-- Enterprise Live delivery v1. Additive; no SKU is certified or sellable by this migration.
begin;

-- Shared internal-org exception: does not assume QA has the prod helper.
create or replace function codezero_private.enterprise_internal_org(p_org uuid)
 returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.platform_internal_organizations i
  join public.organizations o on o.id=i.organization_id and o.active
  join public.profiles p on p.id=i.platform_owner_id and p.status='active' and p.role='owner'
  join auth.users u on u.id=p.id and u.email_confirmed_at is not null
  where i.organization_id=p_org and i.internal_key='garciloga_platform' and i.enabled
 );
$$;
revoke all on function codezero_private.enterprise_internal_org(uuid) from public,anon,authenticated;

create table if not exists public.enterprise_live_sku_certifications (
 sku_key text primary key check (sku_key ~ '^gc_enterprise_modular_v1_[a-z0-9_]+_year$'),
 stripe_price_id text not null unique check (stripe_price_id like 'price_%'),
 entitlement_keys text[] not null default '{}',
 certified boolean not null default false,
 certification_version text,
 certified_by uuid references auth.users(id),
 certified_at timestamptz,
 updated_at timestamptz not null default now(),
 check (not certified or (
   cardinality(entitlement_keys)>0 and certified_by is not null
   and certified_at is not null and certification_version is not null
 )),
 check (cardinality(entitlement_keys) <= 24)
);
-- Exact Stripe LIVE SKU registry, all uncertified and granting zero rights.
insert into public.enterprise_live_sku_certifications(sku_key,stripe_price_id)
values
 ('gc_enterprise_modular_v1_essential_custom_none_year','price_1UYmmP2M1CexOW4yejFCaVSr'),
 ('gc_enterprise_modular_v1_growth_custom_none_year','price_1UYmmS2M1CexOW4y3QHlrbrc'),
 ('gc_enterprise_modular_v1_enterprise_custom_none_year','price_1UYmmW2M1CexOW4yzKhrUvIM'),
 ('gc_enterprise_modular_v1_enterprise_workforce_workforce_pro_year','price_1UYmmZ2M1CexOW4yFMBBkd7U'),
 ('gc_enterprise_modular_v1_enterprise_people_growth_prisma_intelligence_talent_development_year','price_1UYmmc2M1CexOW4y83w1d7be'),
 ('gc_enterprise_modular_v1_enterprise_business_360_finance_pro_harkat_commercial_talent_development_workforce_pro_year','price_1UYmmf2M1CexOW4yIFCM6GkO'),
 ('gc_enterprise_modular_v1_enterprise_complete_finance_pro_harkat_commercial_nara_copilot_prisma_intelligence_talent_development_workforce_pro_year','price_1UYmmi2M1CexOW4ycEQepI2A')
on conflict(sku_key) do nothing;

create table if not exists public.enterprise_live_license_grants (
 organization_id uuid not null references public.organizations(id),
 order_id uuid not null references public.enterprise_live_order_intents(id),
 entitlement_key text not null check (entitlement_key ~ '^[a-z][a-z0-9_]{1,62}$'),
 stripe_invoice_id text not null references public.enterprise_live_payment_receipts(stripe_invoice_id),
 quantity int not null check (quantity between 5 and 1000),
 paid_until timestamptz not null,
 status text not null check (status in ('active','revoked')),
 activation_event_id text not null,
 revocation_event_id text,
 last_event_created bigint not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(order_id,entitlement_key),
 unique (organization_id,order_id,entitlement_key)
);
create index if not exists enterprise_live_grants_access_idx
 on public.enterprise_live_license_grants (organization_id,entitlement_key,paid_until)
 where status='active';
create table if not exists public.enterprise_live_license_seats (
 order_id uuid not null,
 entitlement_key text not null,
 organization_id uuid not null,
 user_id uuid not null references auth.users(id),
 assigned_by uuid not null references auth.users(id),
 assigned_at timestamptz not null default now(),
 primary key(order_id,entitlement_key,user_id),
 foreign key(organization_id,order_id,entitlement_key)
  references public.enterprise_live_license_grants(organization_id,order_id,entitlement_key)
  on delete restrict
);
create index if not exists enterprise_live_seat_lookup on public.enterprise_live_license_seats(organization_id,user_id,entitlement_key);

alter table public.enterprise_live_sku_certifications enable row level security;
alter table public.enterprise_live_license_grants enable row level security;
alter table public.enterprise_live_license_seats enable row level security;
revoke all on public.enterprise_live_sku_certifications from public,anon,authenticated;
revoke all on public.enterprise_live_license_grants from public,anon,authenticated;
revoke all on public.enterprise_live_license_seats from public,anon,authenticated;
grant select on public.enterprise_live_license_grants,public.enterprise_live_license_seats to authenticated;
drop policy if exists enterprise_live_grants_admin_read on public.enterprise_live_license_grants;
create policy enterprise_live_grants_admin_read
 on public.enterprise_live_license_grants for select to authenticated
 using(codezero_private.commercial_admin(organization_id,(select auth.uid()))
       or codezero_private.commercial_staff((select auth.uid()))
       or (codezero_private.commercial_member(organization_id,(select auth.uid()))
        and exists(select 1 from public.enterprise_live_license_seats s
         where s.order_id=enterprise_live_license_grants.order_id
          and s.entitlement_key=enterprise_live_license_grants.entitlement_key
          and s.user_id=(select auth.uid()))));
drop policy if exists enterprise_live_seats_member_read on public.enterprise_live_license_seats;
create policy enterprise_live_seats_member_read
 on public.enterprise_live_license_seats for select to authenticated
 using(user_id=(select auth.uid())
       or codezero_private.commercial_admin(organization_id,(select auth.uid()))
       or codezero_private.commercial_staff((select auth.uid())));

-- Delivery only from a previously verified *paid* Stripe invoice. Idempotent
-- and atomic, with an explicit certified rights mapping. No manual grants.
create or replace function public.enterprise_live_apply_paid_license(
 p_invoice_id text,p_stripe_event_id text,p_event_created bigint
) returns text language plpgsql security definer set search_path='' as $$
declare v record; sku public.enterprise_live_sku_certifications; k text;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role'
  then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 select r.*,o.sku_key,o.price_id as order_price_id,o.status as order_status,
   o.quantity as order_quantity
 into v from public.enterprise_live_payment_receipts r
 join public.enterprise_live_order_intents o on o.id=r.order_id and o.organization_id=r.organization_id
 where r.stripe_invoice_id=p_invoice_id and r.stripe_event_id=p_stripe_event_id
 for update of o;
 if not found then raise exception 'VERIFIED_PAID_INVOICE_REQUIRED';end if;
 if p_event_created<=0 or v.order_status<>'paid' or v.paid_period_end<=now() or
  v.order_quantity<>v.quantity or v.order_price_id<>v.stripe_price_id or
  not v.livemode or codezero_private.enterprise_internal_org(v.organization_id)
  then raise exception 'ENTERPRISE_LICENSE_PAYMENT_INVALID';end if;
 select * into sku from public.enterprise_live_sku_certifications
  where sku_key=v.sku_key and stripe_price_id=v.stripe_price_id for update;
 if not found or not sku.certified or sku.certified_at is null or
   sku.certified_by is null or sku.certification_version is null or
   not exists(select 1 from public.platform_internal_organizations i
      where i.platform_owner_id=sku.certified_by and i.internal_key='garciloga_platform' and i.enabled) or
   cardinality(sku.entitlement_keys)=0
   then raise exception 'ENTERPRISE_SKU_RIGHTS_UNCERTIFIED';end if;
 if exists(select 1 from unnest(sku.entitlement_keys) e
   where e !~ '^[a-z][a-z0-9_]{1,62}$') or
   cardinality(sku.entitlement_keys)<>(select count(distinct e) from unnest(sku.entitlement_keys) e)
   then raise exception 'ENTERPRISE_SKU_RIGHTS_INVALID';end if;
 -- Grants for a changed SKU certification are NEVER silently retained.
 update public.enterprise_live_license_grants
  set status='revoked',revocation_event_id=p_stripe_event_id,updated_at=now()
  where order_id=v.order_id and status='active'
   and not (entitlement_key=any(sku.entitlement_keys));
 for k in select unnest(sku.entitlement_keys) loop
  insert into public.enterprise_live_license_grants as g(
   organization_id,order_id,entitlement_key,stripe_invoice_id,quantity,
   paid_until,status,activation_event_id,last_event_created)
  values(v.organization_id,v.order_id,k,v.stripe_invoice_id,v.quantity,
   v.paid_period_end,'active',p_stripe_event_id,p_event_created)
  on conflict(order_id,entitlement_key) do update
   set stripe_invoice_id=excluded.stripe_invoice_id,quantity=excluded.quantity,
       paid_until=greatest(g.paid_until,excluded.paid_until),
       status='active',activation_event_id=excluded.activation_event_id,
       revocation_event_id=null,last_event_created=greatest(g.last_event_created,excluded.last_event_created),
       updated_at=now()
   where g.organization_id=excluded.organization_id
    and g.last_event_created<=excluded.last_event_created;
  if not found then raise exception 'ENTERPRISE_LICENSE_EVENT_OUT_OF_ORDER';end if;
  -- Limit seat assignments if future paid quantities decrease, removing
  -- most recently assigned seats first (retains earliest allocations).
  with excess as (
   select user_id from public.enterprise_live_license_seats
    where order_id=v.order_id and entitlement_key=k
    order by assigned_at,user_id offset v.quantity
  )
  delete from public.enterprise_live_license_seats s using excess
   where s.order_id=v.order_id and s.entitlement_key=k and s.user_id=excess.user_id;
 end loop;
 return 'license_active';
end $$;
revoke all on function public.enterprise_live_apply_paid_license(text,text,bigint) from public,anon,authenticated;
grant execute on function public.enterprise_live_apply_paid_license(text,text,bigint) to service_role;

-- Cancellation from independently verified signed subscription.deleted
-- and matching order/subscription ID. Failed renewal alone does not remove
-- coverage of the previous paid term; paid_until enforces automatic expiry.
create or replace function public.enterprise_live_revoke_license(
 p_order_id uuid,p_subscription_id text,p_stripe_event_id text,p_event_created bigint
) returns text language plpgsql security definer set search_path='' as $$
declare v public.enterprise_live_order_intents;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role'
  then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 select * into v from public.enterprise_live_order_intents where id=p_order_id for update;
 if not found or v.stripe_subscription_id is distinct from p_subscription_id
  then raise exception 'ENTERPRISE_SUBSCRIPTION_MISMATCH';end if;
 if p_stripe_event_id !~ '^evt_' or p_event_created<=0
  then raise exception 'ENTERPRISE_EVENT_INVALID';end if;
 if exists(select 1 from public.enterprise_live_license_grants
   where order_id=p_order_id and last_event_created>p_event_created)
  then return 'stale';end if;
 -- A stale subscription event must not erase rights from newer paid invoice.
 update public.enterprise_live_license_grants
  set status='revoked',revocation_event_id=p_stripe_event_id,
   last_event_created=p_event_created,updated_at=now()
  where order_id=p_order_id and status='active'
   and last_event_created<=p_event_created;
 update public.enterprise_live_order_intents set status='canceled',updated_at=now()
 where id=p_order_id and status in ('paid','past_due','checkout_created','payment_review');
 return 'license_revoked';
end $$;
revoke all on function public.enterprise_live_revoke_license(uuid,text,text,bigint) from public,anon,authenticated;
grant execute on function public.enterprise_live_revoke_license(uuid,text,text,bigint) to service_role;

-- Seat assignments are a separate enterprise billing source. Real tenant
-- owner/admin can assign only members to a paid, unexpired licensed right.
create or replace function public.enterprise_live_assign_seat(
 p_org uuid,p_entitlement text,p_user uuid,p_assign boolean
) returns text language plpgsql security definer set search_path='' as $$
declare lic public.enterprise_live_license_grants;actor uuid;used int;
begin
 actor:=auth.uid();
 if actor is null or not codezero_private.commercial_admin(p_org,actor)
  then raise exception 'ENTERPRISE_ADMIN_REQUIRED';end if;
 if p_assign is null or p_user is null then raise exception 'INVALID_SEAT_REQUEST';end if;
 select * into lic from public.enterprise_live_license_grants
  where organization_id=p_org and entitlement_key=p_entitlement
    and status='active' and paid_until>now()
  order by paid_until desc limit 1 for update;
 if not found then raise exception 'PAID_ENTERPRISE_LICENSE_REQUIRED';end if;
 if p_assign then
  if not exists(select 1 from public.organization_memberships m
    where m.organization_id=p_org and m.user_id=p_user and m.active)
    then raise exception 'TARGET_IS_NOT_ORG_MEMBER';end if;
  insert into public.enterprise_live_license_seats(
   organization_id,order_id,entitlement_key,user_id,assigned_by)
   values(p_org,lic.order_id,p_entitlement,p_user,actor)
   on conflict do nothing;
  select count(*) into used from public.enterprise_live_license_seats
   where order_id=lic.order_id and entitlement_key=p_entitlement;
  if used>lic.quantity then raise exception 'ENTERPRISE_SEAT_LIMIT_REACHED';end if;
  return 'assigned';
 end if;
 delete from public.enterprise_live_license_seats where order_id=lic.order_id
  and entitlement_key=p_entitlement and user_id=p_user;
 return 'unassigned';
end $$;
revoke all on function public.enterprise_live_assign_seat(uuid,text,uuid,boolean) from public,anon;
grant execute on function public.enterprise_live_assign_seat(uuid,text,uuid,boolean) to authenticated;

-- Keep the legacy source and all existing tenant exemptions intact.
create or replace function codezero_private.org_module_access(
 p_org uuid,p_user uuid,p_entitlement text
) returns boolean language sql stable security definer set search_path='' as $$
 select codezero_private.commercial_member(p_org,p_user) and (
  codezero_private.enterprise_internal_org(p_org)
  or exists(select 1 from public.organization_module_entitlements e
   where e.organization_id=p_org and e.entitlement_key=p_entitlement and e.active
     and e.valid_until>now()
     and (e.seat_limit=0 or exists(select 1 from public.organization_module_seats s
       where s.organization_id=p_org and s.entitlement_key=p_entitlement and s.user_id=p_user)))
  or exists(select 1 from public.enterprise_live_license_grants g
   join public.enterprise_live_license_seats s
    on s.order_id=g.order_id and s.organization_id=g.organization_id
      and s.entitlement_key=g.entitlement_key and s.user_id=p_user
   where g.organization_id=p_org and g.entitlement_key=p_entitlement
    and g.status='active' and g.paid_until>now())
 );
$$;
commit;