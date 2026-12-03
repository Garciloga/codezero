-- QA ONLY: garciloga-qa / lfbviwinvgcydgcpfezp.
begin;
create role garciloga_v21_qa_checkout_writer nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role garciloga_v21_qa_checkout nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant garciloga_v21_qa_checkout_writer,garciloga_v21_qa_checkout to postgres with set true;
grant usage on schema public,codezero_private to garciloga_v21_qa_checkout_writer;
grant usage on schema codezero_private to garciloga_v21_qa_checkout;
grant select on public.commercial_pricing_v21_qa_orders to garciloga_v21_qa_checkout_writer;
create policy v21_checkout_read on public.commercial_pricing_v21_qa_orders for select to garciloga_v21_qa_checkout_writer using (not livemode and not grants_entitlements);
grant select on public.commercial_pricing_v21_qa_order_consents to garciloga_v21_qa_checkout_writer;
create policy v21_checkout_read on public.commercial_pricing_v21_qa_order_consents for select to garciloga_v21_qa_checkout_writer using (test_only);
grant select on public.commercial_pricing_v21_qa_customer_bindings to garciloga_v21_qa_checkout_writer;
create policy v21_checkout_read on public.commercial_pricing_v21_qa_customer_bindings for select to garciloga_v21_qa_checkout_writer using (not livemode and not grants_entitlements);
grant select on public.commercial_pricing_v21_qa_provider_bindings to garciloga_v21_qa_checkout_writer;
create policy v21_checkout_read on public.commercial_pricing_v21_qa_provider_bindings for select to garciloga_v21_qa_checkout_writer using (not livemode and not grants_entitlements and not checkout_enabled);
grant select(id,active),update(id) on public.organizations to garciloga_v21_qa_checkout_writer;
create policy v21_checkout_org_read on public.organizations for select to garciloga_v21_qa_checkout_writer using (active and exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings b where b.organization_id=organizations.id));
-- UPDATE privilege is needed for SELECT FOR UPDATE. No row may be changed.
create policy v21_checkout_org_lock on public.organizations for update to garciloga_v21_qa_checkout_writer using (active and exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings b where b.organization_id=organizations.id)) with check (false);
grant select(organization_id,user_id,active,role) on public.organization_memberships to garciloga_v21_qa_checkout_writer;
create policy v21_checkout_eligibility on public.organization_memberships for select to garciloga_v21_qa_checkout_writer using (exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings b where b.organization_id=organization_memberships.organization_id));
grant select(organization_id,enabled) on public.platform_internal_organizations to garciloga_v21_qa_checkout_writer;
create policy v21_checkout_eligibility on public.platform_internal_organizations for select to garciloga_v21_qa_checkout_writer using (exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings b where b.organization_id=platform_internal_organizations.organization_id));
grant select(organization_id,active,valid_until) on public.organization_contracts to garciloga_v21_qa_checkout_writer;
create policy v21_checkout_eligibility on public.organization_contracts for select to garciloga_v21_qa_checkout_writer using (exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings b where b.organization_id=organization_contracts.organization_id));
grant select(organization_id,free_organization_id) on public.company_seat_orders to garciloga_v21_qa_checkout_writer;
create policy v21_checkout_eligibility on public.company_seat_orders for select to garciloga_v21_qa_checkout_writer using (exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings b where b.organization_id=company_seat_orders.organization_id or b.organization_id=company_seat_orders.free_organization_id));
grant insert(organization_id,actor_id,request_key,catalog_version,plan_key,billing_interval,seats,unit_amount_cents,stripe_customer_id,stripe_price_id),update(stripe_session_id,status) on public.commercial_pricing_v21_qa_orders to garciloga_v21_qa_checkout_writer;
create policy v21_checkout_insert on public.commercial_pricing_v21_qa_orders for insert to garciloga_v21_qa_checkout_writer with check (not livemode and not grants_entitlements and status='reserved' and stripe_session_id is null and stripe_subscription_id is null);
create policy v21_checkout_bind on public.commercial_pricing_v21_qa_orders for update to garciloga_v21_qa_checkout_writer using (not livemode and not grants_entitlements and status='reserved') with check (not livemode and not grants_entitlements and status='session_bound' and stripe_session_id is not null and stripe_subscription_id is null);
grant insert(order_id,consent_version) on public.commercial_pricing_v21_qa_order_consents to garciloga_v21_qa_checkout_writer;
create policy v21_checkout_consent on public.commercial_pricing_v21_qa_order_consents for insert to garciloga_v21_qa_checkout_writer with check (test_only and exists(select 1 from public.commercial_pricing_v21_qa_orders o where o.id=order_id and o.status='reserved'));
grant execute on function codezero_private.pricing_v21_qa_reserve_order(uuid,uuid,uuid,text,text,integer,text),codezero_private.pricing_v21_qa_bind_session(uuid,uuid,uuid,text,text,text,integer,integer) to garciloga_v21_qa_checkout_writer;
create function codezero_private.pricing_v21_qa_checkout_reserve(p_org uuid,p_actor uuid,p_request uuid,p_plan text,p_interval text,p_seats integer,p_consent text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare oid uuid; o public.commercial_pricing_v21_qa_orders%rowtype;
begin
 oid:=codezero_private.pricing_v21_qa_reserve_order(p_org,p_actor,p_request,p_plan,p_interval,p_seats,p_consent);
 select * into strict o from public.commercial_pricing_v21_qa_orders where id=oid and organization_id=p_org and actor_id=p_actor;
 if o.status not in ('reserved','session_bound') or (o.status='reserved' and o.created_at<now()-interval '20 hours') or exists(select 1 from public.commercial_pricing_v21_qa_tax_review r where r.order_id=o.id) then raise exception 'QA_ORDER_REVIEW_REQUIRED' using errcode='22023';end if;
 return jsonb_build_object('id',o.id,'actorId',o.actor_id,'organizationId',o.organization_id,'requestKey',o.request_key,'catalogVersion',o.catalog_version,'plan',o.plan_key,'interval',o.billing_interval,'seats',o.seats,'unitAmountCents',o.unit_amount_cents,'customerId',o.stripe_customer_id,'priceId',o.stripe_price_id,'sessionId',o.stripe_session_id,'status',o.status,'livemode',false,'grantsEntitlements',false,'consentVerified',true,'managerVerified',true,'internalOrganization',false,'legacyClear',true);
end $$;
grant select(order_id) on public.commercial_pricing_v21_qa_tax_review to garciloga_v21_qa_checkout_writer;
create policy v21_checkout_tax_read on public.commercial_pricing_v21_qa_tax_review for select to garciloga_v21_qa_checkout_writer using (not livemode and not grants_entitlements);
create function codezero_private.pricing_v21_qa_checkout_bind(p_order uuid,p_org uuid,p_actor uuid,p_session text,p_customer text,p_price text,p_seats integer,p_unit integer)
returns text language sql security definer set search_path='' as $$
 select codezero_private.pricing_v21_qa_bind_session(p_order,p_org,p_actor,p_session,p_customer,p_price,p_seats,p_unit);
$$;
grant create on schema codezero_private to garciloga_v21_qa_checkout_writer;
alter function codezero_private.pricing_v21_qa_checkout_reserve(uuid,uuid,uuid,text,text,integer,text) owner to garciloga_v21_qa_checkout_writer;
alter function codezero_private.pricing_v21_qa_checkout_bind(uuid,uuid,uuid,text,text,text,integer,integer) owner to garciloga_v21_qa_checkout_writer;
revoke create on schema codezero_private from garciloga_v21_qa_checkout_writer;
revoke all on function codezero_private.pricing_v21_qa_checkout_reserve(uuid,uuid,uuid,text,text,integer,text),codezero_private.pricing_v21_qa_checkout_bind(uuid,uuid,uuid,text,text,text,integer,integer) from public,anon,authenticated,service_role,authenticator;
grant execute on function codezero_private.pricing_v21_qa_checkout_reserve(uuid,uuid,uuid,text,text,integer,text),codezero_private.pricing_v21_qa_checkout_bind(uuid,uuid,uuid,text,text,text,integer,integer) to garciloga_v21_qa_checkout;
commit;