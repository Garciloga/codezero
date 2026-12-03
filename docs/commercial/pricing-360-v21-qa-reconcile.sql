-- QA ONLY: garciloga-qa (lfbviwinvgcydgcpfezp).
-- Privileged fixture/reconciliation core, deliberately not callable by application roles.
begin;
create function codezero_private.pricing_v21_reconcile_qa(
 p_order uuid,p_org uuid,p_event text,p_invoice text,p_customer text,p_price text,
 p_session text,p_subscription text,p_seats integer,p_unit integer,p_tax bigint,p_paid bigint,
 p_start timestamptz,p_end timestamptz
) returns text language plpgsql security invoker set search_path='' as $$
declare
 o public.commercial_pricing_v21_qa_orders%rowtype;
 r public.commercial_pricing_v21_qa_receipts%rowtype;
begin
 -- The caller must be a trusted provider adapter after signature and provider readback.
 -- In this phase EXECUTE is denied to every application role, including service_role.
 if p_order is null or p_org is null or p_event is null or p_invoice is null
 or p_customer is null or p_price is null or p_session is null or p_subscription is null
 or p_seats is null or p_unit is null or p_tax is null or p_paid is null or p_start is null or p_end is null
 then raise exception 'QA_EVIDENCE_INCOMPLETE' using errcode='22023'; end if;
 select * into o from public.commercial_pricing_v21_qa_orders where id=p_order for update;
 if not found or o.organization_id<>p_org then raise exception 'QA_ORDER_MISMATCH' using errcode='22023'; end if;
 if o.livemode or o.grants_entitlements or o.catalog_version<>'2026-11-26-v2.1'
 or o.status not in ('session_bound','paid_pending_entitlements')
 or (o.stripe_customer_id,o.stripe_price_id,o.stripe_session_id,o.seats,o.unit_amount_cents)
 is distinct from (p_customer,p_price,p_session,p_seats,p_unit)
 or (o.stripe_subscription_id is not null and o.stripe_subscription_id<>p_subscription)
 or p_event !~ '^evt_[A-Za-z0-9]+$' or p_invoice !~ '^in_[A-Za-z0-9]+$'
 or p_session !~ '^cs_test_[A-Za-z0-9]+$' or p_subscription !~ '^sub_[A-Za-z0-9]+$'
 then raise exception 'QA_BINDING_MISMATCH' using errcode='22023'; end if;
 if p_tax<0 or p_paid<=0 or p_paid<>o.base_amount_cents+p_tax or p_end<=p_start
 then raise exception 'QA_AMOUNT_OR_PERIOD_MISMATCH' using errcode='22023'; end if;
 -- Locking the order serializes reconciliation for this order.
 -- A replay is successful only for the identical invoice/period/identity and amounts.
 select * into r from public.commercial_pricing_v21_qa_receipts where event_id=p_event or invoice_id=p_invoice order by event_id limit 1;
 if found then
  if (r.invoice_id,r.order_id,r.organization_id,r.stripe_customer_id,r.stripe_price_id,r.stripe_session_id,r.stripe_subscription_id,r.seats,r.unit_amount_cents,r.tax_cents,r.amount_paid_cents,r.period_start,r.period_end)
  is distinct from (p_invoice,p_order,p_org,p_customer,p_price,p_session,p_subscription,p_seats,p_unit,p_tax,p_paid,p_start,p_end)
  or exists(select 1 from public.commercial_pricing_v21_qa_receipts x where x.event_id=p_event and x.invoice_id<>p_invoice)
  then raise exception 'QA_RECEIPT_CONFLICT' using errcode='22023'; end if;
  return 'duplicate';
 end if;
 if o.paid_through is not null and p_end<=o.paid_through then return 'stale_period'; end if;
 if p_start>now() or p_end<=now() or (o.paid_through is not null and p_start<o.paid_through)
 then raise exception 'QA_PERIOD_NOT_CURRENT_OR_OVERLAP' using errcode='22023'; end if;
 -- Any insertion failure rolls back the preceding order update in the same statement/transaction.
 update public.commercial_pricing_v21_qa_orders
 set stripe_subscription_id=p_subscription,status='paid_pending_entitlements',paid_through=p_end where id=p_order;
 insert into public.commercial_pricing_v21_qa_receipts(event_id,invoice_id,order_id,organization_id,stripe_customer_id,stripe_price_id,stripe_session_id,stripe_subscription_id,seats,unit_amount_cents,tax_cents,amount_paid_cents,period_start,period_end)
 values(p_event,p_invoice,p_order,p_org,p_customer,p_price,p_session,p_subscription,p_seats,p_unit,p_tax,p_paid,p_start,p_end);
 return 'paid_pending_entitlements';
end $$;
revoke all on function codezero_private.pricing_v21_reconcile_qa(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz) from public,anon,authenticated,service_role;
commit;
