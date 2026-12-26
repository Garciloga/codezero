-- Async Checkout observations are informational, never payment authorization.
begin;
alter table public.custom_commercial_offer_orders add column checkout_payment_observation text
 check(checkout_payment_observation in ('pending','failed','paid_awaiting_invoice','expired'));
alter table public.custom_commercial_offer_orders add column checkout_observed_at timestamptz;
create function public.custom_offer_observe_checkout(p_offer uuid,p_checkout text,p_state text)
returns text language plpgsql security definer set search_path='' as $$
declare o public.custom_commercial_offer_orders;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 if p_state is null or p_state not in ('pending','failed','paid_awaiting_invoice','expired')
  then raise exception 'CUSTOM_CHECKOUT_OBSERVATION_INVALID';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=p_offer for update;
 if not found or o.stripe_checkout_id is distinct from p_checkout then raise exception 'CUSTOM_CHECKOUT_BINDING_INVALID';end if;
 if o.state in ('paid','past_due','canceled') then return 'terminal';end if;
 if o.checkout_payment_observation='paid_awaiting_invoice' and p_state<>'paid_awaiting_invoice' then return 'stale';end if;
 if o.checkout_payment_observation='failed' and p_state='pending' then return 'stale';end if;
 update public.custom_commercial_offer_orders set checkout_payment_observation=p_state,checkout_observed_at=now(),updated_at=now()
 where offer_id=p_offer;
 return 'observed';
end $$;
revoke all on function public.custom_offer_observe_checkout(uuid,text,text) from public,anon,authenticated;
grant execute on function public.custom_offer_observe_checkout(uuid,text,text) to service_role;
commit;
