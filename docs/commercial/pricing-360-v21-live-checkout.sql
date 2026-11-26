-- Staged SQL, with purchasing disabled by default.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
alter table codezero_private.pricing_v21_live_release
  add column checkout_enabled boolean not null default false check (not checkout_enabled or activation_enabled);
create table codezero_private.pricing_v21_live_customer_bindings (
  organization_id uuid primary key references public.organizations(id),
  stripe_customer_id text not null unique check (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  billing_country text not null check (billing_country='MX'),
  verified_by uuid not null references auth.users(id),
  verified_at timestamptz not null default now()
);
alter table codezero_private.pricing_v21_live_customer_bindings enable row level security;
revoke all on codezero_private.pricing_v21_live_customer_bindings from public,anon,authenticated,service_role,authenticator;

create function codezero_private.pricing_v21_live_checkout_lock(p_org uuid,p_actor uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'V21_SERVICE_REQUIRED' using errcode='42501';end if;
  perform 1 from codezero_private.pricing_v21_live_release where singleton and checkout_enabled and activation_enabled for share;
  if not found then raise exception 'V21_CHECKOUT_DISABLED' using errcode='22023';end if;
  perform 1 from public.organizations where id=p_org and active for update;
  if not found or not coalesce(codezero_private.commercial_admin(p_org,p_actor),false)
    or codezero_private.platform_internal_org(p_org)
    or exists(select 1 from public.organization_contracts where organization_id=p_org and active and valid_until>now())
    or exists(select 1 from public.company_seat_orders where organization_id=p_org or free_organization_id=p_org)
    or exists(select 1 from public.enterprise_live_license_grants where organization_id=p_org and status='active' and paid_until>now())
    or exists(select 1 from codezero_private.pricing_v21_live_orders where organization_id=p_org and status in ('paid','suspended'))
  then raise exception 'V21_CHECKOUT_INELIGIBLE' using errcode='42501';end if;
  if (select count(*) from codezero_private.pricing_v21_live_module_rules where certified)<>35
    or exists(select 1 from codezero_private.pricing_v21_live_module_rules where not certified)
    or (select count(*) from codezero_private.pricing_v21_live_prices where enabled)<>6
  then raise exception 'V21_CHECKOUT_NOT_CERTIFIED' using errcode='22023';end if;
end $$;
revoke all on function codezero_private.pricing_v21_live_checkout_lock(uuid,uuid) from public,anon,authenticated,service_role,authenticator;

create function codezero_private.pricing_v21_live_checkout_reserve(p_org uuid,p_actor uuid,p_request uuid,p_plan text,p_interval text,p_seats int,p_consent text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  o codezero_private.pricing_v21_live_orders;
  s codezero_private.pricing_v21_live_prices;
  customer text;
  deadline bigint;
begin
  perform codezero_private.pricing_v21_live_checkout_lock(p_org,p_actor);
  if p_request is null or p_seats is null or p_seats not between 5 and 999
    or p_consent is distinct from 'pricing-v21-mxn-recurring-2026-11-26'
  then raise exception 'V21_SELECTION_INVALID' using errcode='22023';end if;
  if exists(select 1 from codezero_private.pricing_v21_live_orders
    where request_key=p_request and organization_id=p_org and actor_id=p_actor and status='expired')
  then raise exception 'V21_ORDER_EXPIRED' using errcode='22023';end if;
  select stripe_customer_id into strict customer from codezero_private.pricing_v21_live_customer_bindings where organization_id=p_org for share;
  select * into strict s from codezero_private.pricing_v21_live_prices where plan_key=p_plan and billing_interval=p_interval and enabled for share;
  select * into o from codezero_private.pricing_v21_live_orders where organization_id=p_org and status in ('reserved','session_bound') for update;
  if not found then
    begin
      insert into codezero_private.pricing_v21_live_orders(organization_id,actor_id,request_key,stripe_customer_id,stripe_price_id,
        plan_key,billing_interval,unit_amount_cents,seats,consent_version,consent_at)
      values(p_org,p_actor,p_request,customer,s.stripe_price_id,p_plan,p_interval,s.unit_amount_cents,p_seats,p_consent,now()) returning * into o;
    exception when unique_violation then raise exception 'V21_ORDER_REVIEW_REQUIRED' using errcode='22023';end;
  end if;
  deadline:=floor(extract(epoch from o.created_at+interval '2 hours'))::bigint;
  if (o.actor_id,o.request_key,o.stripe_price_id,o.seats,o.consent_version,o.stripe_customer_id)
    is distinct from (p_actor,p_request,s.stripe_price_id,p_seats,p_consent,customer)
    or deadline<=extract(epoch from now()) then raise exception 'V21_ORDER_REVIEW_REQUIRED' using errcode='22023';end if;
  return jsonb_build_object('id',o.id,'organizationId',p_org,'actorId',p_actor,'requestKey',p_request,'plan',p_plan,
    'interval',p_interval,'seats',p_seats,'consentVersion',p_consent,'priceId',s.stripe_price_id,'unitAmountCents',s.unit_amount_cents,
    'customerId',customer,'sessionId',o.stripe_session_id,'status',o.status,'expiresAt',deadline);
end $$;

create function codezero_private.pricing_v21_live_checkout_bind(p_order uuid,p_org uuid,p_actor uuid,p_session text)
returns text language plpgsql security definer set search_path='' as $$
declare o codezero_private.pricing_v21_live_orders;
begin
  perform codezero_private.pricing_v21_live_checkout_lock(p_org,p_actor);
  if p_session is null or p_session !~ '^cs_live_[A-Za-z0-9]+$' then raise exception 'V21_SESSION_INVALID' using errcode='22023';end if;
  select * into strict o from codezero_private.pricing_v21_live_orders where id=p_order and organization_id=p_org and actor_id=p_actor for update;
  if o.created_at+interval '2 hours'<=now() or not exists(select 1 from codezero_private.pricing_v21_live_customer_bindings
      where organization_id=p_org and stripe_customer_id=o.stripe_customer_id)
  then raise exception 'V21_ORDER_REVIEW_REQUIRED' using errcode='22023';end if;
  if o.status='session_bound' and o.stripe_session_id=p_session then return 'already_bound';end if;
  if o.status<>'reserved' or o.stripe_session_id is not null then raise exception 'V21_ORDER_REVIEW_REQUIRED' using errcode='22023';end if;
  update codezero_private.pricing_v21_live_orders set stripe_session_id=p_session,status='session_bound' where id=p_order and organization_id=p_org;
  return 'bound';
end $$;

create function public.pricing_v21_live_checkout_reserve(p_org uuid,p_actor uuid,p_request uuid,p_plan text,p_interval text,p_seats int,p_consent text)
returns jsonb language sql security invoker set search_path='' as $$
  select codezero_private.pricing_v21_live_checkout_reserve(p_org,p_actor,p_request,p_plan,p_interval,p_seats,p_consent);
$$;
revoke all on function codezero_private.pricing_v21_live_checkout_reserve(uuid,uuid,uuid,text,text,int,text),public.pricing_v21_live_checkout_reserve(uuid,uuid,uuid,text,text,int,text) from public,anon,authenticated,service_role,authenticator;
grant execute on function codezero_private.pricing_v21_live_checkout_reserve(uuid,uuid,uuid,text,text,int,text),public.pricing_v21_live_checkout_reserve(uuid,uuid,uuid,text,text,int,text) to service_role;

create function public.pricing_v21_live_checkout_bind(p_order uuid,p_org uuid,p_actor uuid,p_session text)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.pricing_v21_live_checkout_bind(p_order,p_org,p_actor,p_session);
$$;
revoke all on function codezero_private.pricing_v21_live_checkout_bind(uuid,uuid,uuid,text),public.pricing_v21_live_checkout_bind(uuid,uuid,uuid,text) from public,anon,authenticated,service_role,authenticator;
grant execute on function codezero_private.pricing_v21_live_checkout_bind(uuid,uuid,uuid,text),public.pricing_v21_live_checkout_bind(uuid,uuid,uuid,text) to service_role;
create function codezero_private.pricing_v21_live_checkout_ready(p_org uuid,p_actor uuid,p_require_customer boolean)
returns boolean language plpgsql stable security definer set search_path='' as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'V21_SERVICE_REQUIRED' using errcode='42501';end if;
  return p_org is not null and p_actor is not null
    and exists(select 1 from codezero_private.pricing_v21_live_release where singleton and checkout_enabled and activation_enabled)
    and exists(select 1 from public.organizations where id=p_org and active)
    and coalesce(codezero_private.commercial_admin(p_org,p_actor),false)
    and not codezero_private.platform_internal_org(p_org)
    and (not p_require_customer or exists(select 1 from codezero_private.pricing_v21_live_customer_bindings where organization_id=p_org))
    and not exists(select 1 from public.organization_contracts where organization_id=p_org and active and valid_until>now())
    and not exists(select 1 from public.company_seat_orders where organization_id=p_org or free_organization_id=p_org)
    and not exists(select 1 from public.enterprise_live_license_grants where organization_id=p_org and status='active' and paid_until>now())
    and not exists(select 1 from codezero_private.pricing_v21_live_orders where organization_id=p_org and status in ('paid','suspended'))
    and (select count(*) from codezero_private.pricing_v21_live_module_rules where certified)=35
    and not exists(select 1 from codezero_private.pricing_v21_live_module_rules where not certified)
    and (select count(*) from codezero_private.pricing_v21_live_prices where enabled)=6;
end $$;
create function public.pricing_v21_live_checkout_ready(p_org uuid,p_actor uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select codezero_private.pricing_v21_live_checkout_ready(p_org,p_actor,true);
$$;
revoke all on function codezero_private.pricing_v21_live_checkout_ready(uuid,uuid,boolean),public.pricing_v21_live_checkout_ready(uuid,uuid)
  from public,anon,authenticated,service_role,authenticator;
grant execute on function codezero_private.pricing_v21_live_checkout_ready(uuid,uuid,boolean),public.pricing_v21_live_checkout_ready(uuid,uuid) to service_role;
commit;
