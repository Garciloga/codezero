-- Production staged: initial payment and activation in one transaction, release remains OFF.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
alter table codezero_private.pricing_v21_live_receipts
 add column stripe_payment_intent_id text not null unique check(stripe_payment_intent_id ~ '^pi_[A-Za-z0-9]+$'),
 add column stripe_charge_id text not null unique check(stripe_charge_id ~ '^ch_[A-Za-z0-9]+$');
-- Trusted service-only read of a previously bound live order.
create function codezero_private.pricing_v21_live_payment_order(p_order uuid,p_org uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare o record;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'V21_SERVICE_REQUIRED' using errcode='42501';end if;
 if not exists(select 1 from codezero_private.pricing_v21_live_release where singleton and activation_enabled) then raise exception 'V21_RELEASE_DISABLED' using errcode='22023';end if;
 select x.*,p.stripe_product_id into o from codezero_private.pricing_v21_live_orders x join codezero_private.pricing_v21_live_prices p on p.stripe_price_id=x.stripe_price_id and p.enabled
 where x.id=p_order and x.organization_id=p_org and x.status in ('session_bound','paid') and x.stripe_session_id is not null
 and codezero_private.commercial_admin(x.organization_id,x.actor_id) and not codezero_private.platform_internal_org(x.organization_id)
 and exists(select 1 from codezero_private.pricing_v21_live_module_rules r where r.plan_key=x.plan_key)
 and not exists(select 1 from codezero_private.pricing_v21_live_module_rules r where r.plan_key=x.plan_key and not r.certified);
 if not found then return null;end if;
 return jsonb_build_object('id',o.id,'organizationId',o.organization_id,'plan',o.plan_key,'interval',o.billing_interval,'seats',o.seats,'unitAmountCents',o.unit_amount_cents,'priceId',o.stripe_price_id,'productId',o.stripe_product_id,'customerId',o.stripe_customer_id,'sessionId',o.stripe_session_id,'subscriptionId',o.stripe_subscription_id,'status',o.status,'livemode',true,'catalogVersion','2026-11-26-v2.1');
end $$;
create function public.pricing_v21_live_payment_order(p_order uuid,p_org uuid)
returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.pricing_v21_live_payment_order(p_order,p_org); $$;
-- Trust boundary: only the existing verified Stripe server handler may attest to signature/provider/tax.
-- No table-level rights are granted to any API role.
create function codezero_private.pricing_v21_live_accept_initial(p_receipt jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o codezero_private.pricing_v21_live_orders; r codezero_private.pricing_v21_live_receipts; outcome text; start_at timestamptz; end_at timestamptz; ev bigint;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'V21_SERVICE_REQUIRED' using errcode='42501';end if;
 if not exists(select 1 from codezero_private.pricing_v21_live_release where singleton and activation_enabled) then raise exception 'V21_RELEASE_DISABLED' using errcode='22023';end if;
 if jsonb_typeof(p_receipt) is distinct from 'object' or p_receipt->'signatureVerified' is distinct from 'true'::jsonb or p_receipt->'providerVerified' is distinct from 'true'::jsonb or p_receipt->'taxVerified' is distinct from 'true'::jsonb or p_receipt->'livemode' is distinct from 'true'::jsonb or p_receipt->>'billingReason' is distinct from 'subscription_create' then raise exception 'V21_VERIFICATION_REQUIRED';end if;
 select * into strict o from codezero_private.pricing_v21_live_orders where id=(p_receipt->>'orderId')::uuid and organization_id=(p_receipt->>'organizationId')::uuid for update;
 start_at:=to_timestamp((p_receipt->>'periodStart')::bigint);end_at:=to_timestamp((p_receipt->>'periodEnd')::bigint);ev:=(p_receipt->>'eventCreated')::bigint;
 if o.status not in ('session_bound','paid') or o.stripe_session_id is null or o.stripe_session_id is distinct from p_receipt->>'sessionId' or o.stripe_customer_id is distinct from p_receipt->>'customerId' or o.stripe_price_id is distinct from p_receipt->>'priceId' or o.seats is distinct from (p_receipt->>'quantity')::int or o.unit_amount_cents is distinct from (p_receipt->>'unitAmountCents')::int or o.billing_interval is distinct from p_receipt->>'interval' or (o.stripe_subscription_id is not null and o.stripe_subscription_id is distinct from p_receipt->>'subscriptionId') or o.consent_at>o.created_at or start_at is null or end_at is null or ev is null or ev<=0 or ev>extract(epoch from now()+interval '5 minutes') or start_at>now() or end_at<=now() or end_at>start_at+interval '370 days' then raise exception 'V21_BOUND_ORDER_MISMATCH';end if;
 select * into r from codezero_private.pricing_v21_live_receipts where event_id=p_receipt->>'eventId' or invoice_id=p_receipt->>'invoiceId';
 if found then
  if r.order_id<>o.id or r.invoice_id is distinct from p_receipt->>'invoiceId' or r.stripe_subscription_id is distinct from p_receipt->>'subscriptionId' or r.stripe_payment_intent_id is distinct from p_receipt->>'paymentIntentId' or r.stripe_charge_id is distinct from p_receipt->>'chargeId' or r.tax_cents is distinct from (p_receipt->>'taxCents')::bigint or r.paid_cents is distinct from (p_receipt->>'amountPaidCents')::bigint or r.period_start<>start_at or r.period_end<>end_at or not exists(select 1 from codezero_private.pricing_v21_live_licenses l where l.order_id=o.id and l.invoice_id=r.invoice_id) then raise exception 'V21_RECEIPT_CONFLICT';end if;
  return jsonb_build_object('outcome','duplicate','orderId',o.id,'invoiceId',r.invoice_id);
 end if;
 if o.status<>'session_bound' or exists(select 1 from codezero_private.pricing_v21_live_receipts x where x.order_id=o.id) then raise exception 'V21_INITIAL_ONLY';end if;
 update codezero_private.pricing_v21_live_orders set stripe_subscription_id=p_receipt->>'subscriptionId' where id=o.id;
 insert into codezero_private.pricing_v21_live_receipts(event_id,invoice_id,order_id,organization_id,stripe_customer_id,stripe_session_id,stripe_subscription_id,stripe_price_id,seats,unit_amount_cents,tax_cents,paid_cents,period_start,period_end,provider_event_created,signature_verified,provider_verified,tax_verified,stripe_payment_intent_id,stripe_charge_id)
 values(p_receipt->>'eventId',p_receipt->>'invoiceId',o.id,o.organization_id,o.stripe_customer_id,o.stripe_session_id,p_receipt->>'subscriptionId',o.stripe_price_id,o.seats,o.unit_amount_cents,(p_receipt->>'taxCents')::bigint,(p_receipt->>'amountPaidCents')::bigint,start_at,end_at,ev,true,true,true,p_receipt->>'paymentIntentId',p_receipt->>'chargeId');
 outcome:=codezero_private.pricing_v21_live_activate(p_receipt->>'invoiceId');
 if outcome<>'license_active' then raise exception 'V21_ACTIVATION_FAILED';end if;
 -- The license pool becomes active atomically. Employees are assigned separately by their authorized administrator.
 return jsonb_build_object('outcome',outcome,'orderId',o.id,'invoiceId',p_receipt->>'invoiceId');
end $$;
create function public.pricing_v21_live_accept_initial(p_receipt jsonb)
returns jsonb language sql security invoker set search_path='' as $$ select codezero_private.pricing_v21_live_accept_initial(p_receipt); $$;
revoke all on function codezero_private.pricing_v21_live_payment_order(uuid,uuid),public.pricing_v21_live_payment_order(uuid,uuid),codezero_private.pricing_v21_live_accept_initial(jsonb),public.pricing_v21_live_accept_initial(jsonb) from public,anon,authenticated,service_role,authenticator;
grant execute on function codezero_private.pricing_v21_live_payment_order(uuid,uuid),public.pricing_v21_live_payment_order(uuid,uuid),codezero_private.pricing_v21_live_accept_initial(jsonb),public.pricing_v21_live_accept_initial(jsonb) to service_role;
commit;