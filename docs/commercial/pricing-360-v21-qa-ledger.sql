-- QA ONLY: garciloga-qa (lfbviwinvgcydgcpfezp).
-- Dormant ledger, no write grants, no contract or entitlement triggers.
begin;
create table public.commercial_pricing_v21_qa_orders (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 actor_id uuid not null,
 request_key uuid not null unique,
 catalog_version text not null check(catalog_version='2026-11-26-v2.1'),
 plan_key text not null,
 billing_interval text not null,
 seats integer not null check(seats between 5 and 999),
 unit_amount_cents integer not null check(unit_amount_cents>0),
 base_amount_cents bigint generated always as (seats::bigint*unit_amount_cents) stored,
 currency text not null default 'mxn' check(currency='mxn'),
 stripe_customer_id text not null check(stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
 stripe_price_id text not null check(stripe_price_id ~ '^price_[A-Za-z0-9]+$'),
 stripe_session_id text unique check(stripe_session_id ~ '^cs_test_[A-Za-z0-9]+$'),
 stripe_subscription_id text unique check(stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
 status text not null default 'reserved' check(status in ('reserved','session_bound','paid_pending_entitlements','canceled','expired','payment_failed')),
 paid_through timestamptz,
 livemode boolean not null default false check(not livemode),
 grants_entitlements boolean not null default false check(not grants_entitlements),
 created_at timestamptz not null default now(),
 foreign key(organization_id,actor_id) references public.organization_memberships(organization_id,user_id),
 foreign key(catalog_version,plan_key,billing_interval) references public.commercial_pricing_v21_qa_prices(catalog_version,plan_key,billing_interval),
 unique(id,organization_id,stripe_customer_id,stripe_price_id,seats,unit_amount_cents,stripe_session_id,stripe_subscription_id),
 check(status not in ('session_bound','paid_pending_entitlements') or stripe_session_id is not null),
 check(status<>'paid_pending_entitlements' or (stripe_subscription_id is not null and paid_through is not null))
);
create unique index commercial_pricing_v21_qa_one_open_order
on public.commercial_pricing_v21_qa_orders(organization_id)
where status in ('reserved','session_bound','paid_pending_entitlements','payment_failed');
create table public.commercial_pricing_v21_qa_receipts (
 event_id text primary key check(event_id ~ '^evt_[A-Za-z0-9]+$'),
 invoice_id text not null unique check(invoice_id ~ '^in_[A-Za-z0-9]+$'),
 order_id uuid not null,
 organization_id uuid not null,
 stripe_customer_id text not null,
 stripe_price_id text not null,
 stripe_session_id text not null,
 stripe_subscription_id text not null,
 seats integer not null check(seats between 5 and 999),
 unit_amount_cents integer not null check(unit_amount_cents>0),
 tax_cents bigint not null check(tax_cents>=0),
 amount_paid_cents bigint not null check(amount_paid_cents>0 and amount_paid_cents=seats::bigint*unit_amount_cents+tax_cents),
 period_start timestamptz not null,
 period_end timestamptz not null check(period_end>period_start),
 currency text not null default 'mxn' check(currency='mxn'),
 livemode boolean not null default false check(not livemode),
 grants_entitlements boolean not null default false check(not grants_entitlements),
 recorded_at timestamptz not null default now(),
 foreign key(order_id,organization_id,stripe_customer_id,stripe_price_id,seats,unit_amount_cents,stripe_session_id,stripe_subscription_id)
 references public.commercial_pricing_v21_qa_orders(id,organization_id,stripe_customer_id,stripe_price_id,seats,unit_amount_cents,stripe_session_id,stripe_subscription_id),
 unique(order_id,period_end)
);
create index commercial_pricing_v21_qa_receipt_org on public.commercial_pricing_v21_qa_receipts(organization_id);
alter table public.commercial_pricing_v21_qa_orders enable row level security;
alter table public.commercial_pricing_v21_qa_receipts enable row level security;
revoke all on public.commercial_pricing_v21_qa_orders,public.commercial_pricing_v21_qa_receipts from public,anon,authenticated,service_role;
grant select on public.commercial_pricing_v21_qa_orders,public.commercial_pricing_v21_qa_receipts to service_role;
commit;
