-- Subscription lifecycle for negotiated contracts. Retain the last paid term
-- on failed renewal; revoke only the precise contract's rights when canceled.
begin;
create table public.custom_commercial_offer_lifecycle_events (
 stripe_event_id text primary key check(stripe_event_id ~ '^evt_'),
 offer_id uuid not null references public.custom_commercial_offer_orders(offer_id),
 event_created bigint not null check(event_created>0),
 kind text not null check(kind in ('payment_failed','subscription_deleted')),
 created_at timestamptz not null default now()
);
alter table public.custom_commercial_offer_lifecycle_events enable row level security;
revoke all on public.custom_commercial_offer_lifecycle_events from public,anon,authenticated;
grant select on public.custom_commercial_offer_lifecycle_events to service_role;
create function public.custom_offer_apply_lifecycle(p_offer uuid,p_subscription text,p_customer text,p_event text,p_created bigint,p_kind text)
returns text language plpgsql security definer set search_path='' as $$
declare o public.custom_commercial_offer_orders; d public.custom_commercial_offer_deliveries; prior public.custom_commercial_offer_lifecycle_events;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 if p_event is null or p_event !~ '^evt_' or p_created is null or p_created<=0 or p_kind is null
  or p_kind not in ('payment_failed','subscription_deleted') then raise exception 'CUSTOM_LIFECYCLE_INVALID';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=p_offer for update;
 if not found or o.stripe_subscription_id is null or o.stripe_customer_id is null
  or o.stripe_subscription_id is distinct from p_subscription or o.stripe_customer_id is distinct from p_customer
 then raise exception 'CUSTOM_LIFECYCLE_BINDING_INVALID';end if;
 select * into prior from public.custom_commercial_offer_lifecycle_events where stripe_event_id=p_event;
 if found then
  if prior.offer_id<>p_offer or prior.kind<>p_kind or prior.event_created<>p_created then raise exception 'CUSTOM_LIFECYCLE_EVENT_COLLISION';end if;
  return 'duplicate';
 end if;
 if p_created<o.last_payment_event_created or o.state='canceled' then return 'stale';end if;
 insert into public.custom_commercial_offer_lifecycle_events(stripe_event_id,offer_id,event_created,kind)
 values(p_event,p_offer,p_created,p_kind);
 if p_kind='payment_failed' then
  update public.custom_commercial_offer_orders set state='past_due',last_payment_event_created=p_created,updated_at=now()
   where offer_id=p_offer and state in ('checkout_created','paid','past_due');
  -- No automatic unpaid extension; existing paid_until remains authoritative.
  return 'past_due';
 end if;
 perform 1 from public.organizations where id=o.organization_id for update;
 select * into d from public.custom_commercial_offer_deliveries where offer_id=p_offer for update;
 if found then
  if d.organization_id<>o.organization_id or d.stripe_subscription_id<>p_subscription then raise exception 'CUSTOM_LIFECYCLE_DELIVERY_INVALID';end if;
  update public.organization_contracts set active=false,updated_at=now()
   where organization_id=o.organization_id and reference=p_subscription and plan_name='custom_modular';
  if not found then raise exception 'CUSTOM_LIFECYCLE_CONTRACT_MISSING';end if;
  update public.organization_module_subscriptions set status='canceled',grace_until=null,
   last_event_created=p_created,updated_at=now()
   where organization_id=o.organization_id and stripe_subscription_id=p_subscription and source='contract';
  perform public.commercial_recompute_entitlements(o.organization_id,'stripe:'||p_event);
  update public.custom_commercial_offer_deliveries set state='revoked',updated_at=now() where offer_id=p_offer;
  insert into public.commercial_audit_log(organization_id,actor,action,subject,after)
   values(o.organization_id,'stripe:'||p_event,'custom_contract_revoked',p_offer::text,jsonb_build_object('subscription',p_subscription));
 end if;
 update public.custom_commercial_offer_orders set state='canceled',last_payment_event_created=p_created,updated_at=now() where offer_id=p_offer;
 return 'canceled';
end $$;
revoke all on function public.custom_offer_apply_lifecycle(uuid,text,text,text,bigint,text) from public,anon,authenticated;
grant execute on function public.custom_offer_apply_lifecycle(uuid,text,text,text,bigint,text) to service_role;
commit;
