-- QA ONLY: garciloga-qa / lfbviwinvgcydgcpfezp. No app writes or effective grants.
begin;
create table public.commercial_pricing_v21_qa_order_consents (
 order_id uuid primary key references public.commercial_pricing_v21_qa_orders(id),
 consent_version text not null check(consent_version='qa-v21-test-only-2026-11-26'),
 accepted_at timestamptz not null default now(),
 test_only boolean not null default true check(test_only)
);
alter table public.commercial_pricing_v21_qa_order_consents enable row level security;
revoke all on public.commercial_pricing_v21_qa_order_consents from public,anon,authenticated,service_role;
grant select on public.commercial_pricing_v21_qa_order_consents to service_role;
create function codezero_private.pricing_v21_qa_reserve_order(p_org uuid,p_actor uuid,p_request uuid,p_plan text,p_interval text,p_seats integer,p_consent text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare o public.commercial_pricing_v21_qa_orders%rowtype; b public.commercial_pricing_v21_qa_provider_bindings%rowtype; customer text;
begin
 if p_org is null or p_actor is null or p_request is null or p_seats is null or p_seats not between 5 and 999 or p_consent is distinct from 'qa-v21-test-only-2026-11-26' then raise exception 'QA_INVALID_RESERVATION' using errcode='22023'; end if;
 perform 1 from public.organizations where id=p_org for update;
 if not found then raise exception 'QA_ORGANIZATION_MISSING' using errcode='22023'; end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in ('owner','admin')) then raise exception 'QA_ACTOR_NOT_AUTHORIZED' using errcode='42501'; end if;
 if exists(select 1 from public.platform_internal_organizations i where i.organization_id=p_org and i.enabled) then raise exception 'QA_INTERNAL_POLICY_PRESERVED' using errcode='22023'; end if;
 if exists(select 1 from public.organization_contracts c where c.organization_id=p_org and c.active and c.valid_until>now()) or exists(select 1 from public.company_seat_orders c where c.organization_id=p_org or c.free_organization_id=p_org) then raise exception 'QA_LEGACY_CONTRACT_PRESENT' using errcode='22023'; end if;
 select stripe_customer_id into customer from public.commercial_pricing_v21_qa_customer_bindings where organization_id=p_org and not livemode and not grants_entitlements;
 if not found then raise exception 'QA_CUSTOMER_BINDING_REQUIRED' using errcode='22023'; end if;
 select * into b from public.commercial_pricing_v21_qa_provider_bindings where catalog_version='2026-11-26-v2.1' and plan_key=p_plan and billing_interval=p_interval and not livemode and not checkout_enabled and not grants_entitlements;
 if not found then raise exception 'QA_PROVIDER_BINDING_REQUIRED' using errcode='22023'; end if;
 select * into o from public.commercial_pricing_v21_qa_orders where request_key=p_request;
 if found then
  if (o.organization_id,o.actor_id,o.plan_key,o.billing_interval,o.seats,o.stripe_customer_id,o.stripe_price_id,o.unit_amount_cents) is distinct from (p_org,p_actor,p_plan,p_interval,p_seats,customer,b.stripe_price_id,b.unit_amount_cents) or not exists(select 1 from public.commercial_pricing_v21_qa_order_consents c where c.order_id=o.id and c.consent_version=p_consent and c.test_only) then raise exception 'QA_REQUEST_CONFLICT' using errcode='22023'; end if;
  return o.id;
 end if;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=p_org and q.status in ('reserved','session_bound','paid_pending_entitlements','payment_failed')) then raise exception 'QA_OPEN_ORDER_EXISTS' using errcode='22023'; end if;
 insert into public.commercial_pricing_v21_qa_orders(organization_id,actor_id,request_key,catalog_version,plan_key,billing_interval,seats,unit_amount_cents,stripe_customer_id,stripe_price_id) values(p_org,p_actor,p_request,b.catalog_version,p_plan,p_interval,p_seats,b.unit_amount_cents,customer,b.stripe_price_id) returning * into o;
 insert into public.commercial_pricing_v21_qa_order_consents(order_id,consent_version) values(o.id,p_consent);
 return o.id;
end $$;
revoke all on function codezero_private.pricing_v21_qa_reserve_order(uuid,uuid,uuid,text,text,integer,text) from public,anon,authenticated,service_role;
create function codezero_private.pricing_v21_qa_bind_session(p_order uuid,p_org uuid,p_actor uuid,p_session text,p_customer text,p_price text,p_seats integer,p_unit integer)
returns text language plpgsql security invoker set search_path='' as $$
declare o public.commercial_pricing_v21_qa_orders%rowtype;
begin
 if p_session is null or p_session !~ '^cs_test_[A-Za-z0-9]+$' then raise exception 'QA_INVALID_SESSION' using errcode='22023'; end if;
 perform 1 from public.organizations where id=p_org for update;
 select * into o from public.commercial_pricing_v21_qa_orders where id=p_order for update;
 if not found or (o.organization_id,o.actor_id,o.stripe_customer_id,o.stripe_price_id,o.seats,o.unit_amount_cents) is distinct from (p_org,p_actor,p_customer,p_price,p_seats,p_unit) then raise exception 'QA_ORDER_MISMATCH' using errcode='22023'; end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in ('owner','admin')) then raise exception 'QA_ACTOR_NOT_AUTHORIZED' using errcode='42501'; end if;
 if exists(select 1 from public.platform_internal_organizations i where i.organization_id=p_org and i.enabled) or exists(select 1 from public.organization_contracts c where c.organization_id=p_org and c.active and c.valid_until>now()) or exists(select 1 from public.company_seat_orders c where c.organization_id=p_org or c.free_organization_id=p_org) then raise exception 'QA_ORGANIZATION_NOT_ELIGIBLE' using errcode='22023'; end if;
 if not exists(select 1 from public.commercial_pricing_v21_qa_order_consents c where c.order_id=o.id and c.test_only) or not exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings c where c.organization_id=p_org and c.stripe_customer_id=p_customer and not c.livemode) or not exists(select 1 from public.commercial_pricing_v21_qa_provider_bindings b where (b.catalog_version,b.plan_key,b.billing_interval,b.unit_amount_cents,b.stripe_price_id)=(o.catalog_version,o.plan_key,o.billing_interval,o.unit_amount_cents,o.stripe_price_id) and not b.livemode) then raise exception 'QA_BINDING_EVIDENCE_REQUIRED' using errcode='22023'; end if;
 if o.status='session_bound' and o.stripe_session_id=p_session then return 'already_bound'; end if;
 if o.status<>'reserved' or o.stripe_session_id is not null then raise exception 'QA_SESSION_CONFLICT' using errcode='22023'; end if;
 update public.commercial_pricing_v21_qa_orders set stripe_session_id=p_session,status='session_bound' where id=p_order;
 return 'session_bound';
end $$;
revoke all on function codezero_private.pricing_v21_qa_bind_session(uuid,uuid,uuid,text,text,text,integer,integer) from public,anon,authenticated,service_role;
commit;