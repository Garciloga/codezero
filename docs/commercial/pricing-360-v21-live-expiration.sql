-- Apply after pricing-360-v21-live-checkout.sql. No purchases are enabled by this migration.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

create function codezero_private.pricing_v21_live_checkout_expire(
  p_order uuid,p_org uuid,p_session text,p_customer text,p_plan text,p_deadline bigint
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  checkout_order codezero_private.pricing_v21_live_orders;
  outcome text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'V21_SERVICE_REQUIRED' using errcode='42501';
  end if;
  if p_session is null or p_session !~ '^cs_live_[A-Za-z0-9]+$'
    or p_deadline is null or p_deadline>floor(extract(epoch from now()))::bigint then
    raise exception 'V21_EXPIRATION_INVALID' using errcode='22023';
  end if;
  select * into strict checkout_order from codezero_private.pricing_v21_live_orders
    where id=p_order and organization_id=p_org for update;
  if checkout_order.stripe_customer_id is distinct from p_customer
    or checkout_order.plan_key is distinct from p_plan
    or p_deadline<>floor(extract(epoch from checkout_order.created_at+interval '2 hours'))::bigint
    or (checkout_order.stripe_session_id is not null and checkout_order.stripe_session_id<>p_session)
    or checkout_order.stripe_subscription_id is not null
    or exists(select 1 from codezero_private.pricing_v21_live_receipts where order_id=p_order)
    or exists(select 1 from codezero_private.pricing_v21_live_licenses where order_id=p_order) then
    raise exception 'V21_EXPIRATION_MISMATCH' using errcode='22023';
  end if;
  if checkout_order.status='expired' and checkout_order.stripe_session_id=p_session then
    outcome:='duplicate';
  elsif checkout_order.status in ('reserved','session_bound') then
    update codezero_private.pricing_v21_live_orders set status='expired',stripe_session_id=p_session
      where id=p_order and organization_id=p_org;
    outcome:='expired';
  else
    raise exception 'V21_EXPIRATION_CONFLICT' using errcode='22023';
  end if;
  return jsonb_build_object('orderId',p_order,'sessionId',p_session,'outcome',outcome);
end $$;

create function public.pricing_v21_live_checkout_expire(
  p_order uuid,p_org uuid,p_session text,p_customer text,p_plan text,p_deadline bigint
) returns jsonb language sql security invoker set search_path='' as $$
  select codezero_private.pricing_v21_live_checkout_expire(p_order,p_org,p_session,p_customer,p_plan,p_deadline);
$$;
revoke all on function codezero_private.pricing_v21_live_checkout_expire(uuid,uuid,text,text,text,bigint),
  public.pricing_v21_live_checkout_expire(uuid,uuid,text,text,text,bigint) from public,anon,authenticated,service_role,authenticator;
grant execute on function codezero_private.pricing_v21_live_checkout_expire(uuid,uuid,text,text,text,bigint),
  public.pricing_v21_live_checkout_expire(uuid,uuid,text,text,text,bigint) to service_role;
commit;
