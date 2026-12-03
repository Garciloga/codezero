-- QA ONLY: garciloga-qa / lfbviwinvgcydgcpfezp.
begin;
create function codezero_private.pricing_v21_qa_webhook_order(p_order uuid,p_org uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',o.id,'organizationId',o.organization_id,'actorId',o.actor_id,'catalogVersion',o.catalog_version,'plan',o.plan_key,'interval',o.billing_interval,'seats',o.seats,'unitAmountCents',o.unit_amount_cents,'customerId',o.stripe_customer_id,'priceId',o.stripe_price_id,'sessionId',o.stripe_session_id,'subscriptionId',o.stripe_subscription_id,'status',o.status,'livemode',false,'grantsEntitlements',false,'consentVerified',true,'managerVerified',true,'internalOrganization',false,'legacyClear',true)
 from public.commercial_pricing_v21_qa_orders o
 where o.id=p_order and o.organization_id=p_org and o.catalog_version='2026-11-26-v2.1' and o.status in ('session_bound','paid_pending_entitlements') and o.stripe_session_id is not null and not o.livemode and not o.grants_entitlements
 and exists(select 1 from public.commercial_pricing_v21_qa_order_consents c where c.order_id=o.id and c.test_only and c.consent_version='qa-v21-test-only-2026-11-26' and c.accepted_at>=o.created_at and c.accepted_at<=now())
 and exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings c where c.organization_id=o.organization_id and c.stripe_customer_id=o.stripe_customer_id and not c.livemode and not c.grants_entitlements)
 and exists(select 1 from public.commercial_pricing_v21_qa_provider_bindings b where (b.catalog_version,b.plan_key,b.billing_interval,b.unit_amount_cents,b.stripe_price_id)=(o.catalog_version,o.plan_key,o.billing_interval,o.unit_amount_cents,o.stripe_price_id) and not b.livemode and not b.checkout_enabled and not b.grants_entitlements)
 and exists(select 1 from public.organization_memberships m where m.organization_id=o.organization_id and m.user_id=o.actor_id and m.active and m.role in ('owner','admin'))
 and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=o.organization_id and i.enabled)
 and not exists(select 1 from public.organization_contracts c where c.organization_id=o.organization_id and c.active and c.valid_until>now())
 and not exists(select 1 from public.company_seat_orders c where c.organization_id=o.organization_id or c.free_organization_id=o.organization_id)
 and not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id<>o.organization_id and q.stripe_customer_id=o.stripe_customer_id);
$$;
grant create on schema codezero_private to garciloga_v21_qa_receipt_writer;
alter function codezero_private.pricing_v21_qa_webhook_order(uuid,uuid) owner to garciloga_v21_qa_receipt_writer;
revoke create on schema codezero_private from garciloga_v21_qa_receipt_writer;
revoke all on function codezero_private.pricing_v21_qa_webhook_order(uuid,uuid) from public,anon,authenticated,service_role,authenticator;
grant execute on function codezero_private.pricing_v21_qa_webhook_order(uuid,uuid) to garciloga_v21_qa_webhook;
commit;