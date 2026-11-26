-- QA ONLY: garciloga-qa / lfbviwinvgcydgcpfezp. Private transactional receipt readback.
begin;
create function codezero_private.pricing_v21_qa_persist_initial(
 p_order uuid,p_org uuid,p_event text,p_invoice text,p_customer text,p_price text,p_session text,p_subscription text,p_seats integer,p_unit integer,p_tax bigint,p_paid bigint,p_start timestamptz,p_end timestamptz
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare outcome text; r public.commercial_pricing_v21_qa_receipts%rowtype; o public.commercial_pricing_v21_qa_orders%rowtype;
begin
 outcome:=codezero_private.pricing_v21_qa_reconcile_consented_initial(p_order,p_org,p_event,p_invoice,p_customer,p_price,p_session,p_subscription,p_seats,p_unit,p_tax,p_paid,p_start,p_end);
 if outcome not in ('paid_pending_entitlements','duplicate') then raise exception 'QA_NOT_PERSISTED' using errcode='22023'; end if;
 select * into r from public.commercial_pricing_v21_qa_receipts where invoice_id=p_invoice and order_id=p_order and organization_id=p_org;
 if not found or r.livemode or r.grants_entitlements or (r.stripe_customer_id,r.stripe_price_id,r.stripe_session_id,r.stripe_subscription_id,r.seats,r.unit_amount_cents,r.tax_cents,r.amount_paid_cents,r.period_start,r.period_end) is distinct from (p_customer,p_price,p_session,p_subscription,p_seats,p_unit,p_tax,p_paid,p_start,p_end) then raise exception 'QA_RECEIPT_READBACK_MISMATCH' using errcode='22023'; end if;
 select * into o from public.commercial_pricing_v21_qa_orders where id=p_order and organization_id=p_org;
 if not found or o.status<>'paid_pending_entitlements' or o.paid_through is distinct from p_end or o.livemode or o.grants_entitlements then raise exception 'QA_ORDER_READBACK_MISMATCH' using errcode='22023'; end if;
 return jsonb_build_object('outcome',outcome,'orderId',r.order_id,'organizationId',r.organization_id,'invoiceId',r.invoice_id,'eventId',r.event_id,'customerId',r.stripe_customer_id,'priceId',r.stripe_price_id,'sessionId',r.stripe_session_id,'subscriptionId',r.stripe_subscription_id,'quantity',r.seats,'unitAmountCents',r.unit_amount_cents,'taxCents',r.tax_cents,'amountPaidCents',r.amount_paid_cents,'periodStart',extract(epoch from r.period_start)::bigint,'periodEnd',extract(epoch from r.period_end)::bigint,'grantsEntitlements',false);
end $$;
revoke all on function codezero_private.pricing_v21_qa_persist_initial(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz) from public,anon,authenticated,service_role;
commit;