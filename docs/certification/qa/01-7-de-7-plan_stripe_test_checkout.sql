-- PASO 1 · parte 7 de 7 · Pegar COMPLETO en el SQL Editor de garciloga-qa (NO codezero) y ejecutar.
-- Debe terminar sin error. Luego la parte 8.

-- Stripe TEST checkout for Garciloga plans (owner authorized Stripe Test, 2026-11-20). Stripe Live is
-- untouched. Orders are idempotent by request key; every Stripe event is applied at most once. A paid
-- subscription writes the plan into organization_contracts (reference 'stripe-test:<subscription>'),
-- and the contract trigger (20261120110000) recomputes entitlements. Legacy contracts are never
-- overwritten: an organization with an active non-test contract must migrate with consent first.
begin;

create table if not exists public.commercial_plan_test_orders (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 plan_key text not null references public.commercial_plan_catalog(plan_key),
 seats integer not null check (seats between 5 and 100000),
 unit_amount_cents integer not null check (unit_amount_cents > 0),
 currency text not null default 'mxn' check (currency='mxn'),
 request_key uuid not null unique,
 actor_id uuid not null,
 stripe_session_id text unique,
 stripe_subscription_id text,
 status text not null default 'created' check (status in ('created','paid','canceled','payment_failed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key (organization_id,actor_id) references public.organization_memberships(organization_id,user_id)
);
create table if not exists public.commercial_plan_test_events (
 event_id text primary key check (event_id ~ '^evt_[A-Za-z0-9]+$'),
 event_type text not null,
 order_id uuid references public.commercial_plan_test_orders(id) on delete set null,
 outcome text not null,
 processed_at timestamptz not null default now()
);
create index if not exists plan_test_orders_subscription_idx on public.commercial_plan_test_orders(stripe_subscription_id);
alter table public.commercial_plan_test_orders enable row level security;
alter table public.commercial_plan_test_events enable row level security;
revoke all on public.commercial_plan_test_orders,public.commercial_plan_test_events from public,anon,authenticated;
grant select on public.commercial_plan_test_orders to authenticated;
drop policy if exists plan_test_orders_admin_read on public.commercial_plan_test_orders;
create policy plan_test_orders_admin_read on public.commercial_plan_test_orders for select to authenticated
 using (codezero_private.screening_is_admin(organization_id));

-- Admin creates (or re-reads, same request key) an order. Paid company plans only, min 5 seats.
create or replace function public.commercial_plan_test_order_create(p_org uuid,p_plan text,p_seats integer,p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.commercial_plan_catalog; o public.commercial_plan_test_orders; k public.organization_contracts;
begin
 if p_org is null or not codezero_private.screening_is_admin(p_org) then raise exception 'PLAN_FORBIDDEN' using errcode='42501'; end if;
 select * into o from public.commercial_plan_test_orders where request_key=p_request;
 if found then
  if o.organization_id<>p_org or o.plan_key<>p_plan or o.seats<>p_seats then raise exception 'PLAN_REQUEST_KEY_REUSED' using errcode='22023'; end if;
  return jsonb_build_object('orderId',o.id,'unitAmountCents',o.unit_amount_cents,'existing',true,'sessionId',o.stripe_session_id);
 end if;
 select * into p from public.commercial_plan_catalog where plan_key=p_plan;
 if not found or p.audience<>'company' or p.proposed_annual_monthly_mxn<=0 or p.status='retired'
 then raise exception 'PLAN_NOT_PURCHASABLE' using errcode='22023'; end if;
 if p_seats is null or p_seats < greatest(p.min_seats,5) or p_seats > 100000 then raise exception 'PLAN_MIN_SEATS' using errcode='22023'; end if;
 select * into k from public.organization_contracts where organization_id=p_org;
 if found and k.active and k.valid_until>now() and k.reference not like 'stripe-test:%'
 then raise exception 'LEGACY_CONTRACT_MIGRATION_REQUIRED' using errcode='22023'; end if;
 if found and k.active and k.valid_until>now() and k.plan_name=p_plan and k.seat_limit>=p_seats
 then raise exception 'PLAN_ALREADY_ACTIVE' using errcode='22023'; end if;
 if found and k.active and k.valid_until>now() and p_seats < k.seat_limit
 then raise exception 'PLAN_SEAT_REDUCTION_AT_RENEWAL' using errcode='22023'; end if;
 insert into public.commercial_plan_test_orders(organization_id,plan_key,seats,unit_amount_cents,request_key,actor_id)
 values(p_org,p_plan,p_seats,(p.proposed_annual_monthly_mxn*12*100)::integer,p_request,auth.uid()) returning * into o;
 -- Upgrades/seat expansions modify the existing TEST subscription (Stripe prorates); never a second one.
 return jsonb_build_object('orderId',o.id,'unitAmountCents',o.unit_amount_cents,'existing',false,'sessionId',null,
  'existingSubscription',case when found and k.active and k.valid_until>now() and k.reference like 'stripe-test:sub_%'
    then substr(k.reference,13) end);
end $$;

create or replace function public.commercial_plan_test_order_bind(p_order uuid,p_session text)
returns boolean language plpgsql security definer set search_path='' as $$
declare o public.commercial_plan_test_orders;
begin
 select * into o from public.commercial_plan_test_orders where id=p_order for update;
 if not found or o.actor_id<>auth.uid() or not codezero_private.screening_is_admin(o.organization_id) then raise exception 'PLAN_FORBIDDEN' using errcode='42501'; end if;
 if p_session is null or p_session !~ '^cs_test_[A-Za-z0-9]+$' then raise exception 'PLAN_TEST_SESSION_REQUIRED' using errcode='22023'; end if;
 if o.stripe_session_id is not null and o.stripe_session_id<>p_session then raise exception 'PLAN_SESSION_ALREADY_BOUND' using errcode='22023'; end if;
 update public.commercial_plan_test_orders set stripe_session_id=p_session,updated_at=now() where id=p_order;
 return true;
end $$;

-- Service role only (verified webhook). p_status: 'paid' | 'canceled' | 'payment_failed'.
create or replace function public.commercial_plan_test_apply(
 p_event text,p_type text,p_order uuid,p_subscription text,p_status text,p_period_end timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.commercial_plan_test_orders; k public.organization_contracts; v_ref text;
begin
 if p_event is null or p_event !~ '^evt_[A-Za-z0-9]+$' or p_status not in ('paid','canceled','payment_failed')
 then raise exception 'PLAN_EVENT_INVALID' using errcode='22023'; end if;
 insert into public.commercial_plan_test_events(event_id,event_type,order_id,outcome) values(p_event,p_type,p_order,'processing')
 on conflict (event_id) do nothing;
 if not found then return jsonb_build_object('duplicate',true); end if;
 select * into o from public.commercial_plan_test_orders where id=p_order for update;
 if not found then update public.commercial_plan_test_events set outcome='unknown_order' where event_id=p_event; return jsonb_build_object('applied',false,'reason','unknown_order'); end if;
 if p_subscription is null or p_subscription !~ '^sub_[A-Za-z0-9]+$' then raise exception 'PLAN_EVENT_INVALID' using errcode='22023'; end if;
 if o.stripe_subscription_id is not null and o.stripe_subscription_id<>p_subscription then raise exception 'PLAN_SUBSCRIPTION_MISMATCH' using errcode='22023'; end if;
 v_ref := 'stripe-test:'||p_subscription;
 select * into k from public.organization_contracts where organization_id=o.organization_id for update;
 if found and k.active and k.valid_until>now() and k.reference not like 'stripe-test:%' then
  update public.commercial_plan_test_events set outcome='legacy_contract_preserved' where event_id=p_event;
  return jsonb_build_object('applied',false,'reason','legacy_contract_preserved');
 end if;
 if p_status='paid' then
  if p_period_end is null or p_period_end<=now() then raise exception 'PLAN_PERIOD_END_REQUIRED' using errcode='22023'; end if;
  insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
  values(o.organization_id,v_ref,o.seats,o.plan_key,p_period_end,true,o.actor_id)
  on conflict (organization_id) do update set reference=excluded.reference,seat_limit=excluded.seat_limit,plan_name=excluded.plan_name,
   valid_until=excluded.valid_until,active=true,recorded_by=excluded.recorded_by,updated_at=now();
 elsif found and k.reference=v_ref then
  update public.organization_contracts set active=false,updated_at=now() where organization_id=o.organization_id;
 end if;
 update public.commercial_plan_test_orders set status=p_status,stripe_subscription_id=p_subscription,updated_at=now() where id=o.id;
 update public.commercial_plan_test_events set outcome=p_status where event_id=p_event;
 return jsonb_build_object('applied',true,'status',p_status,'organizationId',o.organization_id);
end $$;

revoke all on function public.commercial_plan_test_order_create(uuid,text,integer,uuid) from public,anon,authenticated;
revoke all on function public.commercial_plan_test_order_bind(uuid,text) from public,anon,authenticated;
revoke all on function public.commercial_plan_test_apply(text,text,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.commercial_plan_test_order_create(uuid,text,integer,uuid) to authenticated;
grant execute on function public.commercial_plan_test_order_bind(uuid,text) to authenticated;
grant execute on function public.commercial_plan_test_apply(text,text,uuid,text,text,timestamptz) to service_role;
commit;
