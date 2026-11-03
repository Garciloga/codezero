-- QA-only Stripe Tax invoice register for Garciloga Talent B2B.
-- This does not authorize live Stripe. No amount paid until signed provider webhook and readback.
begin;
create table if not exists public.talent_employer_test_invoices(
 request_id uuid primary key references public.talent_employer_requests(id),
 provider text not null default 'stripe_test' check (provider='stripe_test'),
 stripe_customer_id text,
 stripe_invoice_id text unique,
 quoted_fee_cents bigint not null check (quoted_fee_cents between 1 and 99999999),
 currency text not null check (currency in ('MXN','USD')),
 tax_cents bigint check (tax_cents is null or tax_cents>=0),
 total_cents bigint check (total_cents is null or total_cents>0),
 state text not null default 'preparing' check(state in ('preparing','draft','open','paid','void','uncollectible','payment_failed')),
 quote_fingerprint text not null check(length(quote_fingerprint)=64),
 issued_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 paid_at timestamptz
);
create index if not exists talent_employer_test_invoices_state on public.talent_employer_test_invoices(state,updated_at desc);
create table if not exists public.talent_employer_test_invoice_webhook_events(
 stripe_event_id text primary key,
 request_id uuid not null references public.talent_employer_requests(id),
 invoice_id text not null,
 state text not null,
 created_at timestamptz not null default now()
);
alter table public.talent_employer_test_invoices enable row level security;
alter table public.talent_employer_test_invoice_webhook_events enable row level security;
revoke all on public.talent_employer_test_invoices from public,anon,authenticated;
revoke all on public.talent_employer_test_invoice_webhook_events from public,anon,authenticated;
grant select,insert,update on public.talent_employer_test_invoices to service_role;
grant select,insert on public.talent_employer_test_invoice_webhook_events to service_role;
commit;