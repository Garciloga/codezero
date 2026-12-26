-- Harkat Customer 360: conservative reconciliation coverage for live enterprise receipts.
-- Read only. Do not mutate invoices, charges, refunds, entitlements, or contracts.
-- Customer identity and linked amounts must agree before reporting a matched invoice.
begin;

create or replace function public.crm_customer_payment_reconciliation(p_account uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with customer as (
  select a.id,a.organization_id from public.crm_accounts a
  join public.organizations o on o.id=a.organization_id and o.active=true
  where a.id=p_account and a.stage='won' and a.organization_id is not null
 ),
 receipt as (
  select r.stripe_invoice_id,r.stripe_event_id,r.stripe_customer_id,
   r.received_at,r.invoice_total_cents,r.amount_paid_cents,
   r.currency,r.entitlements_granted,r.paid_period_end
  from public.enterprise_live_payment_receipts r
  join customer c on c.organization_id=r.organization_id
  where r.livemode=true and r.amount_paid_cents>0 and r.stripe_invoice_id like 'in_%'
  order by r.received_at desc,r.stripe_invoice_id desc
  limit 1
 ),
 finances as (
  select i.invoice_id,i.customer_id,i.paid_cents,i.total_cents,i.currency,
   i.reconciliation_status,i.needs_payment_review,i.needs_tax_review,i.updated_at
  from public.stripe_invoice_finance_snapshots i
  join receipt r on r.stripe_invoice_id=i.invoice_id
 ),
 charges as (
  select l.charge_id,l.allocated_cents
  from public.stripe_invoice_charge_links l
  join receipt r on r.stripe_invoice_id=l.invoice_id
 ),
 per_charge as (
  select c.charge_id,c.allocated_cents,
   coalesce(sum(ref.amount_cents),0)::bigint refunded_cents,
   count(ref.refund_id)::integer refunds
  from charges c
  left join public.stripe_refund_charge_links ref on ref.charge_id=c.charge_id
  group by c.charge_id,c.allocated_cents
 ),
 links as (
  select
   count(*)::integer charge_link_count,
   coalesce(sum(allocated_cents),0)::bigint allocated_charge_cents,
   coalesce(sum(refunds),0)::integer observed_refund_count,
   coalesce(sum(refunded_cents),0)::bigint observed_charge_refund_cents,
   coalesce(bool_or(refunded_cents>allocated_cents),false) refund_exceeds_allocation
  from per_charge
 )
 select jsonb_build_object(
  'status',case
   when r.stripe_invoice_id is null then 'no_live_receipt'
   when i.invoice_id is null then 'missing_finance_snapshot'
   when i.customer_id is distinct from r.stripe_customer_id
      or i.paid_cents is distinct from r.amount_paid_cents
      or i.total_cents is distinct from r.invoice_total_cents
      or lower(i.currency) is distinct from lower(r.currency)
      or i.reconciliation_status is distinct from 'verified'
      or i.needs_payment_review is distinct from false
      or i.needs_tax_review is distinct from false then 'finance_needs_review'
   when l.refund_exceeds_allocation then 'refund_allocation_needs_review'
   when l.charge_link_count>0
     and l.allocated_charge_cents is distinct from r.amount_paid_cents
     then 'charge_allocation_needs_review'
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
  'allocated_charge_cents',l.allocated_charge_cents,
  'observed_refund_count',l.observed_refund_count,
  'observed_charge_refund_cents',l.observed_charge_refund_cents,
  'refund_exceeds_allocation',l.refund_exceeds_allocation,
  'is_partial',true
 ) from customer c
 left join receipt r on true
 left join finances i on true
 cross join links l
$$;
revoke all on function public.crm_customer_payment_reconciliation(uuid) from public,anon,authenticated;
grant execute on function public.crm_customer_payment_reconciliation(uuid) to service_role;

commit;
