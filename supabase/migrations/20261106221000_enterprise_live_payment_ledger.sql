-- Enterprise Modular LIVE immutable payment evidence; no customer charges or license grants.
-- Additive, tenant-scoped, fail-closed. No policy permits client writes.
begin;
create table if not exists public.enterprise_live_order_intents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  requester_id uuid not null references auth.users(id),
  request_key uuid not null,
  sku_key text not null check (sku_key ~ '^gc_enterprise_modular_v1_[a-z0-9_]+_year$'),
  price_id text not null check (price_id ~ '^price_[A-Za-z0-9]+$'),
  quantity integer not null check (quantity between 5 and 100000),
  annual_unit_amount_cents bigint not null check (annual_unit_amount_cents between 1 and 10000000),
  expected_subtotal_cents bigint not null check (expected_subtotal_cents = quantity::bigint * annual_unit_amount_cents),
  currency text not null default 'mxn' check (currency = 'mxn'),
  status text not null default 'reserved' check (status in
    ('reserved','checkout_created','paid','past_due','payment_review','expired','canceled')),
  stripe_checkout_id text unique,
  stripe_subscription_id text unique,
  stripe_customer_id text,
  last_paid_invoice_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+ interval '60 minutes'),
  unique (organization_id,request_key),
  check (current_period_end is null or current_period_end > created_at)
);
create unique index if not exists enterprise_live_one_open_contract_per_org
 on public.enterprise_live_order_intents(organization_id)
 where status in ('reserved','checkout_created','paid','past_due','payment_review');
create index if not exists enterprise_live_order_org_time
 on public.enterprise_live_order_intents(organization_id,created_at desc);
create table if not exists public.enterprise_live_payment_receipts (
  stripe_invoice_id text primary key check (stripe_invoice_id like 'in_%'),
  stripe_event_id text unique not null check (stripe_event_id like 'evt_%'),
  organization_id uuid not null references public.organizations(id),
  order_id uuid not null references public.enterprise_live_order_intents(id),
  stripe_subscription_id text not null check (stripe_subscription_id like 'sub_%'),
  stripe_customer_id text not null check (stripe_customer_id like 'cus_%'),
  stripe_price_id text not null check (stripe_price_id like 'price_%'),
  quantity integer not null check (quantity between 5 and 100000),
  unit_amount_cents bigint not null check (unit_amount_cents>0),
  invoice_subtotal_cents bigint not null check (invoice_subtotal_cents = quantity::bigint * unit_amount_cents),
  invoice_total_cents bigint not null check (invoice_total_cents >= invoice_subtotal_cents),
  amount_paid_cents bigint not null check (amount_paid_cents = invoice_total_cents),
  currency text not null default 'mxn' check (currency='mxn'),
  livemode boolean not null default true check (livemode=true),
  paid_period_end timestamptz not null,
  received_at timestamptz not null default now(),
  entitlements_granted boolean not null default false check (entitlements_granted=false)
);
create index if not exists enterprise_live_paid_order_idx
 on public.enterprise_live_payment_receipts(order_id,received_at desc);
create table if not exists public.enterprise_live_event_inbox (
  stripe_event_id text primary key check (stripe_event_id like 'evt_%'),
  stripe_event_type text not null,
  organization_id uuid not null references public.organizations(id),
  order_id uuid not null references public.enterprise_live_order_intents(id),
  livemode boolean not null check (livemode=true),
  stripe_created_at timestamptz not null,
  processed_at timestamptz not null default now()
);
alter table public.enterprise_live_order_intents enable row level security;
alter table public.enterprise_live_payment_receipts enable row level security;
alter table public.enterprise_live_event_inbox enable row level security;
revoke all on public.enterprise_live_order_intents from anon,authenticated;
revoke all on public.enterprise_live_payment_receipts from anon,authenticated;
revoke all on public.enterprise_live_event_inbox from anon,authenticated;
grant select on public.enterprise_live_order_intents,public.enterprise_live_payment_receipts
 to authenticated;
drop policy if exists enterprise_live_orders_owner_read on public.enterprise_live_order_intents;
create policy enterprise_live_orders_owner_read on public.enterprise_live_order_intents for select to authenticated
 using (codezero_private.commercial_admin(organization_id,(select auth.uid())) OR codezero_private.commercial_staff((select auth.uid())));
drop policy if exists enterprise_live_receipts_owner_read on public.enterprise_live_payment_receipts;
create policy enterprise_live_receipts_owner_read on public.enterprise_live_payment_receipts for select to authenticated
 using (codezero_private.commercial_admin(organization_id,(select auth.uid())) OR codezero_private.commercial_staff((select auth.uid())));
