-- Owner-issued offers and authenticated recipient claim, no payments or grants.
begin;
alter table public.custom_commercial_offers add column if not exists recipient_email text;
alter table public.custom_commercial_offers add constraint custom_offer_recipient_format
 check(recipient_email is null or (recipient_email=lower(btrim(recipient_email)) and length(recipient_email)<=200 and recipient_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'));
alter table public.custom_commercial_offers add constraint custom_offer_issued_recipient
 check(state<>'issued' or recipient_email is not null);
create table public.custom_commercial_offer_claims (
 offer_id uuid primary key references public.custom_commercial_offers(id),
 claimant_id uuid not null references auth.users(id),
 claimed_at timestamptz not null default now()
);
alter table public.custom_commercial_offer_claims enable row level security;
revoke all on public.custom_commercial_offer_claims from public,anon,authenticated;
grant select on public.custom_commercial_offer_claims to service_role;
-- Recheck the live owner at issuance and on claim, never trust submitted roles.
create function codezero_private.custom_offer_owner(p_user uuid) returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.platform_internal_organizations i
 join public.organizations o on o.id=i.organization_id and o.active
 join public.profiles p on p.id=i.platform_owner_id and p.role='owner' and p.status='active'
 join auth.users u on u.id=p.id and u.email_confirmed_at is not null
 join public.organization_memberships m on m.organization_id=o.id and m.user_id=p.id and m.role='owner' and m.active
 where i.platform_owner_id=p_user and i.internal_key='garciloga_platform' and i.enabled)
 $$;
revoke all on function codezero_private.custom_offer_owner(uuid) from public,anon,authenticated;
create function public.custom_offer_issue(p_offer uuid,p_owner uuid,p_token_hash text) returns uuid
 language plpgsql security definer set search_path='' as $$
declare q public.custom_commercial_offers;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' or
    not codezero_private.custom_offer_owner(p_owner) then raise exception 'CUSTOM_OFFER_OWNER_REQUIRED';end if;
 if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'CUSTOM_OFFER_TOKEN_INVALID';end if;
 select * into q from public.custom_commercial_offers where id=p_offer and owner_id=p_owner for update;
 if not found or q.state<>'draft' or q.expires_at<=now() or q.recipient_email is null then
  raise exception 'CUSTOM_OFFER_NOT_ISSUABLE';end if;
 update public.custom_commercial_offers set state='issued',token_hash=p_token_hash where id=q.id;
 return q.id;
end $$;
revoke all on function public.custom_offer_issue(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.custom_offer_issue(uuid,uuid,text) to service_role;
-- A link is not authority to assign a tenant. Only a verified intended email
-- can claim it, and concurrent claims are serialized on the offer row.
create function public.custom_offer_claim(p_token_hash text,p_actor uuid) returns uuid
 language plpgsql security definer set search_path='' as $$
declare q public.custom_commercial_offers; c public.custom_commercial_offer_claims;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 select * into q from public.custom_commercial_offers where token_hash=p_token_hash for update;
 if not found or q.state<>'issued' or q.expires_at<=now() or
    not codezero_private.custom_offer_owner(q.owner_id) or not exists(
    select 1 from auth.users u join public.profiles p on p.id=u.id and p.status='active'
    where u.id=p_actor and u.email_confirmed_at is not null and lower(u.email)=q.recipient_email
    ) then raise exception 'CUSTOM_OFFER_UNAVAILABLE';end if;
 select * into c from public.custom_commercial_offer_claims where offer_id=q.id;
 if found then
  if c.claimant_id<>p_actor then raise exception 'CUSTOM_OFFER_UNAVAILABLE';end if;
 else
  insert into public.custom_commercial_offer_claims(offer_id,claimant_id) values(q.id,p_actor);
 end if;
 return q.id;
end $$;
revoke all on function public.custom_offer_claim(text,uuid) from public,anon,authenticated;
grant execute on function public.custom_offer_claim(text,uuid) to service_role;
commit;
