-- Reservation and per-offer delivery certification. No certificate is seeded.
-- No public route may accept payment until fulfillment is implemented and verified.
begin;
create table public.custom_commercial_offer_certifications (
 offer_id uuid primary key references public.custom_commercial_offers(id),
 module_keys text[] not null check(cardinality(module_keys) between 1 and 64),
 certified_by uuid not null references auth.users(id),
 certified_at timestamptz not null default now(),
 version text not null check(length(btrim(version)) between 1 and 100),
 revoked_at timestamptz
);
alter table public.custom_commercial_offer_certifications enable row level security;
revoke all on public.custom_commercial_offer_certifications from public,anon,authenticated;
grant select on public.custom_commercial_offer_certifications to service_role;
alter table public.custom_commercial_offer_orders add column checkout_expires_at timestamptz;
-- Only a claimed recipient may reserve a verified tenant and one billing cycle.
-- The server's legacy billing audit is an additional check, not a substitute.
create function public.custom_offer_reserve(p_offer uuid,p_actor uuid,p_org uuid,p_interval text,p_terms text)
 returns public.custom_commercial_offer_orders language plpgsql security definer set search_path='' as $$
declare q public.custom_commercial_offers; c public.custom_commercial_offer_certifications;
 o public.custom_commercial_offer_orders; expiry timestamptz;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 if p_interval is null or p_interval not in ('month','year') or p_terms is null or btrim(p_terms)='' then
  raise exception 'CUSTOM_OFFER_INVALID_SELECTION';end if;
 select * into q from public.custom_commercial_offers where id=p_offer for update;
 if not found or q.state<>'issued' or q.expires_at<=now()+interval '31 minutes'
  or not codezero_private.custom_offer_owner(q.owner_id)
  or not exists(select 1 from public.custom_commercial_offer_claims where offer_id=q.id and claimant_id=p_actor)
  or not exists(select 1 from auth.users u join public.profiles p on p.id=u.id and p.status='active'
   where u.id=p_actor and u.email_confirmed_at is not null and lower(u.email)=q.recipient_email)
 then raise exception 'CUSTOM_OFFER_UNAVAILABLE';end if;
 -- Lock tenant to serialize reservations in this flow.
 perform 1 from public.organizations where id=p_org and active for update;
 if not found or not exists(select 1 from public.organization_memberships
   where organization_id=p_org and user_id=p_actor and active and role='owner')
  or exists(select 1 from public.platform_internal_organizations where organization_id=p_org and enabled)
 then raise exception 'CUSTOM_OFFER_TENANT_FORBIDDEN';end if;
 select * into c from public.custom_commercial_offer_certifications where offer_id=q.id for share;
 if not found or c.revoked_at is not null or c.certified_by<>q.owner_id or
    not codezero_private.custom_offer_owner(c.certified_by) or
    cardinality(c.module_keys)<>cardinality(q.core_modules||q.extra_modules) or
    not (c.module_keys @> (q.core_modules||q.extra_modules) and c.module_keys <@ (q.core_modules||q.extra_modules))
 then raise exception 'CUSTOM_OFFER_DELIVERY_UNCERTIFIED';end if;
 if exists(select 1 from public.organization_contracts where organization_id=p_org and active and valid_until>now())
  or exists(select 1 from public.enterprise_live_order_intents where organization_id=p_org and status in ('reserved','checkout_created','paid','past_due','payment_review'))
 then raise exception 'CUSTOM_OFFER_EXISTING_CONTRACT';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=q.id for update;
 if found then
  if o.organization_id<>p_org or o.requester_id<>p_actor or o.billing_interval<>p_interval or
     o.terms_version<>p_terms or o.state not in ('reserved','checkout_created') or
     o.checkout_expires_at is null or o.checkout_expires_at<=now()+interval '1 minute'
  then raise exception 'CUSTOM_OFFER_ORDER_CONFLICT';end if;
  return o;
 end if;
 expiry:=least(q.expires_at,now()+interval '23 hours');
 insert into public.custom_commercial_offer_orders(offer_id,organization_id,requester_id,billing_interval,terms_version,terms_accepted_at,checkout_expires_at)
 values(q.id,p_org,p_actor,p_interval,p_terms,now(),expiry) returning * into o;
 return o;
end $$;
revoke all on function public.custom_offer_reserve(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.custom_offer_reserve(uuid,uuid,uuid,text,text) to service_role;
-- Attach Stripe identifiers once, with explicit tenant and actor binding.
create function public.custom_offer_attach_checkout(p_offer uuid,p_actor uuid,p_org uuid,p_price text,p_checkout text)
 returns uuid language plpgsql security definer set search_path='' as $$
declare o public.custom_commercial_offer_orders;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 if p_price is null or p_price !~ '^price_' or p_checkout is null or p_checkout !~ '^cs_' then raise exception 'CUSTOM_OFFER_STRIPE_INVALID';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=p_offer and requester_id=p_actor and organization_id=p_org for update;
 if not found or o.state not in ('reserved','checkout_created') or
   (o.stripe_price_id is not null and o.stripe_price_id<>p_price) or
   (o.stripe_checkout_id is not null and o.stripe_checkout_id<>p_checkout)
 then raise exception 'CUSTOM_OFFER_ORDER_CONFLICT';end if;
 update public.custom_commercial_offer_orders set stripe_price_id=p_price,stripe_checkout_id=p_checkout,
  state='checkout_created',updated_at=now() where offer_id=p_offer;
 return p_offer;
end $$;
revoke all on function public.custom_offer_attach_checkout(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.custom_offer_attach_checkout(uuid,uuid,uuid,text,text) to service_role;
commit;