-- Defense in depth: a receipt is immutable even if service_role bypasses RLS.
create or replace function codezero_private.enterprise_live_receipt_append_only()
 returns trigger language plpgsql security invoker set search_path='' as $$
begin raise exception 'ENTERPRISE_LIVE_RECEIPT_IMMUTABLE'; end;
$$;
drop trigger if exists enterprise_live_receipt_no_mutation on public.enterprise_live_payment_receipts;
create trigger enterprise_live_receipt_no_mutation before update or delete
 on public.enterprise_live_payment_receipts for each row
 execute function codezero_private.enterprise_live_receipt_append_only();
revoke all on function codezero_private.enterprise_live_receipt_append_only() from public,anon,authenticated;
-- Service-role-only atomic reconciliation; never grants entitlements.
create or replace function public.enterprise_live_record_paid_invoice(
 p_event_id text,p_invoice_id text,p_order_id uuid,p_organization_id uuid,
 p_subscription_id text,p_customer_id text,p_price_id text,
 p_quantity integer,p_unit_cents bigint,p_subtotal_cents bigint,
 p_total_cents bigint,p_amount_paid_cents bigint,p_period_end timestamptz
) returns text language plpgsql security definer set search_path='' as $$
declare v public.enterprise_live_order_intents; existing public.enterprise_live_payment_receipts;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role'
  then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 if p_event_id !~ '^evt_' or p_invoice_id !~ '^in_' or p_subscription_id !~ '^sub_' or p_customer_id !~ '^cus_'
    or p_price_id !~ '^price_' then raise exception 'INVALID_STRIPE_IDENTIFIERS'; end if;
 if p_period_end<=now() or p_period_end>now()+interval '400 days'
    then raise exception 'INVALID_PAID_TERM'; end if;
 select * into v from public.enterprise_live_order_intents
  where id=p_order_id and organization_id=p_organization_id for update;
 if not found then raise exception 'ENTERPRISE_ORDER_NOT_FOUND'; end if;
 if v.status not in ('checkout_created','paid','past_due')
    or v.price_id<>p_price_id or v.quantity<>p_quantity or
    v.annual_unit_amount_cents<>p_unit_cents or v.expected_subtotal_cents<>p_subtotal_cents
    or p_amount_paid_cents<>p_total_cents or p_total_cents<p_subtotal_cents
    or (v.stripe_subscription_id is not null and v.stripe_subscription_id<>p_subscription_id)
    or (v.stripe_customer_id is not null and v.stripe_customer_id<>p_customer_id)
    or v.stripe_checkout_id is null
    then raise exception 'ENTERPRISE_INVOICE_ORDER_MISMATCH'; end if;
 select * into existing from public.enterprise_live_payment_receipts
  where stripe_invoice_id=p_invoice_id for update;
 if found then
  if existing.stripe_event_id<>p_event_id or existing.order_id<>p_order_id or
     existing.stripe_subscription_id<>p_subscription_id or existing.amount_paid_cents<>p_amount_paid_cents
     then raise exception 'ENTERPRISE_INVOICE_REPLAY_CONFLICT'; end if;
  return 'duplicate';
 end if;
 insert into public.enterprise_live_payment_receipts(
  stripe_invoice_id,stripe_event_id,organization_id,order_id,stripe_subscription_id,
  stripe_customer_id,stripe_price_id,quantity,unit_amount_cents,invoice_subtotal_cents,
  invoice_total_cents,amount_paid_cents,paid_period_end)
 values(p_invoice_id,p_event_id,p_organization_id,p_order_id,p_subscription_id,
  p_customer_id,p_price_id,p_quantity,p_unit_cents,p_subtotal_cents,p_total_cents,
  p_amount_paid_cents,p_period_end);
 update public.enterprise_live_order_intents
  set status='paid',stripe_subscription_id=p_subscription_id,
   stripe_customer_id=p_customer_id,last_paid_invoice_id=p_invoice_id,
   current_period_end=p_period_end,updated_at=now()
  where id=p_order_id;
 return 'recorded_no_entitlements';
end $$;
revoke all on function public.enterprise_live_record_paid_invoice(
 text,text,uuid,uuid,text,text,text,integer,bigint,bigint,bigint,bigint,timestamptz
) from public,anon,authenticated;
grant execute on function public.enterprise_live_record_paid_invoice(
 text,text,uuid,uuid,text,text,text,integer,bigint,bigint,bigint,bigint,timestamptz
) to service_role;
commit;