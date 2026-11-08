-- Harkat Customer 360: separate recorded LIVE payment, finance reconciliation, linked refunds, and enabled access.
-- Crucial: enterprise_live_payment_receipts currently constrains entitlements_granted=false.
-- Never filter payment evidence by entitlement grant status.
-- Read-only service RPC, one most-recent enterprise invoice, no financial mutations.
begin;

create or replace function public.crm_customer_payment_reconciliation(p_account uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with customer as (
  select a.id,a.organization_id from public.crm_accounts a
  where a.id=p_account and a.stage='won' and a.organization_id is not null
 ),
 receipt as (
  select r.stripe_invoice_id,r.stripe_event_id,r.received_at,
   r.amount_paid_cents,r.currency,r.entitlements_granted,r.paid_period_end
  from public.enterprise_live_payment_receipts r
  join customer c on c.organization_id=r.organization_id
  where r.livemode=true and r.amount_paid_cents>0 and r.stripe_invoice_id like 'in_%'
  order by r.received_at desc,r.stripe_invoice_id desc
  limit 1
 ),
 finances as (
  select i.invoice_id,i.paid_cents,i.total_cents,i.currency,
   i.reconciliation_status,i.needs_payment_review,i.needs_tax_review,i.updated_at
  from public.stripe_invoice_finance_snapshots i
  join receipt r on r.stripe_invoice_id=i.invoice_id
 ),
 linked as (
  select
   count(distinct l.charge_id)::integer as charge_link_count,
   count(ref.refund_id)::integer as observed_refund_count,
   coalesce(sum(ref.amount_cents),0)::bigint as observed_charge_refund_cents
  from receipt r
  left join public.stripe_invoice_charge_links l on l.invoice_id=r.stripe_invoice_id
  left join public.stripe_refund_charge_links ref on ref.charge_id=l.charge_id
 )
 select jsonb_build_object(
  'status',case
   when r.stripe_invoice_id is null then 'no_live_receipt'
   when i.invoice_id is null then 'missing_finance_snapshot'
   when i.paid_cents is distinct from r.amount_paid_cents
      or lower(i.currency) is distinct from lower(r.currency)
      or i.reconciliation_status is distinct from 'verified'
      or i.needs_payment_review is distinct from false
      or i.needs_tax_review is distinct from false then 'finance_needs_review'
   when l.observed_refund_count>0 then 'linked_refund_observed'
   when l.charge_link_count=0 then 'finance_matched_refund_unchecked'
   else 'finance_matched_no_refund_observed'
  end,
  'invoice_id',r.stripe_invoice_id,
  'receipt_amount_paid_cents',r.amount_paid_cents,
  'receipt_currency',r.currency,
  'receipt_recorded_at',r.received_at,
  'entitlements_granted',r.entitlements_granted,
  'finance_snapshot_exists',i.invoice_id is not null,
  'finance_paid_cents',i.paid_cents,
  'finance_status',i.reconciliation_status,
  'finance_updated_at',i.updated_at,
  'charge_link_count',l.charge_link_count,
  'observed_refund_count',l.observed_refund_count,
  'observed_charge_refund_cents',l.observed_charge_refund_cents,
  'is_partial',true
 ) from customer c
 left join receipt r on true
 left join finances i on true
 cross join linked l
$$;
revoke all on function public.crm_customer_payment_reconciliation(uuid) from public,anon,authenticated;
grant execute on function public.crm_customer_payment_reconciliation(uuid) to service_role;

commit;
