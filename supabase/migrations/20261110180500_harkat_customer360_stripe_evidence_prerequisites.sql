-- Customer 360 optional Stripe evidence compatibility.
-- QA had these private reconciliation sources from an earlier QA-only phase.
-- Production must have compatible structures BEFORE the Customer 360
-- reconciliation reader can be created. NO backfill, payment, refund, grant
-- of entitlements, webhook configuration or network operation occurs here.
begin;

create table if not exists public.stripe_invoice_finance_snapshots (
 invoice_id text primary key,
 customer_id text not null,
 currency text not null default 'mxn' check (currency='mxn'),
 base_cents bigint not null check(base_cents>=0),
 tax_cents bigint not null check(tax_cents>=0),
 total_cents bigint not null check(total_cents>=0),
 paid_cents bigint not null check(paid_cents>=0),
 needs_tax_review boolean not null default false,
 recorded_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 needs_payment_review boolean not null default true,
 reconciliation_status text not null default 'pending'
  check (reconciliation_status in ('pending','verified')),
 constraint stripe_finance_invoice_sum check (base_cents+tax_cents=total_cents),
 constraint stripe_finance_invoice_paid check (paid_cents<=total_cents)
);
create table if not exists public.stripe_invoice_charge_links (
 invoice_payment_id text primary key,
 invoice_id text not null,
 payment_intent_id text not null unique,
 charge_id text not null unique,
 allocated_cents bigint not null check(allocated_cents>0),
 verified_at timestamptz not null default now()
);
create table if not exists public.stripe_refund_charge_links (
 refund_id text primary key,
 charge_id text not null,
 amount_cents bigint not null check(amount_cents>0),
 verified_at timestamptz not null default now()
);
create index if not exists stripe_invoice_charge_links_customer360_idx
 on public.stripe_invoice_charge_links(invoice_id);
create index if not exists stripe_refund_charge_links_customer360_idx
 on public.stripe_refund_charge_links(charge_id);

alter table public.stripe_invoice_finance_snapshots enable row level security;
alter table public.stripe_invoice_charge_links enable row level security;
alter table public.stripe_refund_charge_links enable row level security;

revoke all on public.stripe_invoice_finance_snapshots from public,anon,authenticated;
revoke all on public.stripe_invoice_charge_links from public,anon,authenticated;
revoke all on public.stripe_refund_charge_links from public,anon,authenticated;
grant select,insert,update,delete on public.stripe_invoice_finance_snapshots to service_role;
grant select,insert,update,delete on public.stripe_invoice_charge_links to service_role;
grant select,insert,update,delete on public.stripe_refund_charge_links to service_role;

comment on table public.stripe_invoice_finance_snapshots is
 'Private optional Stripe finance evidence; no row by itself proves payment or grants entitlements.';
comment on table public.stripe_invoice_charge_links is
 'Private observed invoice-charge assignment; no payment action initiated.';
comment on table public.stripe_refund_charge_links is
 'Private observed refund-charge relation; no refund action initiated.';

commit;
