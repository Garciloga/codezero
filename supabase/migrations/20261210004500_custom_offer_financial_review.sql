-- Payment proof and financial review. No automatic refund, cancellation or
-- restoration of rights: financial disputes are reviewed by the operator.
begin;
create table public.custom_offer_payment_proofs(
 stripe_invoice_id text primary key references public.custom_commercial_offer_receipts(stripe_invoice_id),
 stripe_payment_intent_id text not null unique check(stripe_payment_intent_id ~ '^pi_'),
 stripe_charge_id text not null unique check(stripe_charge_id ~ '^ch_'),
 amount_cents bigint not null check(amount_cents>0),
 created_at timestamptz not null default now()
);
create table public.custom_offer_financial_incidents(
 stripe_event_id text primary key check(stripe_event_id ~ '^evt_'),
 offer_id uuid not null references public.custom_commercial_offer_orders(offer_id),
 stripe_invoice_id text not null check(stripe_invoice_id ~ '^in_'),
 stripe_charge_id text not null check(stripe_charge_id ~ '^ch_'),
 event_kind text not null check(event_kind in ('refund','dispute','payment_review')),
 provider_status text not null check(length(provider_status) between 1 and 80),
 amount_cents bigint not null check(amount_cents>=0),
 observed_at timestamptz not null default now(),
 resolved_at timestamptz
);
create index custom_offer_incident_open on public.custom_offer_financial_incidents(offer_id) where resolved_at is null;
alter table public.custom_offer_payment_proofs enable row level security;
alter table public.custom_offer_financial_incidents enable row level security;
revoke all on public.custom_offer_payment_proofs,public.custom_offer_financial_incidents from public,anon,authenticated;
grant select on public.custom_offer_payment_proofs,public.custom_offer_financial_incidents to service_role;
create function public.custom_offer_record_proof(p_offer uuid,p_invoice text,p_intent text,p_charge text,p_amount bigint)
returns text language plpgsql security definer set search_path='' as $$
declare r public.custom_commercial_offer_receipts; proof public.custom_offer_payment_proofs;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 perform 1 from public.custom_commercial_offer_orders where offer_id=p_offer for update;
 select * into r from public.custom_commercial_offer_receipts where stripe_invoice_id=p_invoice and offer_id=p_offer;
 if not found or r.total_cents is distinct from p_amount then raise exception 'CUSTOM_PROOF_RECEIPT_INVALID';end if;
 insert into public.custom_offer_payment_proofs(stripe_invoice_id,stripe_payment_intent_id,stripe_charge_id,amount_cents)
 values(p_invoice,p_intent,p_charge,p_amount) on conflict(stripe_invoice_id) do nothing;
 select * into proof from public.custom_offer_payment_proofs where stripe_invoice_id=p_invoice;
 if proof.stripe_payment_intent_id is distinct from p_intent or proof.stripe_charge_id is distinct from p_charge
  or proof.amount_cents is distinct from p_amount then raise exception 'CUSTOM_PROOF_COLLISION';end if;
 return 'recorded';
end $$;
revoke all on function public.custom_offer_record_proof(uuid,text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.custom_offer_record_proof(uuid,text,text,text,bigint) to service_role;
create function public.custom_offer_record_incident(p_offer uuid,p_invoice text,p_charge text,p_event text,p_kind text,p_status text,p_amount bigint)
returns text language plpgsql security definer set search_path='' as $$
declare o public.custom_commercial_offer_orders; r public.custom_offer_financial_incidents;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=p_offer for update;
 if not found then raise exception 'CUSTOM_INCIDENT_ORDER_MISSING';end if;
 insert into public.custom_offer_financial_incidents(stripe_event_id,offer_id,stripe_invoice_id,stripe_charge_id,event_kind,provider_status,amount_cents)
 values(p_event,p_offer,p_invoice,p_charge,p_kind,p_status,p_amount) on conflict(stripe_event_id) do nothing;
 if not found then
  select * into r from public.custom_offer_financial_incidents where stripe_event_id=p_event;
  if r.offer_id<>p_offer or r.stripe_invoice_id<>p_invoice or r.stripe_charge_id<>p_charge or r.event_kind<>p_kind
  then raise exception 'CUSTOM_INCIDENT_COLLISION';end if;
  return 'duplicate';
 end if;
 update public.custom_commercial_offer_receipts set fulfillment_status='review'
 where stripe_invoice_id=p_invoice and offer_id=p_offer and fulfillment_status='pending';
 insert into public.commercial_audit_log(organization_id,actor,action,subject,after)
 values(o.organization_id,'stripe:'||p_event,'custom_financial_review',p_offer::text,
 jsonb_build_object('kind',p_kind,'invoice',p_invoice,'status',p_status,'amount_cents',p_amount));
 return 'recorded';
end $$;
revoke all on function public.custom_offer_record_incident(uuid,text,text,text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.custom_offer_record_incident(uuid,text,text,text,text,text,bigint) to service_role;
-- Guard inside the SAME transaction as fulfillment. Never rely on an API
-- preflight alone to prevent a financially disputed invoice granting rights.
create function codezero_private.custom_offer_guard_fulfillment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.fulfillment_status='fulfilled' and old.fulfillment_status is distinct from 'fulfilled' then
  if not exists(select 1 from public.custom_offer_payment_proofs p where p.stripe_invoice_id=new.stripe_invoice_id and p.amount_cents=new.total_cents)
   or exists(select 1 from public.custom_offer_financial_incidents i where i.offer_id=new.offer_id and i.resolved_at is null)
  then raise exception 'CUSTOM_FINANCIAL_REVIEW_REQUIRED';end if;
 end if;
 return new;
end $$;
revoke all on function codezero_private.custom_offer_guard_fulfillment() from public,anon,authenticated;
create trigger custom_offer_guard_fulfillment before update of fulfillment_status on public.custom_commercial_offer_receipts
 for each row execute function codezero_private.custom_offer_guard_fulfillment();
commit;
