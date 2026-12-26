import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const course=read('supabase/migrations/20261110180000_harkat_customer360_course_attendance_usage.sql');
const payment=read('supabase/migrations/20261110181000_harkat_customer360_payment_reconciliation.sql');
const page=read('app/admin/direccion/clientes/[accountId]/page.tsx');
const adoption=read('lib/crm-customer-adoption.ts');
const commercial=read('lib/crm-customer-commercial.ts');

test('training decisions and digital attendance acknowledgements count user acts only in the connected company',()=>{
 for(const token of [
  'public.organization_course_decision_drafts d',
  'd.submitted_at is not null',
  'c.organization_id=d.organization_id',
  'm.user_id=d.user_id',
  'public.tt_mx_attendance_acknowledgements ack',
  'c.organization_id=ack.organization_id',
  'm.user_id=ack.accepted_by',
  'course_decision_actions_30d',
  'attendance_ack_actions_30d',
  'count(distinct user_id)',
 ])assert.ok(course.includes(token),token);
 assert.ok(page.includes('usage.course_decision_actions_30d'));
 assert.ok(page.includes('usage.attendance_ack_actions_30d'));
 assert.ok(adoption.includes('course_decision_actions_30d:number'));
 assert.ok(adoption.includes('attendance_ack_actions_30d:number'));
});
test('reconciliation uses enterprise paid LIVE receipts and never requires granted entitlements',()=>{
 for(const token of [
  'public.enterprise_live_payment_receipts r',
  'c.organization_id=r.organization_id',
  'r.livemode=true',
  'r.amount_paid_cents>0',
  'public.stripe_invoice_finance_snapshots i',
  'r.stripe_invoice_id=i.invoice_id',
  'public.stripe_invoice_charge_links l',
  'public.stripe_refund_charge_links ref',
  'ref.charge_id=l.charge_id',
  'i.paid_cents is distinct from r.amount_paid_cents',
  "i.reconciliation_status is distinct from 'verified'",
  'linked_refund_observed',
  'finance_matched_refund_unchecked',
 ])assert.ok(payment.includes(token),token);
 assert.ok(!payment.includes('r.entitlements_granted=true'));
 assert.ok(!commercial.includes('r.livemode&&r.entitlements_granted'));
 assert.ok(page.includes('No se registra concesión de derechos'));
});
test('financial reconciliation remains service-only, read-only and owner-private',()=>{
 for(const token of [
  'language sql stable security invoker',
  'revoke all on function public.crm_customer_payment_reconciliation(uuid) from public,anon,authenticated',
  'grant execute on function public.crm_customer_payment_reconciliation(uuid) to service_role',
 ])assert.ok(payment.includes(token),token);
 assert.ok(!payment.includes('insert into public.stripe'));
 assert.ok(!payment.includes('update public.stripe'));
 assert.ok(page.includes("role!=='owner'"));
 assert.ok(page.includes("admin.rpc('crm_customer_payment_reconciliation'"));
 assert.ok(page.includes('paymentEvidence.finance_status'));
 assert.ok(page.includes('observed_refund_count'));
});
