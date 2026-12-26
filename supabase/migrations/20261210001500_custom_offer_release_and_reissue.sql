-- Owner-reviewed release registry. Marketing labels alone cannot authorize a
-- module. No release rows are seeded and no live checkout is enabled here.
begin;
create table public.custom_offer_module_releases (
 module_key text primary key check(module_key ~ '^[a-z][a-z0-9_]{1,62}$'),
 mapping_kind text not null check(mapping_kind in ('structural','entitlement')),
 catalog_key text references public.commercial_modules(key),
 entitlement_keys text[] not null default '{}',
 version text not null check(length(btrim(version)) between 1 and 100),
 evidence_ref text not null check(length(btrim(evidence_ref)) between 8 and 500),
 verified_by uuid not null references auth.users(id),
 verified_at timestamptz not null default now(),
 revoked_at timestamptz,
 check((mapping_kind='structural' and module_key='organization' and catalog_key is null and cardinality(entitlement_keys)=0)
 or (mapping_kind='entitlement' and catalog_key is not null and cardinality(entitlement_keys)>0))
);
alter table public.custom_offer_module_releases enable row level security;
revoke all on public.custom_offer_module_releases from public,anon,authenticated;
grant select on public.custom_offer_module_releases to service_role;
-- Explicit operational release is administered separately from quoting. The
-- release registry is not writable by the quote UI or service-role Data API.
create function public.custom_offer_certify(p_offer uuid,p_actor uuid,p_version text)
returns uuid language plpgsql security definer set search_path='' as $$
declare q public.custom_commercial_offers; selected text[];
begin
 if current_setting('role',true) is distinct from 'service_role' or not codezero_private.custom_offer_owner(p_actor)
 then raise exception 'CUSTOM_OFFER_OWNER_REQUIRED';end if;
 if p_version is null or char_length(btrim(p_version)) not between 1 and 100 then raise exception 'CUSTOM_CERT_VERSION_INVALID';end if;
 select * into q from public.custom_commercial_offers where id=p_offer and owner_id=p_actor for update;
 if not found or q.state<>'draft' or q.expires_at<=now() then raise exception 'CUSTOM_CERT_DRAFT_REQUIRED';end if;
 if exists(select 1 from public.custom_commercial_offer_orders where offer_id=p_offer) then raise exception 'CUSTOM_CERT_ORDER_EXISTS';end if;
 selected:=q.core_modules||q.extra_modules;
 if cardinality(selected)<>(select count(distinct k) from unnest(selected) k)
 then raise exception 'CUSTOM_CERT_DUPLICATE_MODULE';end if;
 perform 1 from public.custom_offer_module_releases r where r.module_key=any(selected) for share;
 if exists(select 1 from unnest(selected) s(k) where not exists(
  select 1 from public.custom_offer_module_releases r
  left join public.commercial_modules m on m.key=r.catalog_key
  where r.module_key=s.k and r.revoked_at is null and r.verified_by=p_actor
    and (r.mapping_kind='structural' or (m.active and m.product='company' and m.kind='module'
      and r.entitlement_keys @> m.entitlement_keys and r.entitlement_keys <@ m.entitlement_keys
      and cardinality(r.entitlement_keys)=cardinality(m.entitlement_keys)))))
 then raise exception 'CUSTOM_CERT_MODULE_NOT_RELEASED';end if;
 if exists(select r.catalog_key from public.custom_offer_module_releases r where r.module_key=any(selected)
  and r.catalog_key is not null group by r.catalog_key having count(*)>1)
 or exists(select k from public.custom_offer_module_releases r cross join lateral unnest(r.entitlement_keys) u(k)
  where r.module_key=any(selected) group by k having count(*)>1)
 then raise exception 'CUSTOM_CERT_OVERLAPPING_RIGHTS';end if;
 if exists(select 1 from public.custom_commercial_offer_certifications where offer_id=p_offer) then
  delete from public.custom_commercial_offer_module_mappings where offer_id=p_offer;
  delete from public.custom_commercial_offer_certifications where offer_id=p_offer;
 end if;
 insert into public.custom_commercial_offer_certifications(offer_id,module_keys,certified_by,version)
 values(p_offer,selected,p_actor,btrim(p_version));
 insert into public.custom_commercial_offer_module_mappings(offer_id,module_key,certification_version,mapping_kind,catalog_key,entitlement_keys)
 select p_offer,r.module_key,btrim(p_version),r.mapping_kind,r.catalog_key,r.entitlement_keys
 from public.custom_offer_module_releases r where r.module_key=any(selected);
 return p_offer;
end $$;
revoke all on function public.custom_offer_certify(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.custom_offer_certify(uuid,uuid,text) to service_role;
-- A reissue generates an independent draft, not a change to an immutable offer.
-- Only an unused offer can be superseded; a checkout with unknown outcome is
-- never silently discarded. The original link becomes invalid atomically.
alter table public.custom_commercial_offers add column supersedes_offer_id uuid references public.custom_commercial_offers(id);
create unique index custom_offer_one_successor on public.custom_commercial_offers(supersedes_offer_id)
 where supersedes_offer_id is not null;
create function public.custom_offer_reissue(p_offer uuid,p_actor uuid,p_expires timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare q public.custom_commercial_offers; replacement uuid;
begin
 if current_setting('role',true) is distinct from 'service_role' or not codezero_private.custom_offer_owner(p_actor)
 then raise exception 'CUSTOM_OFFER_OWNER_REQUIRED';end if;
 if p_expires is null or p_expires<=now() or p_expires>now()+interval '90 days' then raise exception 'CUSTOM_OFFER_EXPIRY_INVALID';end if;
 select * into q from public.custom_commercial_offers where id=p_offer and owner_id=p_actor for update;
 if not found then raise exception 'CUSTOM_OFFER_UNAVAILABLE';end if;
 select id into replacement from public.custom_commercial_offers where supersedes_offer_id=p_offer;
 if replacement is not null then return replacement;end if;
 if q.state not in ('draft','issued') or exists(select 1 from public.custom_commercial_offer_orders where offer_id=p_offer)
 then raise exception 'CUSTOM_OFFER_REISSUE_REVIEW_REQUIRED';end if;
 insert into public.custom_commercial_offers(owner_id,company_name,recipient_email,core_modules,extra_modules,
  monthly_seat_cents,seats,expires_at,supersedes_offer_id)
 values(p_actor,q.company_name,q.recipient_email,q.core_modules,q.extra_modules,q.monthly_seat_cents,q.seats,p_expires,p_offer)
 returning id into replacement;
 update public.custom_commercial_offers set state='canceled' where id=p_offer;
 return replacement;
end $$;
revoke all on function public.custom_offer_reissue(uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.custom_offer_reissue(uuid,uuid,timestamptz) to service_role;
commit;
