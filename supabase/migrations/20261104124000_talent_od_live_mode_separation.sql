-- Add live payment separation; does not enable Live, store credentials, charge, or issue CFDI.
begin;
alter table public.talent_od_payments
 add column if not exists stripe_mode text not null default 'test'
 check(stripe_mode in ('test','live'));
do $$ begin
 if not exists(select 1 from pg_constraint where conname='talent_od_checkout_mode_integrity') then
  alter table public.talent_od_payments add constraint talent_od_checkout_mode_integrity
  check(stripe_checkout_id is null or
   (stripe_mode='test' and stripe_checkout_id like 'cs_test_%') or
   (stripe_mode='live' and stripe_checkout_id like 'cs_live_%')) not valid;
 end if;
end $$;
-- Prevent cross-mode payment confirmation by all historical Test RPCs.
create or replace function public.talent_od_commit_test_payment_v2(
 p_payment uuid,p_session text,p_event text,p_intent text,
 p_subtotal bigint,p_tax bigint,p_total bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
declare row_payment public.talent_od_payments;
declare r public.talent_od_requests;
declare q public.talent_od_quotes;
begin
 if p_subtotal<100 or p_tax<0 or p_total<>p_subtotal+p_tax then
  raise exception 'TALENT_OD_STRIPE_TAX_MISMATCH';end if;
 select * into row_payment from public.talent_od_payments where id=p_payment for update;
 if not found or row_payment.stripe_mode<>'test' or row_payment.stripe_checkout_id is distinct from p_session
  or row_payment.net_cents<>p_subtotal or p_event is null or length(p_event)<8
  or row_payment.currency<>'MXN' then raise exception 'TALENT_OD_PAYMENT_MISMATCH'; end if;
 if row_payment.status='paid' then
  if row_payment.webhook_event_id is distinct from p_event then return false; end if;
  if row_payment.tax_cents is distinct from p_tax
    or row_payment.total_cents is distinct from p_total then
   raise exception 'TALENT_OD_REPLAY_AMOUNT_MISMATCH';end if;
  return true;
 end if;
 if row_payment.status<>'checkout_open' then raise exception 'TALENT_OD_PAYMENT_NOT_OPEN';end if;
 select * into r from public.talent_od_requests where id=row_payment.request_id for update;
 select * into q from public.talent_od_quotes
  where request_id=r.id and state='accepted' and quote_hash=row_payment.quote_hash for update;
 if not found then raise exception 'TALENT_OD_ACCEPTED_QUOTE_REQUIRED';end if;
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
 update public.talent_od_payments set status='paid',paid_at=now(),tax_cents=p_tax,
  total_cents=p_total,stripe_payment_intent_id=p_intent,webhook_event_id=p_event,
  updated_at=now() where id=p_payment;
 insert into public.talent_od_events(request_id,event_type,detail,visibility,actor_id)
 values(r.id,'stripe_test_payment_verified',
  'Pago de prueba verificado, impuestos calculados por Stripe; factura fiscal no emitida',
  'client',null);
 return true;
end $$;
-- Atomic confirmation of a Stripe Live payment; only callable with service_role AFTER signed webhook.
create or replace function public.talent_od_commit_live_payment_v1(
 p_payment uuid,p_session text,p_event text,p_intent text,
 p_subtotal bigint,p_tax bigint,p_total bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
declare row_payment public.talent_od_payments;
declare r public.talent_od_requests;
declare q public.talent_od_quotes;
begin
 if p_subtotal<100 or p_tax<0 or p_total<>p_subtotal+p_tax then
  raise exception 'TALENT_OD_STRIPE_TAX_MISMATCH';end if;
 select * into row_payment from public.talent_od_payments where id=p_payment for update;
 if not found or row_payment.stripe_mode<>'live' or p_session not like 'cs_live_%' or row_payment.stripe_checkout_id is distinct from p_session
  or row_payment.net_cents<>p_subtotal or p_event is null or length(p_event)<8
  or row_payment.currency<>'MXN' then raise exception 'TALENT_OD_PAYMENT_MISMATCH'; end if;
 if row_payment.status='paid' then
  if row_payment.webhook_event_id is distinct from p_event then return false; end if;
  if row_payment.tax_cents is distinct from p_tax
    or row_payment.total_cents is distinct from p_total then
   raise exception 'TALENT_OD_REPLAY_AMOUNT_MISMATCH';end if;
  return true;
 end if;
 if row_payment.status<>'checkout_open' then raise exception 'TALENT_OD_PAYMENT_NOT_OPEN';end if;
 select * into r from public.talent_od_requests where id=row_payment.request_id for update;
 select * into q from public.talent_od_quotes
  where request_id=r.id and state='accepted' and quote_hash=row_payment.quote_hash for update;
 if not found then raise exception 'TALENT_OD_ACCEPTED_QUOTE_REQUIRED';end if;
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
 update public.talent_od_payments set status='paid',paid_at=now(),tax_cents=p_tax,
  total_cents=p_total,stripe_payment_intent_id=p_intent,webhook_event_id=p_event,
  updated_at=now() where id=p_payment;
 insert into public.talent_od_events(request_id,event_type,detail,visibility,actor_id)
 values(r.id,'stripe_live_payment_verified',
  'Cobro real verificado mediante firma Stripe; requiere conciliación fiscal y CFDI externo',
  'client',null);
 return true;
end $$;
revoke all on function public.talent_od_commit_test_payment_v2(uuid,text,text,text,bigint,bigint,bigint) from public,anon,authenticated;
grant execute on function public.talent_od_commit_test_payment_v2(uuid,text,text,text,bigint,bigint,bigint) to service_role;
revoke all on function public.talent_od_commit_live_payment_v1(uuid,text,text,text,bigint,bigint,bigint) from public,anon,authenticated;
grant execute on function public.talent_od_commit_live_payment_v1(uuid,text,text,text,bigint,bigint,bigint) to service_role;
commit;
