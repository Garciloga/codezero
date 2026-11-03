-- Stripe tax ledger: fiscal snapshot of every Stripe invoice, credit note, payment-mode
-- Checkout Session and refund. Amounts are Stripe minor units copied verbatim; nothing here
-- computes tax. One row per Stripe object (idempotent by stripe_id).
create table public.finance_stripe_tax_documents(
 stripe_id text primary key check(stripe_id ~ '^(in|cn|cs|re|pyr)_[A-Za-z0-9_]{6,}$'),
 kind text not null check(kind in('invoice','credit_note','checkout_session','refund')),
 livemode boolean not null,
 customer_id text check(customer_id ~ '^cus_[A-Za-z0-9_]{6,}$'),
 invoice_id text check(invoice_id ~ '^in_[A-Za-z0-9_]{6,}$'),
 subscription_id text check(subscription_id ~ '^sub_[A-Za-z0-9_]{6,}$'),
 payment_intent_id text check(payment_intent_id ~ '^pi_[A-Za-z0-9_]{6,}$'),
 organization_id uuid references public.organizations on delete set null,
 profile_id uuid references public.profiles on delete set null,
 number text check(length(number)<=60),
 currency text not null check(currency ~ '^[a-z]{3}$'),
 status text not null check(length(status) between 1 and 30),
 billing_reason text check(length(billing_reason)<=40),
 subtotal bigint not null,discount bigint not null default 0 check(discount>=0),
 tax bigint not null,tax_inclusive bigint not null,tax_exclusive bigint not null,
 total bigint not null,amount_paid bigint not null default 0,
 has_proration boolean not null default false,
 automatic_tax text check(length(automatic_tax)<=40),
 customer_tax_exempt text check(customer_tax_exempt in('none','exempt','reverse')),
 customer_country text check(customer_country ~ '^[A-Z]{2}$'),
 tax_lines jsonb not null default '[]'::jsonb check(jsonb_typeof(tax_lines)='array'),
 review_reasons text[] not null default '{}',
 refund_ids text[] not null default '{}',
 issued_at timestamptz not null,paid_at timestamptz,
 source_created bigint not null,
 last_event_id text check(last_event_id ~ '^evt_[A-Za-z0-9_]{6,}$'),
 fetched_at timestamptz not null default now(),
 imported_at timestamptz not null default now(),
 check(tax=tax_inclusive+tax_exclusive)
);
create index finance_stripe_tax_issued_idx on public.finance_stripe_tax_documents(issued_at desc);
create index finance_stripe_tax_org_idx on public.finance_stripe_tax_documents(organization_id,issued_at desc);
create index finance_stripe_tax_customer_idx on public.finance_stripe_tax_documents(customer_id,issued_at desc);
create index finance_stripe_tax_invoice_idx on public.finance_stripe_tax_documents(invoice_id);
create index finance_stripe_tax_review_idx on public.finance_stripe_tax_documents(issued_at) where cardinality(review_reasons)>0;
alter table public.finance_stripe_tax_documents enable row level security;
revoke all on public.finance_stripe_tax_documents from public,anon,authenticated;
grant select,insert,update on public.finance_stripe_tax_documents to service_role;

-- Snapshot upsert. A snapshot fetched earlier than the stored one never overwrites it, so
-- concurrent or retried webhooks and reconciliation runs converge on Stripe's latest state.
create function public.finance_stripe_tax_upsert_v1(p_doc jsonb) returns text
language plpgsql security invoker set search_path='' as $$
declare r text;
begin
 if p_doc is null or jsonb_typeof(p_doc)<>'object' then raise exception 'INVALID_DOCUMENT';end if;
 insert into public.finance_stripe_tax_documents as d(stripe_id,kind,livemode,customer_id,invoice_id,subscription_id,payment_intent_id,organization_id,profile_id,
  number,currency,status,billing_reason,subtotal,discount,tax,tax_inclusive,tax_exclusive,total,amount_paid,has_proration,automatic_tax,customer_tax_exempt,
  customer_country,tax_lines,review_reasons,refund_ids,issued_at,paid_at,source_created,last_event_id,fetched_at)
 select x.stripe_id,x.kind,x.livemode,x.customer_id,x.invoice_id,x.subscription_id,x.payment_intent_id,x.organization_id,x.profile_id,
  x.number,x.currency,x.status,x.billing_reason,x.subtotal,x.discount,x.tax,x.tax_inclusive,x.tax_exclusive,x.total,x.amount_paid,x.has_proration,x.automatic_tax,
  x.customer_tax_exempt,x.customer_country,coalesce(x.tax_lines,'[]'::jsonb),coalesce(x.review_reasons,'{}'),coalesce(x.refund_ids,'{}'),x.issued_at,x.paid_at,x.source_created,x.last_event_id,coalesce(x.fetched_at,now())
 from jsonb_populate_record(null::public.finance_stripe_tax_documents,p_doc) x
 on conflict(stripe_id) do update set
  status=excluded.status,subtotal=excluded.subtotal,discount=excluded.discount,tax=excluded.tax,tax_inclusive=excluded.tax_inclusive,
  tax_exclusive=excluded.tax_exclusive,total=excluded.total,amount_paid=excluded.amount_paid,has_proration=excluded.has_proration,
  automatic_tax=excluded.automatic_tax,customer_tax_exempt=excluded.customer_tax_exempt,customer_country=excluded.customer_country,
  tax_lines=excluded.tax_lines,review_reasons=excluded.review_reasons,refund_ids=excluded.refund_ids,paid_at=excluded.paid_at,number=excluded.number,
  organization_id=coalesce(excluded.organization_id,d.organization_id),profile_id=coalesce(excluded.profile_id,d.profile_id),
  subscription_id=coalesce(excluded.subscription_id,d.subscription_id),payment_intent_id=coalesce(excluded.payment_intent_id,d.payment_intent_id),
  last_event_id=coalesce(excluded.last_event_id,d.last_event_id),fetched_at=excluded.fetched_at
  -- Identity is immutable: a different kind, currency or mode for the same id is rejected silently.
  where excluded.fetched_at>=d.fetched_at and d.kind=excluded.kind and d.currency=excluded.currency and d.livemode=excluded.livemode
 returning d.stripe_id into r;
 return coalesce(r,'stale');
end $$;
revoke all on function public.finance_stripe_tax_upsert_v1(jsonb) from public,anon,authenticated;
grant execute on function public.finance_stripe_tax_upsert_v1(jsonb) to service_role;
