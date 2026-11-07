-- Add a monthly Enterprise Base SKU to the existing verified LIVE payment pipeline.
-- No checkout flags, grants, subscriptions or charges. Existing annual rows remain untouched.
begin;
alter table public.enterprise_live_order_intents
  drop constraint enterprise_live_order_intents_sku_key_check;
alter table public.enterprise_live_order_intents
  add constraint enterprise_live_order_intents_sku_key_check
   check(sku_key ~ '^gc_enterprise_modular_v1_[a-z0-9_]+_(year|month)$');
alter table public.enterprise_live_order_intents
  add column if not exists billing_interval text not null default 'year'
   check(billing_interval in ('year','month'));
alter table public.enterprise_live_order_intents
  add constraint enterprise_live_order_billing_sku_match check (
    (billing_interval='month' and right(sku_key,6)='_month') or
    (billing_interval='year' and right(sku_key,5)='_year')
  );
comment on column public.enterprise_live_order_intents.annual_unit_amount_cents is
  'Historical column name; amount is per-seat per billing_interval (month or year).';
alter table public.enterprise_live_payment_receipts
  add column if not exists billing_interval text not null default 'year'
   check(billing_interval in ('year','month'));
alter table public.enterprise_live_payment_receipts
  add constraint enterprise_live_month_receipt_bound
   check (billing_interval='year' or paid_period_end <= received_at+interval '40 days');
alter table public.enterprise_live_sku_certifications
  drop constraint enterprise_live_sku_certifications_sku_key_check;
alter table public.enterprise_live_sku_certifications
  add constraint enterprise_live_sku_certifications_sku_key_check
   check(sku_key ~ '^gc_enterprise_modular_v1_[a-z0-9_]+_(year|month)$');
insert into public.enterprise_live_sku_certifications(sku_key,stripe_price_id)
 values ('gc_enterprise_modular_v1_enterprise_custom_none_month',
         'price_1UYzDR2M1CexOW4yUpUhuXGx')
 on conflict(sku_key) do nothing;

-- Retain the original RPC signature so signed Stripe consumers still call
-- the same verified, service-role-only function. Copy is otherwise unchanged.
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
 if (v.billing_interval='month' and p_period_end>now()+interval '40 days')
    then raise exception 'INVALID_MONTHLY_PAID_TERM'; end if;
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
  invoice_total_cents,amount_paid_cents,paid_period_end,billing_interval)
 values(p_invoice_id,p_event_id,p_organization_id,p_order_id,p_subscription_id,
  p_customer_id,p_price_id,p_quantity,p_unit_cents,p_subtotal_cents,p_total_cents,
  p_amount_paid_cents,p_period_end,v.billing_interval);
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
