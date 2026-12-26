-- Background Screening · Stripe checkout for prepaid credits.
-- The price and the number of credits always come from the Stripe Price the owner configures
-- (metadata.screening_credits); nothing here sets commercial prices. Credits are issued only by the
-- signed webhook after Stripe confirms payment, exactly once per Checkout Session.

create table if not exists public.screening_credit_orders (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 client_id uuid not null references public.screening_clients(id) on delete cascade,
 price_id text not null check (price_id ~ '^price_[A-Za-z0-9]{6,80}$'),
 credits integer not null check (credits between 1 and 100000),
 amount_cents bigint not null check (amount_cents > 0),
 currency text not null check (currency ~ '^[A-Z]{3}$'),
 mode text not null check (mode in ('test','live')),
 status text not null default 'pending' check (status in ('pending','paid','cancelled','expired','refunded')),
 stripe_session_id text unique,
 stripe_payment_intent text,
 requested_by uuid not null,
 requested_as text not null check (requested_as in ('operator','client')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
-- One open order per client and Price: repeated clicks reuse it instead of creating a second charge.
create unique index if not exists screening_credit_orders_one_pending
 on public.screening_credit_orders(client_id,price_id) where status='pending';
create index if not exists screening_credit_orders_pi_idx on public.screening_credit_orders(stripe_payment_intent);

alter table public.screening_credit_orders enable row level security;
drop policy if exists screening_credit_orders_read on public.screening_credit_orders;
create policy screening_credit_orders_read on public.screening_credit_orders for select to authenticated using (
 codezero_private.screening_can(organization_id,'billing') or codezero_private.screening_client_access(client_id,'billing'));
revoke insert,update,delete on public.screening_credit_orders from anon,authenticated;

-- Called by the checkout server action with the buyer's session: authorizes the buyer
-- (operator with billing permission, or client portal user allowed to see billing) and
-- opens (or reuses) the pending order. Amount/credits are read from Stripe by the server.
create or replace function public.screening_credit_order_open(p_client uuid,p_price text,p_credits integer,p_amount bigint,p_currency text,p_mode text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cl public.screening_clients; v_as text; o public.screening_credit_orders; s public.screening_org_settings;
begin
 select * into cl from public.screening_clients where id=p_client and active;
 if not found then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if codezero_private.screening_can(cl.organization_id,'billing') then v_as := 'operator';
 elsif codezero_private.screening_client_access(p_client,'billing') then v_as := 'client';
 else raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 select * into s from public.screening_org_settings where organization_id=cl.organization_id;
 if s.is_demo then raise exception 'SCREENING_DEMO_NO_PAYMENTS' using errcode='22023'; end if;
 if p_mode='live' and not coalesce(s.real_charges_enabled,false) then raise exception 'SCREENING_REAL_CHARGES_DISABLED' using errcode='22023'; end if;
 select * into o from public.screening_credit_orders where client_id=p_client and price_id=p_price and status='pending' for update;
 if found then
  if o.amount_cents=p_amount and o.credits=p_credits and o.currency=upper(p_currency) and o.mode=p_mode then
   return jsonb_build_object('orderId',o.id,'sessionId',o.stripe_session_id,'organizationId',o.organization_id);
  end if;
  update public.screening_credit_orders set status='cancelled',updated_at=now() where id=o.id;
 end if;
 insert into public.screening_credit_orders(organization_id,client_id,price_id,credits,amount_cents,currency,mode,requested_by,requested_as)
 values(cl.organization_id,p_client,p_price,p_credits,p_amount,upper(p_currency),p_mode,auth.uid(),v_as) returning * into o;
 return jsonb_build_object('orderId',o.id,'sessionId',null,'organizationId',o.organization_id);
exception when check_violation then raise exception 'SCREENING_INVALID_CREDITS' using errcode='22023';
end $$;

-- Server-side only (service role): bookkeeping of the Stripe session for the open order.
create or replace function public.screening_credit_order_session(p_order uuid,p_session text,p_status text)
returns void language sql security definer set search_path='' as $$
 update public.screening_credit_orders set
  stripe_session_id=coalesce(p_session,stripe_session_id),
  status=case when p_status in ('cancelled','expired') and status='pending' then p_status else status end,
  updated_at=now()
 where id=p_order
$$;

-- The order row itself is the audit trail (who, as what, amount, mode, Stripe ids, status).
-- Webhook (service role): issues credits once, after reconciling session, order and amount.
create or replace function public.screening_credit_order_paid(p_order uuid,p_session text,p_payment_intent text,p_amount bigint,p_currency text)
returns boolean language plpgsql security definer set search_path='' as $$
declare o public.screening_credit_orders; v_id uuid;
begin
 select * into o from public.screening_credit_orders where id=p_order for update;
 if not found then raise exception 'SCREENING_ORDER_NOT_FOUND' using errcode='22023'; end if;
 if (o.stripe_session_id is not null and o.stripe_session_id<>p_session) or o.amount_cents<>p_amount or o.currency<>upper(p_currency) then
  raise exception 'SCREENING_RECONCILIATION_MISMATCH' using errcode='22023';
 end if;
 if o.status in ('paid','refunded') then return false; end if;
 insert into public.screening_usage_ledger(organization_id,client_id,kind,credits,amount_cents,currency,status,idempotency_key,note,created_by)
 values(o.organization_id,o.client_id,'credit_purchase',o.credits,o.amount_cents,o.currency,case when o.mode='live' then 'posted' else 'test' end,
  'stripe:'||p_session,'Stripe Checkout '||o.mode,o.requested_by)
 on conflict(organization_id,idempotency_key) do nothing returning id into v_id;
 update public.screening_credit_orders set status='paid',stripe_session_id=p_session,stripe_payment_intent=p_payment_intent,updated_at=now() where id=o.id;
 if v_id is null then return false; end if;
 update public.screening_clients set credit_balance=credit_balance+o.credits where id=o.client_id;
 return true;
end $$;

-- Webhook (service role): full refund reverses the credits still available (never below zero).
create or replace function public.screening_credit_order_refunded(p_payment_intent text)
returns integer language plpgsql security definer set search_path='' as $$
declare o public.screening_credit_orders; v_bal int; v_take int; v_id uuid;
begin
 select * into o from public.screening_credit_orders where stripe_payment_intent=p_payment_intent and status='paid' for update;
 if not found then return 0; end if;
 select credit_balance into v_bal from public.screening_clients where id=o.client_id for update;
 v_take := least(coalesce(v_bal,0),o.credits);
 insert into public.screening_usage_ledger(organization_id,client_id,kind,credits,amount_cents,currency,status,idempotency_key,note)
 values(o.organization_id,o.client_id,'refund',-v_take,-o.amount_cents,o.currency,case when o.mode='live' then 'posted' else 'test' end,
  'stripe-refund:'||o.stripe_session_id,
  case when v_take<o.credits then format('Reembolso Stripe: %s créditos ya consumidos no se revirtieron',o.credits-v_take) else 'Reembolso Stripe' end)
 on conflict(organization_id,idempotency_key) do nothing returning id into v_id;
 update public.screening_credit_orders set status='refunded',updated_at=now() where id=o.id;
 if v_id is null then return 0; end if;
 update public.screening_clients set credit_balance=credit_balance-v_take where id=o.client_id;
 return v_take;
end $$;

revoke all on function public.screening_credit_order_open(uuid,text,integer,bigint,text,text) from public,anon,authenticated;
grant execute on function public.screening_credit_order_open(uuid,text,integer,bigint,text,text) to authenticated;
revoke all on function public.screening_credit_order_session(uuid,text,text) from public,anon,authenticated;
revoke all on function public.screening_credit_order_paid(uuid,text,text,bigint,text) from public,anon,authenticated;
revoke all on function public.screening_credit_order_refunded(text) from public,anon,authenticated;
grant execute on function public.screening_credit_order_session(uuid,text,text) to service_role;
grant execute on function public.screening_credit_order_paid(uuid,text,text,bigint,text) to service_role;
grant execute on function public.screening_credit_order_refunded(text) to service_role;
