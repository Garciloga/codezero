-- QA ONLY: garciloga-qa / lfbviwinvgcydgcpfezp. Manual API observations are NOT signed receipts.
begin;
create table public.commercial_pricing_v21_qa_tax_review (
 order_id uuid primary key references public.commercial_pricing_v21_qa_orders(id),
 event_id text not null unique check(event_id ~ '^evt_[A-Za-z0-9]+$'),
 invoice_id text not null unique check(invoice_id ~ '^in_[A-Za-z0-9]+$'),
 subscription_id text not null unique check(subscription_id ~ '^sub_[A-Za-z0-9]+$'),
 amount_paid_cents bigint not null check(amount_paid_cents>0),
 tax_cents bigint not null check(tax_cents=0),
 period_start timestamptz not null,
 period_end timestamptz not null check(period_end>period_start),
 observed_at timestamptz not null default now(),
 source text not null default 'manual_provider_api_readback' check(source='manual_provider_api_readback'),
 taxability_reason text not null default 'not_collecting' check(taxability_reason='not_collecting'),
 livemode boolean not null default false check(not livemode),
 signature_verified boolean not null default false check(not signature_verified),
 grants_entitlements boolean not null default false check(not grants_entitlements)
);
alter table public.commercial_pricing_v21_qa_tax_review enable row level security;
revoke all on public.commercial_pricing_v21_qa_tax_review from public,anon,authenticated,service_role;
grant select on public.commercial_pricing_v21_qa_tax_review to service_role;
commit;