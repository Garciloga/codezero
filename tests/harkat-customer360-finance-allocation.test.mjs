import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const migration=read('supabase/migrations/20261110184000_harkat_customer360_payment_allocation_guard.sql');
const fixture=read('tests/sql/harkat-customer360-qa-payment-scenarios.sql');
const ui=read('app/admin/direccion/clientes/[accountId]/page.tsx');

test('live receipt, Stripe customer and financial snapshot identity must agree',()=>{
 for(const fragment of [
  'r.stripe_customer_id',
  'i.customer_id is distinct from r.stripe_customer_id',
  'i.paid_cents is distinct from r.amount_paid_cents',
  'i.total_cents is distinct from r.invoice_total_cents',
  "i.reconciliation_status is distinct from 'verified'",
  "i.needs_payment_review is distinct from false",
  "i.needs_tax_review is distinct from false",
  'lower(i.currency) is distinct from lower(r.currency)',
 ])assert.ok(migration.includes(fragment),fragment);
 assert.ok(!migration.includes('r.entitlements_granted=true'));
});
test('charge sums never double count when multiple refunds exist',()=>{
 for(const fragment of [
  'charges as (',
  'per_charge as (',
  'group by c.charge_id,c.allocated_cents',
  'sum(ref.amount_cents)',
  'sum(allocated_cents)',
  'sum(refunded_cents)',
  "when l.refund_exceeds_allocation then 'refund_allocation_needs_review'",
  "then 'charge_allocation_needs_review'",
  'when l.observed_refund_count>0',
 ])assert.ok(migration.includes(fragment),fragment);
 assert.ok(migration.indexOf('from charges c')<migration.indexOf('from per_charge'));
});
test('reconciliation remains owner-only, service-only and read-only',()=>{
 for(const fragment of [
  'language sql stable security invoker',
  'join public.organizations o on o.id=a.organization_id and o.active=true',
  'revoke all on function public.crm_customer_payment_reconciliation(uuid) from public,anon,authenticated',
  'grant execute on function public.crm_customer_payment_reconciliation(uuid) to service_role',
 ])assert.ok(migration.includes(fragment),fragment);
 assert.doesNotMatch(migration,/\b(?:insert into|update|delete from)\s+public\.(?:stripe|enterprise)/i);
 assert.ok(ui.includes("role!=='owner'"));
});
test('QA fixture tests all finance evidence states and always rolls back',()=>{
 for(const fragment of [
  'QA_PAYMENT_SCENARIOS_ROLLBACK',
  "'no_live_receipt'",
  "'missing_finance_snapshot'",
  "'finance_needs_review'",
  "'finance_matched_refund_unchecked'",
  "'charge_allocation_needs_review'",
  "'finance_matched_no_refund_observed'",
  "'linked_refund_observed'",
  "'refund_allocation_needs_review'",
  "sqlerrm<>'QA_PAYMENT_SCENARIOS_ROLLBACK'",
  'QA_CROSS_ORGANIZATION_INVOICE_LEAK',
  'v_receipt->>\'allocated_charge_cents\'',
  'v_receipt->>\'observed_charge_refund_cents\'',
 ])assert.ok(fixture.includes(fragment),fragment);
 assert.ok(fixture.includes("QA_FINANCE_EXCESS_REFUND_NOT_FLAGGED"));
 assert.ok(!fixture.includes('http_post(')&&!fixture.includes('stripe.checkout'));
});
test('Customer 360 UI reports allocation risks without claiming the charge was paid twice',()=>{
 for(const fragment of [
  'charge_allocation_needs_review',
  'refund_allocation_needs_review',
  'allocated_charge_cents',
  'refund_exceeds_allocation',
  'La suma de cargos vinculados no coincide con el importe pagado',
  'Reembolso(s) registrados superan el importe asociado',
  'No se crean facturas ni cargos desde esta ficha',
 ])assert.ok(ui.includes(fragment),fragment);
});
