-- Negotiated offers: private persistence only. Does not enable checkout or grant access.
begin;
create table if not exists public.custom_commercial_offers (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id),
 company_name text not null check (char_length(btrim(company_name)) between 1 and 200),
 core_modules text[] not null check (cardinality(core_modules) between 1 and 32 and 'organization'=any(core_modules)),
 extra_modules text[] not null default '{}' check (cardinality(extra_modules)<=32),
 monthly_seat_cents integer not null check (monthly_seat_cents>0),
 seats integer not null check (seats between 1 and 100000),
 currency text not null default 'mxn' check (currency='mxn'),
 token_hash text unique check (token_hash is null or token_hash ~ '^[a-f0-9]{64}$'),
 state text not null default 'draft' check (state in ('draft','issued','canceled')),
 expires_at timestamptz not null,
 created_at timestamptz not null default now(),
 check (not (core_modules && extra_modules)),
 check (monthly_seat_cents::bigint * seats * 12 <= 99999999),
 check (state<>'issued' or token_hash is not null)
);
create table if not exists public.custom_commercial_offer_orders (
 offer_id uuid primary key references public.custom_commercial_offers(id),
 organization_id uuid not null references public.organizations(id),
 requester_id uuid not null references auth.users(id),
 billing_interval text not null check (billing_interval in ('month','year')),
 terms_version text not null check (btrim(terms_version)<>''),
 terms_accepted_at timestamptz not null,
 stripe_price_id text unique check (stripe_price_id is null or stripe_price_id ~ '^price_'),
 stripe_checkout_id text unique check (stripe_checkout_id is null or stripe_checkout_id ~ '^cs_'),
 stripe_subscription_id text unique check (stripe_subscription_id is null or stripe_subscription_id ~ '^sub_'),
 stripe_customer_id text check (stripe_customer_id is null or stripe_customer_id ~ '^cus_'),
 state text not null default 'reserved' check (state in ('reserved','checkout_created','paid','past_due','canceled')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (state not in ('checkout_created','paid','past_due') or
   (stripe_price_id is not null and stripe_checkout_id is not null)),
 check (state not in ('paid','past_due') or
   (stripe_subscription_id is not null and stripe_customer_id is not null))
);
create unique index if not exists custom_offer_one_active_order_per_org
 on public.custom_commercial_offer_orders(organization_id)
 where state in ('reserved','checkout_created','paid','past_due');
create table if not exists public.custom_commercial_offer_receipts (
 stripe_invoice_id text primary key check (stripe_invoice_id ~ '^in_'),
 offer_id uuid not null references public.custom_commercial_offer_orders(offer_id),
 stripe_event_id text not null unique check (stripe_event_id ~ '^evt_'),
 subtotal_cents bigint not null check (subtotal_cents>0),
 total_cents bigint not null check (total_cents>=subtotal_cents),
 paid_until timestamptz not null,
 created_at timestamptz not null default now()
);
alter table public.custom_commercial_offers enable row level security;
alter table public.custom_commercial_offer_orders enable row level security;
alter table public.custom_commercial_offer_receipts enable row level security;
revoke all on public.custom_commercial_offers,public.custom_commercial_offer_orders,public.custom_commercial_offer_receipts from public,anon,authenticated;
grant select,insert,update on public.custom_commercial_offers,public.custom_commercial_offer_orders to service_role;
grant select,insert on public.custom_commercial_offer_receipts to service_role;
-- An issued snapshot is immutable. Revocation is a separate state transition;
-- an issued offer cannot be re-priced or moved to another owner.
create or replace function codezero_private.custom_offer_freeze() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.state in ('issued','canceled') and
   (to_jsonb(new)-'state') is distinct from (to_jsonb(old)-'state') then
  raise exception 'CUSTOM_OFFER_SNAPSHOT_IMMUTABLE';
 end if;
 if old.state='canceled' and new.state<>'canceled' or old.state='issued' and new.state='draft' then
  raise exception 'CUSTOM_OFFER_STATE_INVALID';
 end if;
 return new;
end $$;
drop trigger if exists custom_offer_freeze on public.custom_commercial_offers;
create trigger custom_offer_freeze before update on public.custom_commercial_offers
 for each row execute function codezero_private.custom_offer_freeze();
commit;
