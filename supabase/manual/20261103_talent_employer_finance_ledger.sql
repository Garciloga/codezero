-- Read-only, idempotent financial projection of Stripe-confirmed Talent B2B invoices.
-- Not a bank statement or CFDI. Currency/mode are NEVER mixed.
begin;
create or replace view public.talent_employer_finance_ledger
 with (security_invoker=true) as
select
 i.id as service_invoice_id,
 i.invoice_id as stripe_invoice_id,
 i.request_id,
 r.organization_id,
 i.milestone_id,
 m.kind as milestone_kind,
 i.mode,
 i.currency,
 i.state,
 i.amount_cents as net_invoiced_cents,
 i.tax_cents as stripe_tax_cents,
 i.total_cents as gross_invoiced_cents,
 i.refunded_cents as stripe_refunded_cents,
 case when i.state='paid' then greatest(0,coalesce(i.total_cents,0)-i.refunded_cents)
  else 0 end as stripe_paid_after_refunds_cents,
 case when i.state in ('open','payment_failed') then coalesce(i.total_cents,0)
  else 0 end as stripe_unpaid_cents,
 case when i.state='disputed' then coalesce(i.total_cents,0) else 0 end as stripe_disputed_cents,
 i.sent_at,
 i.updated_at as last_reconciled_at
from public.talent_employer_service_invoices i
join public.talent_employer_requests r on r.id=i.request_id
join public.talent_employer_fee_milestones m
 on m.id=i.milestone_id and m.request_id=i.request_id
where i.invoice_id is not null;
revoke all on public.talent_employer_finance_ledger from public,anon,authenticated;
grant select on public.talent_employer_finance_ledger to service_role;
comment on view public.talent_employer_finance_ledger is
 'Stripe invoicing reconciled by signed webhook/manual owner refresh. Test and live separated; does not imply CFDI or bank settlement.';
commit;
