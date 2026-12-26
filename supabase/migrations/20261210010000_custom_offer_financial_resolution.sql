-- Administrative financial reconciliation: only verified evidence can close a
-- review. No Stripe refunds, subscription changes, or entitlement grants here.
begin;
alter table public.custom_offer_financial_incidents
 add column resolved_by uuid references auth.users(id),
 add column resolution text check(resolution in ('payment_restored','contract_canceled')),
 add column resolution_note text check(char_length(resolution_note) between 8 and 500);
create function public.custom_offer_resolve_incidents(p_offer uuid,p_actor uuid,p_charge text,p_resolution text,p_note text,p_events text[])
returns integer language plpgsql security definer set search_path='' as $$
declare o public.custom_commercial_offer_orders; n integer; q public.custom_commercial_offers;
begin
 if current_setting('role',true) is distinct from 'service_role' or not codezero_private.custom_offer_owner(p_actor)
 then raise exception 'CUSTOM_OFFER_OWNER_REQUIRED';end if;
 if p_resolution is null or p_resolution not in ('payment_restored','contract_canceled')
 or p_note is null or char_length(btrim(p_note)) not between 8 and 500
 or p_events is null or cardinality(p_events) not between 1 and 100
 or p_charge is null or p_charge !~ '^ch_' then raise exception 'CUSTOM_RESOLUTION_INVALID';end if;
 select * into q from public.custom_commercial_offers where id=p_offer and owner_id=p_actor;
 if not found then raise exception 'CUSTOM_OFFER_UNAVAILABLE';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=p_offer for update;
 if not found then raise exception 'CUSTOM_RESOLUTION_ORDER_MISSING';end if;
 -- Compare the exact set reviewed by the server; concurrent new events must
 -- be reviewed again, never swept into an earlier resolution.
 if exists(select 1 from public.custom_offer_financial_incidents i where i.offer_id=p_offer
  and i.stripe_charge_id=p_charge and i.resolved_at is null and not(i.stripe_event_id=any(p_events)))
 then raise exception 'CUSTOM_RESOLUTION_NEW_EVIDENCE';end if;
 if p_resolution='contract_canceled' and (o.state<>'canceled' or exists(
  select 1 from public.custom_commercial_offer_deliveries where offer_id=p_offer and state='active')
  or exists(select 1 from public.organization_contracts where organization_id=o.organization_id
   and reference=o.stripe_subscription_id and active))
 then raise exception 'CUSTOM_RESOLUTION_CANCELLATION_REQUIRED';end if;
 if p_resolution='payment_restored' and o.state='canceled' then raise exception 'CUSTOM_RESOLUTION_CANCELED';end if;
 update public.custom_offer_financial_incidents set resolved_at=now(),resolved_by=p_actor,
 resolution=p_resolution,resolution_note=btrim(p_note)
 where offer_id=p_offer and stripe_charge_id=p_charge and resolved_at is null and stripe_event_id=any(p_events);
 get diagnostics n=row_count;
 if n<>cardinality(p_events) then raise exception 'CUSTOM_RESOLUTION_STALE';end if;
 insert into public.commercial_audit_log(organization_id,actor,action,subject,after)
 values(o.organization_id,'user:'||p_actor,'custom_financial_review_resolved',p_offer::text,
  jsonb_build_object('charge',p_charge,'resolution',p_resolution,'events',p_events,'note',btrim(p_note)));
 return n;
end $$;
revoke all on function public.custom_offer_resolve_incidents(uuid,uuid,text,text,text,text[]) from public,anon,authenticated;
grant execute on function public.custom_offer_resolve_incidents(uuid,uuid,text,text,text,text[]) to service_role;
commit;
