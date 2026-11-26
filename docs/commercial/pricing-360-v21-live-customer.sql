-- Apply after the checkout SQL. The application keeps provisioning behind its own flag.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

create table codezero_private.pricing_v21_live_customer_attempts (
  id uuid not null unique default gen_random_uuid(),
  organization_id uuid primary key references public.organizations(id),
  postal_code text not null check (postal_code ~ '^[0-9]{5}$'),
  created_at timestamptz not null default now(),
  bound_at timestamptz
);
alter table codezero_private.pricing_v21_live_customer_attempts enable row level security;
revoke all on codezero_private.pricing_v21_live_customer_attempts from public,anon,authenticated,service_role,authenticator;

create function codezero_private.pricing_v21_live_customer_reserve(p_org uuid,p_actor uuid,p_postal text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare candidate codezero_private.pricing_v21_live_customer_attempts;
begin
  perform codezero_private.pricing_v21_live_checkout_lock(p_org,p_actor);
  if p_postal is null or p_postal !~ '^[0-9]{5}$' then raise exception 'V21_CUSTOMER_INPUT_INVALID' using errcode='22023';end if;
  if exists(select 1 from codezero_private.pricing_v21_live_customer_bindings where organization_id=p_org) then
    return jsonb_build_object('outcome','already_bound','organizationId',p_org);
  end if;
  select * into candidate from codezero_private.pricing_v21_live_customer_attempts where organization_id=p_org for update;
  if not found then
    insert into codezero_private.pricing_v21_live_customer_attempts(organization_id,postal_code)
      values(p_org,p_postal) returning * into candidate;
  end if;
  if candidate.postal_code<>p_postal or candidate.bound_at is not null
    or candidate.created_at<=now()-interval '19 hours' then
    raise exception 'V21_CUSTOMER_REVIEW_REQUIRED' using errcode='22023';
  end if;
  return jsonb_build_object('id',candidate.id,'organizationId',p_org,'postalCode',candidate.postal_code,
    'createdAt',floor(extract(epoch from candidate.created_at))::bigint);
end $$;

create function codezero_private.pricing_v21_live_customer_bind(p_org uuid,p_actor uuid,p_setup uuid,p_customer text)
returns text language plpgsql security definer set search_path='' as $$
declare candidate codezero_private.pricing_v21_live_customer_attempts; existing text;
begin
  perform codezero_private.pricing_v21_live_checkout_lock(p_org,p_actor);
  if p_customer is null or p_customer !~ '^cus_[A-Za-z0-9]+$' then raise exception 'V21_CUSTOMER_INPUT_INVALID' using errcode='22023';end if;
  select * into strict candidate from codezero_private.pricing_v21_live_customer_attempts
    where id=p_setup and organization_id=p_org for update;
  select stripe_customer_id into existing from codezero_private.pricing_v21_live_customer_bindings where organization_id=p_org;
  if found then
    if existing=p_customer then return 'already_bound';end if;
    raise exception 'V21_CUSTOMER_REVIEW_REQUIRED' using errcode='22023';
  end if;
  if candidate.bound_at is not null or candidate.created_at<=now()-interval '20 hours' then
    raise exception 'V21_CUSTOMER_REVIEW_REQUIRED' using errcode='22023';
  end if;
  insert into codezero_private.pricing_v21_live_customer_bindings(organization_id,stripe_customer_id,billing_country,verified_by)
    values(p_org,p_customer,'MX',p_actor);
  update codezero_private.pricing_v21_live_customer_attempts set bound_at=now() where id=p_setup;
  return 'bound';
end $$;

create function public.pricing_v21_live_customer_setup_available(p_org uuid,p_actor uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select codezero_private.pricing_v21_live_checkout_ready(p_org,p_actor,false);
$$;
create function public.pricing_v21_live_customer_reserve(p_org uuid,p_actor uuid,p_postal text)
returns jsonb language sql security invoker set search_path='' as $$
  select codezero_private.pricing_v21_live_customer_reserve(p_org,p_actor,p_postal);
$$;
create function public.pricing_v21_live_customer_bind(p_org uuid,p_actor uuid,p_setup uuid,p_customer text)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.pricing_v21_live_customer_bind(p_org,p_actor,p_setup,p_customer);
$$;
revoke all on function public.pricing_v21_live_customer_setup_available(uuid,uuid),
  codezero_private.pricing_v21_live_customer_reserve(uuid,uuid,text),public.pricing_v21_live_customer_reserve(uuid,uuid,text),
  codezero_private.pricing_v21_live_customer_bind(uuid,uuid,uuid,text),public.pricing_v21_live_customer_bind(uuid,uuid,uuid,text)
  from public,anon,authenticated,service_role,authenticator;
grant execute on function public.pricing_v21_live_customer_setup_available(uuid,uuid),
  codezero_private.pricing_v21_live_customer_reserve(uuid,uuid,text),public.pricing_v21_live_customer_reserve(uuid,uuid,text),
  codezero_private.pricing_v21_live_customer_bind(uuid,uuid,uuid,text),public.pricing_v21_live_customer_bind(uuid,uuid,uuid,text)
  to service_role;
commit;
