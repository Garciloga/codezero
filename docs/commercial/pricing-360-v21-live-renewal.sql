-- Staged production SQL. Apply with the same-terms renewal webhook after QA verification.
-- Does not enable sales, adjust contract terms, or change existing receipts.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create function codezero_private.pricing_v21_live_accept_renewal(p_receipt jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_order codezero_private.pricing_v21_live_orders;
  current_license codezero_private.pricing_v21_live_licenses;
  existing_receipt codezero_private.pricing_v21_live_receipts;
  period_start_at timestamptz;
  period_end_at timestamptz;
  event_timestamp bigint;
  matched_receipts int;
  outcome text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'V21_SERVICE_REQUIRED' using errcode = '42501';
  end if;
  perform 1 from codezero_private.pricing_v21_live_release
    where singleton and activation_enabled for share;
  if not found then
    raise exception 'V21_RELEASE_DISABLED' using errcode = '22023';
  end if;
  if jsonb_typeof(p_receipt) is distinct from 'object'
    or p_receipt->'signatureVerified' is distinct from 'true'::jsonb
    or p_receipt->'providerVerified' is distinct from 'true'::jsonb
    or p_receipt->'taxVerified' is distinct from 'true'::jsonb
    or p_receipt->'livemode' is distinct from 'true'::jsonb
    or p_receipt->>'billingReason' is distinct from 'subscription_cycle' then
    raise exception 'V21_VERIFICATION_REQUIRED';
  end if;

  select * into strict current_order from codezero_private.pricing_v21_live_orders
    where id = (p_receipt->>'orderId')::uuid
      and organization_id = (p_receipt->>'organizationId')::uuid for update;
  period_start_at := to_timestamp((p_receipt->>'periodStart')::bigint);
  period_end_at := to_timestamp((p_receipt->>'periodEnd')::bigint);
  event_timestamp := (p_receipt->>'eventCreated')::bigint;

  if current_order.status <> 'paid' or current_order.stripe_session_id is null
    or current_order.stripe_subscription_id is null
    or current_order.stripe_subscription_id is distinct from p_receipt->>'subscriptionId'
    or current_order.stripe_session_id is distinct from p_receipt->>'sessionId'
    or current_order.stripe_customer_id is distinct from p_receipt->>'customerId'
    or current_order.stripe_price_id is distinct from p_receipt->>'priceId'
    or current_order.seats is distinct from (p_receipt->>'quantity')::int
    or current_order.unit_amount_cents is distinct from (p_receipt->>'unitAmountCents')::int
    or current_order.billing_interval is distinct from p_receipt->>'interval'
    or period_start_at is null or period_end_at is null
    or period_start_at >= period_end_at or period_end_at > period_start_at + interval '370 days'
    or event_timestamp is null or event_timestamp <= 0
    or event_timestamp > extract(epoch from now() + interval '5 minutes') then
    raise exception 'V21_BOUND_ORDER_MISMATCH';
  end if;

  select count(*) into matched_receipts from codezero_private.pricing_v21_live_receipts
    where event_id = p_receipt->>'eventId' or invoice_id = p_receipt->>'invoiceId';
  if matched_receipts > 0 then
    select * into existing_receipt from codezero_private.pricing_v21_live_receipts
      where invoice_id = p_receipt->>'invoiceId';
    if matched_receipts <> 1 or not found
      or existing_receipt.order_id <> current_order.id
      or existing_receipt.organization_id <> current_order.organization_id
      or existing_receipt.stripe_payment_intent_id is distinct from p_receipt->>'paymentIntentId'
      or existing_receipt.stripe_charge_id is distinct from p_receipt->>'chargeId'
      or existing_receipt.tax_cents is distinct from (p_receipt->>'taxCents')::bigint
      or existing_receipt.paid_cents is distinct from (p_receipt->>'amountPaidCents')::bigint
      or existing_receipt.period_start <> period_start_at or existing_receipt.period_end <> period_end_at
      or not exists (
        select 1 from codezero_private.pricing_v21_live_receipts prior
        where prior.order_id = current_order.id
          and prior.organization_id = current_order.organization_id
          and prior.period_end = existing_receipt.period_start
      ) then
      raise exception 'V21_RECEIPT_CONFLICT';
    end if;
    return jsonb_build_object('outcome', 'duplicate', 'orderId', current_order.id,
      'invoiceId', existing_receipt.invoice_id);
  end if;

  select * into strict current_license from codezero_private.pricing_v21_live_licenses
    where order_id = current_order.id and organization_id = current_order.organization_id for update;
  if current_license.status <> 'active'
    or period_start_at <> current_license.paid_until
    or period_start_at > now() or period_end_at <= now()
    or event_timestamp <= current_license.last_event_created then
    raise exception 'V21_PERIOD_OR_EVENT_MISMATCH';
  end if;

  insert into codezero_private.pricing_v21_live_receipts (
    event_id, invoice_id, order_id, organization_id, stripe_customer_id, stripe_session_id,
    stripe_subscription_id, stripe_price_id, seats, unit_amount_cents, tax_cents, paid_cents,
    period_start, period_end, provider_event_created, signature_verified, provider_verified,
    tax_verified, stripe_payment_intent_id, stripe_charge_id
  ) values (
    p_receipt->>'eventId', p_receipt->>'invoiceId', current_order.id, current_order.organization_id,
    current_order.stripe_customer_id, current_order.stripe_session_id, current_order.stripe_subscription_id,
    current_order.stripe_price_id, current_order.seats, current_order.unit_amount_cents,
    (p_receipt->>'taxCents')::bigint, (p_receipt->>'amountPaidCents')::bigint,
    period_start_at, period_end_at, event_timestamp, true, true, true,
    p_receipt->>'paymentIntentId', p_receipt->>'chargeId'
  );

  outcome := codezero_private.pricing_v21_live_activate(p_receipt->>'invoiceId');
  if outcome <> 'license_active' then raise exception 'V21_ACTIVATION_FAILED'; end if;
  return jsonb_build_object('outcome', outcome, 'orderId', current_order.id,
    'invoiceId', p_receipt->>'invoiceId');
end $$;

revoke all on function codezero_private.pricing_v21_live_accept_renewal(jsonb)
  from public, anon, authenticated, service_role, authenticator;
grant execute on function codezero_private.pricing_v21_live_accept_renewal(jsonb) to service_role;

-- Keep the existing service RPC and preserve the initial payment handler unchanged.
create or replace function public.pricing_v21_live_accept_initial(p_receipt jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  if p_receipt->>'billingReason' = 'subscription_cycle' then
    return codezero_private.pricing_v21_live_accept_renewal(p_receipt);
  end if;
  return codezero_private.pricing_v21_live_accept_initial(p_receipt);
end $$;

commit;
