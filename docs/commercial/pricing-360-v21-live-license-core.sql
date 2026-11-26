-- Production staging only. Additive private tables, no grants to application roles,
-- no existing access resolver changes, no live checkout or actual licenses enabled.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create table codezero_private.pricing_v21_live_release (
 singleton boolean primary key default true check(singleton),
 catalog_version text not null check(catalog_version='2026-11-26-v2.1'),
 activation_enabled boolean not null default false,
 approved_at timestamptz,
 approved_by uuid references auth.users(id),
 check(not activation_enabled or (approved_at is not null and approved_by is not null))
);
insert into codezero_private.pricing_v21_live_release(catalog_version) values('2026-11-26-v2.1');
create table codezero_private.pricing_v21_live_prices (
 plan_key text not null check(plan_key in ('essential','professional','360')),
 billing_interval text not null check(billing_interval in ('month','year')),
 stripe_price_id text primary key check(stripe_price_id ~ '^price_[A-Za-z0-9]+$'),
 stripe_product_id text not null check(stripe_product_id ~ '^prod_[A-Za-z0-9]+$'),
 unit_amount_cents int not null check(unit_amount_cents>0),
 currency text not null default 'mxn' check(currency='mxn'),
 livemode boolean not null default true check(livemode),
 enabled boolean not null default false,
 unique(plan_key,billing_interval), unique(stripe_price_id,plan_key,billing_interval,unit_amount_cents)
);
insert into codezero_private.pricing_v21_live_prices(plan_key,billing_interval,stripe_price_id,stripe_product_id,unit_amount_cents) values
 ('essential','month','price_1UfzeZ2M1CexOW4ywiirVng4','prod_GCV21Essential',5900),
 ('essential','year','price_1Ufzeb2M1CexOW4ykAiodvNL','prod_GCV21Essential',56640),
 ('professional','month','price_1Ufzed2M1CexOW4yCEuUSCE2','prod_GCV21Professional',9900),
 ('professional','year','price_1Ufzeg2M1CexOW4yxSbmnc9W','prod_GCV21Professional',95040),
 ('360','month','price_1Ufzei2M1CexOW4yzXF3EGtq','prod_GCV21360',14900),
 ('360','year','price_1Ufzek2M1CexOW4y9sfGdow1','prod_GCV21360',143040);
