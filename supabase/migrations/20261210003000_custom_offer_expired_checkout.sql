-- An expired checkout is recoverable only after retrieving Stripe's terminal
-- unpaid session. Never infer non-payment from local wall-clock expiry.
begin;
alter table public.custom_commercial_offer_orders add column recovery_verified_at timestamptz;
create function public.custom_offer_mark_expired(p_offer uuid,p_checkout text,p_event text)
returns text language plpgsql security definer set search_path='' as $$
declare q public.custom_commercial_offers; o public.custom_commercial_offer_orders;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 if p_checkout is null or p_checkout !~ '^cs_' or p_event is null or p_event !~ '^evt_' then
  raise exception 'CUSTOM_RECOVERY_EVIDENCE_INVALID';end if;
 -- Same lock order as reservation/reissue.
 select * into q from public.custom_commercial_offers where id=p_offer for update;
 if not found then raise exception 'CUSTOM_OFFER_UNAVAILABLE';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=p_offer for update;
 if not found or o.stripe_checkout_id is distinct from p_checkout then raise exception 'CUSTOM_RECOVERY_BINDING_INVALID';end if;
 if o.state='canceled' and o.recovery_verified_at is not null then return 'duplicate';end if;
 if o.state<>'checkout_created' or o.stripe_subscription_id is not null or o.stripe_customer_id is not null
  or o.paid_until is not null or exists(select 1 from public.custom_commercial_offer_receipts where offer_id=p_offer)
  or exists(select 1 from public.custom_commercial_offer_deliveries where offer_id=p_offer)
 then raise exception 'CUSTOM_RECOVERY_PAYMENT_REVIEW';end if;
 update public.custom_commercial_offer_orders set state='canceled',recovery_verified_at=now(),updated_at=now()
 where offer_id=p_offer;
 insert into public.commercial_audit_log(organization_id,actor,action,subject,after)
 values(o.organization_id,'stripe:'||p_event,'custom_checkout_expired',p_offer::text,jsonb_build_object('checkout',p_checkout));
 return 'expired';
end $$;
revoke all on function public.custom_offer_mark_expired(uuid,text,text) from public,anon,authenticated;
grant execute on function public.custom_offer_mark_expired(uuid,text,text) to service_role;

-- Supersede only unused offers or offers whose prior checkout is proven expired
-- and unpaid. Preserve old records and the inactive reserved tenant for audit.
create or replace function public.custom_offer_reissue(p_offer uuid,p_actor uuid,p_expires timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare q public.custom_commercial_offers; replacement uuid; o public.custom_commercial_offer_orders;
begin
 if current_setting('role',true) is distinct from 'service_role' or not codezero_private.custom_offer_owner(p_actor)
 then raise exception 'CUSTOM_OFFER_OWNER_REQUIRED';end if;
 if p_expires is null or p_expires<=now() or p_expires>now()+interval '90 days' then raise exception 'CUSTOM_OFFER_EXPIRY_INVALID';end if;
 select * into q from public.custom_commercial_offers where id=p_offer and owner_id=p_actor for update;
 if not found then raise exception 'CUSTOM_OFFER_UNAVAILABLE';end if;
 select id into replacement from public.custom_commercial_offers where supersedes_offer_id=p_offer;
 if replacement is not null then return replacement;end if;
 if q.state not in ('draft','issued') then raise exception 'CUSTOM_OFFER_REISSUE_REVIEW_REQUIRED';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=p_offer for update;
 if found and (o.state<>'canceled' or o.recovery_verified_at is null or o.stripe_subscription_id is not null
   or o.stripe_customer_id is not null or o.paid_until is not null
   or exists(select 1 from public.custom_commercial_offer_receipts where offer_id=p_offer)
   or exists(select 1 from public.custom_commercial_offer_deliveries where offer_id=p_offer))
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
