-- Staged SQL for refund and dispute evidence. Leaves release and checkout settings unchanged.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

alter table codezero_private.pricing_v21_live_licenses
  add column risk_hold_invoice_id text
    check (risk_hold_invoice_id is null or (status = 'suspended' and risk_hold_invoice_id = invoice_id));

create table codezero_private.pricing_v21_live_risk_events (
  event_id text primary key check (event_id ~ '^evt_[A-Za-z0-9]+$'),
  order_id uuid not null,
  organization_id uuid not null,
  invoice_id text not null,
  provider_event_created bigint not null check (provider_event_created > 0),
  refunded_cents bigint not null check (refunded_cents >= 0),
  open_dispute boolean not null,
  lost_dispute boolean not null,
  recorded_at timestamptz not null default now(),
  foreign key (order_id,organization_id,invoice_id)
    references codezero_private.pricing_v21_live_receipts(order_id,organization_id,invoice_id)
);
create index pricing_v21_live_risk_invoice_sort
  on codezero_private.pricing_v21_live_risk_events(invoice_id,provider_event_created desc);
alter table codezero_private.pricing_v21_live_risk_events enable row level security;
revoke all on codezero_private.pricing_v21_live_risk_events
  from public,anon,authenticated,service_role,authenticator;

create function codezero_private.pricing_v21_live_risk_receipt(p_charge_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'V21_SERVICE_REQUIRED' using errcode = '42501';
  end if;
  select jsonb_build_object('invoiceId', invoice_id, 'orderId', order_id,
    'organizationId', organization_id, 'chargeId', stripe_charge_id,
    'customerId', stripe_customer_id, 'paymentIntentId', stripe_payment_intent_id, 'paidCents', paid_cents)
  into result
  from codezero_private.pricing_v21_live_receipts where stripe_charge_id = p_charge_id;
  return result;
end $$;

create function codezero_private.pricing_v21_live_record_risk(p_event jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  receipt codezero_private.pricing_v21_live_receipts;
  prior codezero_private.pricing_v21_live_risk_events;
  license codezero_private.pricing_v21_live_licenses;
  event_created bigint;
  amount_refunded bigint;
  has_open_dispute boolean;
  has_lost_dispute boolean;
  ref jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'V21_SERVICE_REQUIRED' using errcode = '42501';
  end if;
  perform 1 from codezero_private.pricing_v21_live_release where singleton and activation_enabled for share;
  if not found then raise exception 'V21_RELEASE_DISABLED' using errcode = '22023'; end if;
  if jsonb_typeof(p_event) is distinct from 'object'
    or p_event->'signatureVerified' is distinct from 'true'::jsonb
    or p_event->'providerVerified' is distinct from 'true'::jsonb
    or p_event->'livemode' is distinct from 'true'::jsonb
    or jsonb_typeof(p_event->'hasOpenDispute') is distinct from 'boolean'
    or jsonb_typeof(p_event->'hasLostDispute') is distinct from 'boolean' then
    raise exception 'V21_VERIFICATION_REQUIRED';
  end if;

  select * into strict receipt from codezero_private.pricing_v21_live_receipts
    where stripe_charge_id = p_event->>'chargeId' and invoice_id = p_event->>'invoiceId'
      and order_id = (p_event->>'orderId')::uuid and organization_id = (p_event->>'organizationId')::uuid
      and stripe_payment_intent_id = p_event->>'paymentIntentId' and stripe_customer_id = p_event->>'customerId'
      and paid_cents = (p_event->>'paidCents')::bigint;
  perform 1 from codezero_private.pricing_v21_live_orders
    where id = receipt.order_id and organization_id = receipt.organization_id for update;
  if codezero_private.platform_internal_org(receipt.organization_id) then
    raise exception 'V21_TENANT_EXEMPT';
  end if;

  event_created := (p_event->>'eventCreated')::bigint;
  amount_refunded := (p_event->>'refundedCents')::bigint;
  has_open_dispute := (p_event->>'hasOpenDispute')::boolean;
  has_lost_dispute := (p_event->>'hasLostDispute')::boolean;
  if event_created is null or event_created <= 0
    or event_created > extract(epoch from now() + interval '5 minutes')
    or amount_refunded is null or amount_refunded < 0 or amount_refunded > receipt.paid_cents then
    raise exception 'V21_RISK_VALUES_INVALID';
  end if;

  ref := jsonb_build_object('orderId',receipt.order_id,'invoiceId',receipt.invoice_id);
  select * into prior from codezero_private.pricing_v21_live_risk_events where event_id = p_event->>'eventId';
  if found then
    if prior.invoice_id <> receipt.invoice_id or prior.provider_event_created <> event_created then
      raise exception 'V21_RISK_EVENT_CONFLICT';
    end if;
    return ref || '{"outcome":"duplicate"}'::jsonb;
  end if;

  select * into prior from codezero_private.pricing_v21_live_risk_events
    where invoice_id = receipt.invoice_id order by provider_event_created desc limit 1;
  if found then
    if prior.provider_event_created > event_created then
      return ref || '{"outcome":"stale"}'::jsonb;
    end if;
    if prior.provider_event_created = event_created
      and (prior.refunded_cents <> amount_refunded or prior.open_dispute <> has_open_dispute
        or prior.lost_dispute <> has_lost_dispute) then
      raise exception 'V21_RISK_CONCURRENT_SNAPSHOT';
    end if;
  end if;

  insert into codezero_private.pricing_v21_live_risk_events
    (event_id,order_id,organization_id,invoice_id,provider_event_created,refunded_cents,open_dispute,lost_dispute)
  values (p_event->>'eventId',receipt.order_id,receipt.organization_id,receipt.invoice_id,event_created,
    amount_refunded,has_open_dispute,has_lost_dispute);

  select * into license from codezero_private.pricing_v21_live_licenses
    where order_id = receipt.order_id and organization_id = receipt.organization_id for update;
  if found and license.invoice_id = receipt.invoice_id and license.status <> 'revoked' then
    if amount_refunded = receipt.paid_cents then
      update codezero_private.pricing_v21_live_licenses set status = 'revoked', risk_hold_invoice_id = null
        where order_id = receipt.order_id;
    elsif (has_open_dispute or has_lost_dispute) and license.status = 'active' then
      update codezero_private.pricing_v21_live_licenses set status = 'suspended', risk_hold_invoice_id = receipt.invoice_id
        where order_id = receipt.order_id;
    elsif not has_open_dispute and not has_lost_dispute and license.status = 'suspended'
      and license.risk_hold_invoice_id = receipt.invoice_id and license.paid_from <= now() and license.paid_until > now() then
      update codezero_private.pricing_v21_live_licenses set status = 'active', risk_hold_invoice_id = null
        where order_id = receipt.order_id;
    end if;
  end if;
  return ref || '{"outcome":"recorded"}'::jsonb;
end $$;

create function public.pricing_v21_live_risk_receipt(p_charge_id text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select codezero_private.pricing_v21_live_risk_receipt(p_charge_id);
$$;
create function public.pricing_v21_live_record_risk(p_event jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select codezero_private.pricing_v21_live_record_risk(p_event);
$$;
revoke all on function codezero_private.pricing_v21_live_risk_receipt(text),
  codezero_private.pricing_v21_live_record_risk(jsonb),public.pricing_v21_live_risk_receipt(text),
  public.pricing_v21_live_record_risk(jsonb) from public,anon,authenticated,service_role,authenticator;
grant execute on function codezero_private.pricing_v21_live_risk_receipt(text),
  codezero_private.pricing_v21_live_record_risk(jsonb),public.pricing_v21_live_risk_receipt(text),
  public.pricing_v21_live_record_risk(jsonb) to service_role;

commit;