create table codezero_private.pricing_v21_live_module_rules (
 plan_key text not null check(plan_key in ('essential','professional','360')),
 module_key text not null check(module_key ~ '^[a-z][a-z0-9_]+$'),
 certified boolean not null default false,
 certified_by uuid references auth.users(id),
 certified_at timestamptz,
 evidence_ref text,
 primary key(plan_key,module_key),
 check(not certified or (certified_by is not null and certified_at is not null and length(evidence_ref)>0 and evidence_ref is not null))
);
insert into codezero_private.pricing_v21_live_module_rules(plan_key,module_key) values
('essential','organization'),
('essential','time_tracking'),
('essential','time_off'),
('essential','documents'),
('essential','pocket'),
('professional','organization'),
('professional','time_tracking'),
('professional','time_off'),
('professional','documents'),
('professional','pocket'),
('professional','advanced_policies'),
('professional','presence_shield'),
('professional','signatures'),
('professional','performance'),
('professional','people_analytics'),
('professional','onboarding'),
('professional','one_on_ones'),
('360','organization'),
('360','time_tracking'),
('360','time_off'),
('360','documents'),
('360','pocket'),
('360','advanced_policies'),
('360','presence_shield'),
('360','signatures'),
('360','performance'),
('360','people_analytics'),
('360','onboarding'),
('360','one_on_ones'),
('360','academy'),
('360','prisma'),
('360','skills'),
('360','growth'),
('360','business_intelligence'),
('360','succession');
create table codezero_private.pricing_v21_live_orders (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 actor_id uuid not null,
 request_key uuid not null unique,
 stripe_customer_id text not null check(stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
 stripe_session_id text unique check(stripe_session_id ~ '^cs_live_[A-Za-z0-9]+$'),
 stripe_subscription_id text unique check(stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
 stripe_price_id text not null,
 plan_key text not null,
 billing_interval text not null,
 unit_amount_cents int not null,
 seats int not null check(seats between 5 and 999),
 consent_version text not null check(length(consent_version)>0),
 consent_at timestamptz not null,
 created_at timestamptz not null default now(),
 status text not null default 'reserved' check(status in ('reserved','session_bound','paid','suspended','canceled','expired')),
 livemode boolean not null default true check(livemode),
 foreign key(organization_id,actor_id) references public.organization_memberships(organization_id,user_id),
 foreign key(stripe_price_id,plan_key,billing_interval,unit_amount_cents) references codezero_private.pricing_v21_live_prices(stripe_price_id,plan_key,billing_interval,unit_amount_cents),
 unique(id,organization_id),
 unique(id,organization_id,stripe_customer_id,stripe_session_id,stripe_subscription_id,stripe_price_id,seats,unit_amount_cents),
 check(status not in ('session_bound','paid','suspended') or stripe_session_id is not null),
 check(status not in ('paid','suspended') or stripe_subscription_id is not null)
);
create unique index pricing_v21_live_single_open_order on codezero_private.pricing_v21_live_orders(organization_id) where status in ('reserved','session_bound','paid','suspended');
create table codezero_private.pricing_v21_live_receipts (
 event_id text primary key check(event_id ~ '^evt_[A-Za-z0-9]+$'),
 invoice_id text not null unique check(invoice_id ~ '^in_[A-Za-z0-9]+$'),
 order_id uuid not null,
 organization_id uuid not null,
 stripe_customer_id text not null,
 stripe_session_id text not null,
 stripe_subscription_id text not null,
 stripe_price_id text not null,
 seats int not null,
 unit_amount_cents int not null,
 tax_cents bigint not null check(tax_cents>=0),
 paid_cents bigint not null check(paid_cents=seats::bigint*unit_amount_cents+tax_cents),
 period_start timestamptz not null,
 period_end timestamptz not null check(period_end>period_start),
 provider_event_created bigint not null check(provider_event_created>0),
 verified_at timestamptz not null default now(),
 livemode boolean not null default true check(livemode),
 signature_verified boolean not null check(signature_verified),
 provider_verified boolean not null check(provider_verified),
 tax_verified boolean not null check(tax_verified),
 foreign key(order_id,organization_id,stripe_customer_id,stripe_session_id,stripe_subscription_id,stripe_price_id,seats,unit_amount_cents)
 references codezero_private.pricing_v21_live_orders(id,organization_id,stripe_customer_id,stripe_session_id,stripe_subscription_id,stripe_price_id,seats,unit_amount_cents),
 unique(order_id,period_end),unique(order_id,organization_id,invoice_id)
);
create table codezero_private.pricing_v21_live_licenses (
 order_id uuid primary key,
 organization_id uuid not null,
 invoice_id text not null,
 status text not null check(status in ('active','suspended','revoked')),
 paid_from timestamptz not null,
 paid_until timestamptz not null check(paid_until>paid_from),
 last_event_created bigint not null,
 foreign key(order_id,organization_id,invoice_id) references codezero_private.pricing_v21_live_receipts(order_id,organization_id,invoice_id),
 unique(order_id,organization_id)
);
create table codezero_private.pricing_v21_live_seats (
 order_id uuid not null,
 organization_id uuid not null,
 user_id uuid not null,
 slot int not null check(slot between 1 and 999),
 assigned_by uuid not null,
 assigned_at timestamptz not null default now(),
 primary key(order_id,user_id), unique(order_id,slot),
 foreign key(order_id,organization_id) references codezero_private.pricing_v21_live_licenses(order_id,organization_id),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,assigned_by) references public.organization_memberships(organization_id,user_id)
);
create index pricing_v21_live_seat_member_idx on codezero_private.pricing_v21_live_seats(organization_id,user_id);
alter table codezero_private.pricing_v21_live_release enable row level security;
revoke all on codezero_private.pricing_v21_live_release from public,anon,authenticated,service_role,authenticator;
alter table codezero_private.pricing_v21_live_prices enable row level security;
revoke all on codezero_private.pricing_v21_live_prices from public,anon,authenticated,service_role,authenticator;
alter table codezero_private.pricing_v21_live_module_rules enable row level security;
revoke all on codezero_private.pricing_v21_live_module_rules from public,anon,authenticated,service_role,authenticator;
alter table codezero_private.pricing_v21_live_orders enable row level security;
revoke all on codezero_private.pricing_v21_live_orders from public,anon,authenticated,service_role,authenticator;
alter table codezero_private.pricing_v21_live_receipts enable row level security;
revoke all on codezero_private.pricing_v21_live_receipts from public,anon,authenticated,service_role,authenticator;
alter table codezero_private.pricing_v21_live_licenses enable row level security;
revoke all on codezero_private.pricing_v21_live_licenses from public,anon,authenticated,service_role,authenticator;
alter table codezero_private.pricing_v21_live_seats enable row level security;
revoke all on codezero_private.pricing_v21_live_seats from public,anon,authenticated,service_role,authenticator;
-- No executable application grant yet. Future trusted receipt writer must verify Stripe independently.
create function codezero_private.pricing_v21_live_activate(p_invoice text) returns text language plpgsql security invoker set search_path='' as $$
declare o codezero_private.pricing_v21_live_orders; r codezero_private.pricing_v21_live_receipts; l codezero_private.pricing_v21_live_licenses;
begin
 select * into strict r from codezero_private.pricing_v21_live_receipts where invoice_id=p_invoice;
 select * into strict o from codezero_private.pricing_v21_live_orders where id=r.order_id and organization_id=r.organization_id for update;
 if not exists(select 1 from codezero_private.pricing_v21_live_release where singleton and activation_enabled) then raise exception 'V21_RELEASE_DISABLED';end if;
 if not exists(select 1 from codezero_private.pricing_v21_live_prices where stripe_price_id=o.stripe_price_id and enabled)
 or not exists(select 1 from codezero_private.pricing_v21_live_module_rules where plan_key=o.plan_key)
 or exists(select 1 from codezero_private.pricing_v21_live_module_rules where plan_key=o.plan_key and not certified)
 then raise exception 'V21_PLAN_UNCERTIFIED';end if;
 if not r.signature_verified or not r.provider_verified or not r.tax_verified or not r.livemode
 or r.period_start>now() or r.period_end<=now() or o.status not in ('session_bound','paid')
 or not codezero_private.commercial_admin(o.organization_id,o.actor_id)
 or codezero_private.platform_internal_org(o.organization_id)
 or exists(select 1 from public.organization_contracts c where c.organization_id=o.organization_id and c.active and c.valid_until>now())
 or exists(select 1 from public.company_seat_orders c where c.organization_id=o.organization_id or c.free_organization_id=o.organization_id)
 or exists(select 1 from public.enterprise_live_license_grants g where g.organization_id=o.organization_id and g.status='active' and g.paid_until>now())
 then raise exception 'V21_PAYMENT_OR_TENANT_INELIGIBLE';end if;
 select * into l from codezero_private.pricing_v21_live_licenses where order_id=o.id for update;
 if found then
  if l.status<>'active' then raise exception 'V21_LICENSE_REVIEW_REQUIRED';end if;
  if l.invoice_id=p_invoice then return 'duplicate';end if;
  if r.provider_event_created<=l.last_event_created or r.period_start<>l.paid_until or r.period_end<=l.paid_until then raise exception 'V21_PERIOD_OR_EVENT_MISMATCH';end if;
 end if;
 insert into codezero_private.pricing_v21_live_licenses(order_id,organization_id,invoice_id,status,paid_from,paid_until,last_event_created)
 values(o.id,o.organization_id,r.invoice_id,'active',r.period_start,r.period_end,r.provider_event_created)
 on conflict(order_id) do update set invoice_id=excluded.invoice_id,paid_from=excluded.paid_from,paid_until=excluded.paid_until,last_event_created=excluded.last_event_created;
 update codezero_private.pricing_v21_live_orders set status='paid' where id=o.id;
 return 'license_active';
end $$;
create function codezero_private.pricing_v21_live_assign(p_org uuid,p_actor uuid,p_target uuid,p_assign boolean) returns text language plpgsql security invoker set search_path='' as $$
declare o codezero_private.pricing_v21_live_orders; free_slot int;
begin
 if p_assign is null or not codezero_private.commercial_admin(p_org,p_actor) or codezero_private.platform_internal_org(p_org) then raise exception 'V21_ADMIN_REQUIRED';end if;
 select x.* into strict o from codezero_private.pricing_v21_live_orders x join codezero_private.pricing_v21_live_licenses l on l.order_id=x.id and l.organization_id=x.organization_id where x.organization_id=p_org and x.status='paid' and l.status='active' and l.paid_from<=now() and l.paid_until>now() for update of x;
 if not p_assign then delete from codezero_private.pricing_v21_live_seats where order_id=o.id and organization_id=p_org and user_id=p_target;return 'released';end if;
 if not exists(select 1 from codezero_private.pricing_v21_live_release where singleton and activation_enabled) or not exists(select 1 from codezero_private.pricing_v21_live_prices where stripe_price_id=o.stripe_price_id and enabled) or exists(select 1 from codezero_private.pricing_v21_live_module_rules where plan_key=o.plan_key and not certified) then raise exception 'V21_PLAN_DISABLED';end if;
 if not codezero_private.commercial_member(p_org,p_target) or not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_target and m.active and m.role in ('owner','admin','manager','supervisor','learner','employee')) then raise exception 'V21_MEMBER_REQUIRED';end if;
 if exists(select 1 from codezero_private.pricing_v21_live_seats where order_id=o.id and user_id=p_target) then return 'already_assigned';end if;
 select s into free_slot from generate_series(1,o.seats) s where not exists(select 1 from codezero_private.pricing_v21_live_seats a where a.order_id=o.id and a.slot=s) order by s limit 1;
 if free_slot is null then raise exception 'V21_SEAT_LIMIT';end if;
 insert into codezero_private.pricing_v21_live_seats(order_id,organization_id,user_id,slot,assigned_by) values(o.id,p_org,p_target,free_slot,p_actor);
 return 'assigned';
