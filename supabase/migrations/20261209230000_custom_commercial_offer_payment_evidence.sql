-- Payment evidence, independent from entitlement fulfillment. No activation by metadata.
begin;
alter table public.custom_commercial_offer_orders
 add column if not exists last_payment_event_created bigint not null default 0,
 add column if not exists paid_until timestamptz;
alter table public.custom_commercial_offer_receipts
 add column if not exists stripe_subscription_id text,
 add column if not exists stripe_customer_id text,
 add column if not exists stripe_event_created bigint,
 add column if not exists fulfillment_status text not null default 'pending'
 check(fulfillment_status in ('pending','fulfilled','review'));
-- Called only after a signed event, retrieved Checkout and verified invoice.
-- Bind immutable customer/subscription identifiers before recording payment.
create function public.custom_offer_bind_subscription(p_offer uuid,p_org uuid,p_checkout text,p_price text,p_subscription text,p_customer text)
 returns uuid language plpgsql security definer set search_path='' as $$
declare o public.custom_commercial_offer_orders;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 if p_subscription is null or p_subscription !~ '^sub_' or p_customer is null or p_customer !~ '^cus_' then
  raise exception 'CUSTOM_OFFER_STRIPE_INVALID';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=p_offer and organization_id=p_org for update;
 if not found or o.state not in ('checkout_created','paid','past_due')
  or o.stripe_checkout_id is distinct from p_checkout or o.stripe_price_id is distinct from p_price
  or (o.stripe_subscription_id is not null and o.stripe_subscription_id<>p_subscription)
  or (o.stripe_customer_id is not null and o.stripe_customer_id<>p_customer)
 then raise exception 'CUSTOM_OFFER_BINDING_MISMATCH';end if;
 update public.custom_commercial_offer_orders set stripe_subscription_id=p_subscription,
  stripe_customer_id=p_customer,updated_at=now() where offer_id=p_offer;
 return p_offer;
end $$;
revoke all on function public.custom_offer_bind_subscription(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.custom_offer_bind_subscription(uuid,uuid,text,text,text,text) to service_role;
-- Persist payment independently from delivery; duplicate events cannot extend
-- coverage twice or reassign a subscription. A paid row is NOT an active contract.
create function public.custom_offer_record_paid(p_offer uuid,p_org uuid,p_invoice text,p_event text,p_event_created bigint,
 p_subscription text,p_customer text,p_price text,p_quantity integer,p_subtotal bigint,p_total bigint,p_amount_paid bigint,p_until timestamptz)
 returns text language plpgsql security definer set search_path='' as $$
declare o public.custom_commercial_offer_orders; q public.custom_commercial_offers; r public.custom_commercial_offer_receipts;
 expected bigint;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 if p_invoice is null or p_invoice !~ '^in_' or p_event is null or p_event !~ '^evt_' or p_event_created is null or p_event_created<=0
  or p_total is null or p_amount_paid is distinct from p_total or p_until is null
 then raise exception 'CUSTOM_OFFER_RECEIPT_INVALID';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=p_offer and organization_id=p_org for update;
 if not found or o.state not in ('checkout_created','paid','past_due') or o.stripe_checkout_id is null
  or o.stripe_subscription_id is null or o.stripe_customer_id is null
  or o.stripe_subscription_id is distinct from p_subscription or o.stripe_customer_id is distinct from p_customer
  or o.stripe_price_id is distinct from p_price then raise exception 'CUSTOM_OFFER_BINDING_MISMATCH';end if;
 select * into q from public.custom_commercial_offers where id=p_offer;
 if not found then raise exception 'CUSTOM_OFFER_UNAVAILABLE';end if;
 expected:=q.monthly_seat_cents::bigint*q.seats*case when o.billing_interval='year' then 12 else 1 end;
 if p_quantity is distinct from q.seats or p_subtotal is distinct from expected or p_total<expected then
  raise exception 'CUSTOM_OFFER_RECEIPT_AMOUNT_MISMATCH';end if;
 select * into r from public.custom_commercial_offer_receipts where stripe_invoice_id=p_invoice;
 if found then
  if r.offer_id<>p_offer or r.stripe_subscription_id is distinct from p_subscription or
   r.stripe_customer_id is distinct from p_customer or r.subtotal_cents<>p_subtotal or
   r.total_cents<>p_total or r.paid_until<>p_until then raise exception 'CUSTOM_OFFER_RECEIPT_COLLISION';end if;
  return 'duplicate';
 end if;
 if p_until<=now() then raise exception 'CUSTOM_OFFER_PERIOD_EXPIRED';end if;
 insert into public.custom_commercial_offer_receipts(stripe_invoice_id,offer_id,stripe_event_id,
  stripe_event_created,stripe_subscription_id,stripe_customer_id,subtotal_cents,total_cents,paid_until)
 values(p_invoice,p_offer,p_event,p_event_created,p_subscription,p_customer,p_subtotal,p_total,p_until);
 -- Out-of-order invoices are recorded without rolling the current term backwards.
 update public.custom_commercial_offer_orders set
  paid_until=greatest(coalesce(paid_until,p_until),p_until),
  state=case when p_event_created>=last_payment_event_created then 'paid' else state end,
  last_payment_event_created=greatest(last_payment_event_created,p_event_created),updated_at=now()
 where offer_id=p_offer;
 return 'recorded_pending_fulfillment';
end $$;
revoke all on function public.custom_offer_record_paid(uuid,uuid,text,text,bigint,text,text,text,integer,bigint,bigint,bigint,timestamptz) from public,anon,authenticated;
grant execute on function public.custom_offer_record_paid(uuid,uuid,text,text,bigint,text,text,text,integer,bigint,bigint,bigint,timestamptz) to service_role;
commit;
