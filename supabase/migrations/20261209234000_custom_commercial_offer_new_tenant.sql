-- New companies are reserved privately, inactive, with no members or rights.
-- No paid tenant is created by the browser or by an unverified redirect.
begin;
alter table public.custom_commercial_offer_orders add column if not exists new_tenant boolean not null default false;
create function public.custom_offer_reserve_new(p_offer uuid,p_actor uuid,p_interval text,p_terms text)
returns public.custom_commercial_offer_orders language plpgsql security definer set search_path='' as $$
declare q public.custom_commercial_offers; c public.custom_commercial_offer_certifications;
 o public.custom_commercial_offer_orders; org uuid;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 if p_interval is null or p_interval not in ('month','year') or p_terms is null or btrim(p_terms)='' then
  raise exception 'CUSTOM_OFFER_INVALID_SELECTION';end if;
 select * into q from public.custom_commercial_offers where id=p_offer for update;
 if not found or q.state<>'issued' or q.expires_at<=now()+interval '31 minutes'
  or not codezero_private.custom_offer_owner(q.owner_id)
  or not exists(select 1 from public.custom_commercial_offer_claims where offer_id=q.id and claimant_id=p_actor)
  or not exists(select 1 from auth.users u join public.profiles p on p.id=u.id and p.status='active' and p.role<>'owner'
   where u.id=p_actor and u.email_confirmed_at is not null and lower(u.email)=q.recipient_email)
 then raise exception 'CUSTOM_OFFER_UNAVAILABLE';end if;
 select * into c from public.custom_commercial_offer_certifications where offer_id=q.id for share;
 if not found or c.revoked_at is not null or c.certified_by<>q.owner_id
  or cardinality(c.module_keys)<>cardinality(q.core_modules||q.extra_modules)
  or not(c.module_keys @> (q.core_modules||q.extra_modules) and c.module_keys <@ (q.core_modules||q.extra_modules))
 then raise exception 'CUSTOM_OFFER_DELIVERY_UNCERTIFIED';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=q.id for update;
 if found then
  if not o.new_tenant or o.requester_id<>p_actor or o.billing_interval<>p_interval or o.terms_version<>p_terms
   or o.state not in ('reserved','checkout_created') or o.checkout_expires_at<=now()+interval '1 minute'
  then raise exception 'CUSTOM_OFFER_ORDER_CONFLICT';end if;
  return o;
 end if;
 insert into public.organizations(name,active) values(q.company_name,false) returning id into org;
 -- The legacy launch trigger gives performance to every new organization.
 -- Remove ONLY its exact initial automatic grant on this newly created inactive
 -- tenant, in the same transaction; other organizations are never modified.
 delete from public.organization_module_entitlements where organization_id=org
  and entitlement_key='performance_reviews' and sources=array['launch_included_unbilled_20261104']::text[]
  and seat_limit=0 and valid_until='infinity'::timestamptz;
 if exists(select 1 from public.organization_module_entitlements where organization_id=org and active)
  or exists(select 1 from public.organization_memberships where organization_id=org)
  or exists(select 1 from public.organization_contracts where organization_id=org)
  or exists(select 1 from public.organization_module_subscriptions where organization_id=org)
 then raise exception 'CUSTOM_OFFER_NEW_TENANT_NOT_EMPTY';end if;
 insert into public.custom_commercial_offer_orders(offer_id,organization_id,requester_id,billing_interval,
  terms_version,terms_accepted_at,checkout_expires_at,new_tenant)
 values(q.id,org,p_actor,p_interval,p_terms,now(),least(q.expires_at,now()+interval '23 hours'),true)
 returning * into o;
 return o;
end $$;
revoke all on function public.custom_offer_reserve_new(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.custom_offer_reserve_new(uuid,uuid,text,text) to service_role;
commit;