end $$;
-- Separate predicate: NOT attached to existing org_module_access yet.
create function codezero_private.pricing_v21_live_has_access(p_org uuid,p_user uuid,p_module text) returns boolean language sql stable security invoker set search_path='' as $$
 select codezero_private.commercial_member(p_org,p_user)
 and exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_user and m.active and m.role in ('owner','admin','manager','supervisor','learner','employee'))
 and not codezero_private.platform_internal_org(p_org)
 and exists(select 1 from codezero_private.pricing_v21_live_release where singleton and activation_enabled)
 and exists(select 1 from codezero_private.pricing_v21_live_orders o join codezero_private.pricing_v21_live_licenses l on l.order_id=o.id and l.organization_id=o.organization_id join codezero_private.pricing_v21_live_seats s on s.order_id=o.id and s.organization_id=o.organization_id join codezero_private.pricing_v21_live_prices p on p.stripe_price_id=o.stripe_price_id join codezero_private.pricing_v21_live_module_rules m on m.plan_key=o.plan_key and m.module_key=p_module
 where o.organization_id=p_org and o.status='paid' and s.user_id=p_user and s.slot<=o.seats and l.status='active' and l.paid_from<=now() and l.paid_until>now() and p.enabled and m.certified
 and not exists(select 1 from codezero_private.pricing_v21_live_module_rules x where x.plan_key=o.plan_key and not x.certified));
$$;
revoke all on function codezero_private.pricing_v21_live_activate(text),codezero_private.pricing_v21_live_assign(uuid,uuid,uuid,boolean),codezero_private.pricing_v21_live_has_access(uuid,uuid,text) from public,anon,authenticated,service_role,authenticator;
commit;
