-- QA ONLY: garciloga-qa / lfbviwinvgcydgcpfezp.
-- Privileged entry point for a future trusted initial-invoice adapter. No app execute grant.
begin;
create function codezero_private.pricing_v21_qa_reconcile_bound_initial(
 p_order uuid,p_org uuid,p_event text,p_invoice text,p_customer text,p_price text,
 p_session text,p_subscription text,p_seats integer,p_unit integer,p_tax bigint,p_paid bigint,
 p_start timestamptz,p_end timestamptz
) returns text language plpgsql security invoker set search_path='' as $$
declare o public.commercial_pricing_v21_qa_orders%rowtype;
begin
 select * into o from public.commercial_pricing_v21_qa_orders where id=p_order for update;
 if not found or o.organization_id is distinct from p_org then raise exception 'QA_ORDER_MISMATCH' using errcode='22023'; end if;
 if not exists(select 1 from public.commercial_pricing_v21_qa_provider_bindings b
 where (b.catalog_version,b.plan_key,b.billing_interval,b.unit_amount_cents,b.stripe_price_id)=(o.catalog_version,o.plan_key,o.billing_interval,o.unit_amount_cents,o.stripe_price_id)
 and b.stripe_price_id=p_price and not b.livemode and not b.checkout_enabled and not b.grants_entitlements)
 then raise exception 'QA_PROVIDER_BINDING_REQUIRED' using errcode='22023'; end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=o.actor_id and m.active and m.role in ('owner','admin')) then raise exception 'QA_ACTOR_NOT_AUTHORIZED' using errcode='42501'; end if;
 if exists(select 1 from public.platform_internal_organizations i where i.organization_id=p_org and i.enabled) then raise exception 'QA_INTERNAL_POLICY_PRESERVED' using errcode='22023'; end if;
 if exists(select 1 from public.organization_contracts c where c.organization_id=p_org and c.active and c.valid_until>now())
 or exists(select 1 from public.company_seat_orders c where c.organization_id=p_org or c.free_organization_id=p_org)
 then raise exception 'QA_LEGACY_CONTRACT_PRESENT' using errcode='22023'; end if;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id<>p_org and q.stripe_customer_id=o.stripe_customer_id)
 then raise exception 'QA_CUSTOMER_TENANT_CONFLICT' using errcode='22023'; end if;
 -- Initial-invoice path permits an exact replay, not a later billing period.
 if o.paid_through is not null and not exists(select 1 from public.commercial_pricing_v21_qa_receipts r where r.order_id=o.id and r.invoice_id=p_invoice and r.period_end=p_end)
 then raise exception 'QA_INITIAL_INVOICE_ONLY' using errcode='22023'; end if;
 return codezero_private.pricing_v21_reconcile_qa(p_order,p_org,p_event,p_invoice,p_customer,p_price,p_session,p_subscription,p_seats,p_unit,p_tax,p_paid,p_start,p_end);
end $$;
revoke all on function codezero_private.pricing_v21_qa_reconcile_bound_initial(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz) from public,anon,authenticated,service_role;
commit;