-- Stripe TEST-only invoice/checkout ledger for independent Talent On Demand.
-- No Stripe Live activation, no taxes entered manually, no new subscription entitlement.
begin;
create table if not exists public.talent_od_payments (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique references public.talent_od_requests(id) on delete restrict,
 purpose text not null check(purpose in ('talent_per_use','headhunting_success')),
 net_cents bigint not null check(net_cents between 100 and 10000000000),
 currency text not null default 'MXN' check(currency='MXN'),
 quote_hash text not null check(quote_hash ~ '^[a-f0-9]{64}$'),
 status text not null default 'pending' check(status in ('pending','checkout_open','paid')),
 stripe_checkout_id text unique,
 checkout_url text,
 expires_at timestamptz,
 stripe_payment_intent_id text,
 webhook_event_id text unique,
 paid_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check ((status='pending' and stripe_checkout_id is null and paid_at is null)
  or (status='checkout_open' and stripe_checkout_id is not null and expires_at is not null and paid_at is null)
  or (status='paid' and stripe_checkout_id is not null and paid_at is not null and webhook_event_id is not null))
);
create index if not exists talent_od_payments_status_idx on public.talent_od_payments(status,created_at desc);
alter table public.talent_od_payments enable row level security;
revoke all on public.talent_od_payments from public,anon,authenticated;
grant select,insert,update on public.talent_od_payments to service_role;

-- Called only by signed Stripe test webhook after Stripe event verification.
-- Atomic status transition prevents unlocking features for unverified checkout redirects.
create or replace function public.talent_od_commit_test_payment_v1(
 p_payment uuid,p_session text,p_event text,p_intent text,p_subtotal bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
declare row_payment public.talent_od_payments;
declare r public.talent_od_requests;
declare q public.talent_od_quotes;
begin
 select * into row_payment from public.talent_od_payments where id=p_payment for update;
 if not found or row_payment.stripe_checkout_id is distinct from p_session
  or row_payment.net_cents<>p_subtotal or p_event is null or length(p_event)<8
  or row_payment.currency<>'MXN' then raise exception 'TALENT_OD_PAYMENT_MISMATCH'; end if;
 if row_payment.status='paid' then
  if row_payment.webhook_event_id is distinct from p_event then return false; end if;
  return true;
 end if;
 if row_payment.status<>'checkout_open' then raise exception 'TALENT_OD_PAYMENT_NOT_OPEN'; end if;
 select * into r from public.talent_od_requests where id=row_payment.request_id for update;
 select * into q from public.talent_od_quotes
  where request_id=r.id and state='accepted' and quote_hash=row_payment.quote_hash for update;
 if not found then raise exception 'TALENT_OD_ACCEPTED_QUOTE_REQUIRED'; end if;
 if row_payment.purpose='talent_per_use' then
  if r.service<>'talent_per_use' or r.status<>'payment_pending'
   or q.model<>'fixed_per_use' or q.amount_cents<>row_payment.net_cents then
   raise exception 'TALENT_OD_PAID_TOOLKIT_CONFLICT';end if;
  update public.talent_od_requests set status='accepted',updated_at=now() where id=r.id;
 else
  if r.service<>'headhunting_success' or r.status<>'hired' or
   not exists(select 1 from public.talent_od_placements x where x.request_id=r.id
    and x.invoice_status='review' and x.fee_net_cents=row_payment.net_cents
    and x.quote_hash=row_payment.quote_hash) then
   raise exception 'TALENT_OD_PAID_PLACEMENT_CONFLICT';end if;
 end if;
 update public.talent_od_payments set status='paid',paid_at=now(),
  stripe_payment_intent_id=p_intent,webhook_event_id=p_event,updated_at=now()
  where id=p_payment;
 insert into public.talent_od_events(request_id,event_type,detail,visibility,actor_id)
  values(r.id,'stripe_test_payment_verified',
   'Pago de prueba verificado con firma Stripe; conciliar y no emitir CFDI desde este evento',
   'client',null);
 return true;
end $$;
revoke all on function public.talent_od_commit_test_payment_v1(uuid,text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.talent_od_commit_test_payment_v1(uuid,text,text,text,bigint) to service_role;
commit;
