import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const bridge=read('supabase/migrations/20261110180500_harkat_customer360_stripe_evidence_prerequisites.sql');
const extended=read('supabase/migrations/20261110190000_harkat_customer360_schema_stripe_prereq_check.sql');
const release=read('docs/harkat-customer360-release-readiness.md');

test('bridge uses private existing-schema compatible evidence tables with no client grants',()=>{
 for(const table of [
 'stripe_invoice_finance_snapshots','stripe_invoice_charge_links','stripe_refund_charge_links']){
  assert.ok(bridge.includes('create table if not exists public.'+table),table);
  assert.ok(bridge.includes('alter table public.'+table+' enable row level security'),table);
  assert.ok(bridge.includes('revoke all on public.'+table+' from public,anon,authenticated'),table);
  assert.ok(bridge.includes(' to service_role'),table);
  assert.ok(extended.includes("('"+table+"')"),table);
 }
 assert.ok(bridge.includes("reconciliation_status text not null default 'pending'"));
 assert.ok(bridge.includes('needs_payment_review boolean not null default true'));
 assert.ok(bridge.includes('constraint stripe_finance_invoice_paid check'));
 assert.ok(bridge.includes('allocated_cents bigint not null check(allocated_cents>0)'));
 assert.ok(bridge.includes('amount_cents bigint not null check(amount_cents>0)'));
});
test('evidence bridge has no charge, webhook, entitlement or refund actions',()=>{
 assert.doesNotMatch(bridge,/\b(?:update|delete from|truncate)\s+public\./i);
 assert.doesNotMatch(bridge,/\bfetch\(|http_post\(|stripe\.refund|checkout\.sessions/);
 assert.ok(!bridge.includes('enterprise_live_payment_receipts'));
 assert.ok(!bridge.includes('organization_module_entitlements'));
});
test('final private 22-point check cannot mean Stripe, customer or cron certification',()=>{
 for(const token of [
 "'real_customer_certified',false",
 "'live_payment_certified',false",
 "'cron_execution_certified',false",
 "('stripe_invoice_finance_snapshots')",
 "('stripe_invoice_charge_links')",
 "('stripe_refund_charge_links')",
 "has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')",
 ])assert.ok(extended.includes(token),token);
 assert.ok(extended.includes('grant execute on function public.crm_customer360_schema_readiness()'));
});
test('migration order creates finance source tables before reader and updates readiness last',()=>{
 const a=release.indexOf('20261110180500_harkat_customer360_stripe_evidence_prerequisites.sql');
 const b=release.indexOf('20261110181000_harkat_customer360_payment_reconciliation.sql');
 const c=release.indexOf('20261110185000_harkat_customer360_schema_readiness.sql');
 const d=release.indexOf('20261110190000_harkat_customer360_schema_stripe_prereq_check.sql');
 assert.ok(a>0&&b>a&&c>b&&d>c);
 assert.ok(release.includes('checks_passed=24'));
 assert.ok(release.includes('checks_total=24'));
});

test('support compatibility is sequenced before support readers and requires 24 release checks',()=>{
 const support=read('supabase/migrations/20261110172500_harkat_customer360_support_metrics_prerequisites.sql');
 const ready=read('supabase/migrations/20261110191000_harkat_customer360_schema_support_prereq_check.sql');
 const a=release.indexOf('20261110172500_harkat_customer360_support_metrics_prerequisites.sql');
 const b=release.indexOf('20261110173000_harkat_customer360_support_links.sql');
 const c=release.indexOf('20261110191000_harkat_customer360_schema_support_prereq_check.sql');
 assert.ok(a>0&&b>a&&c>b);
 for(const token of ['add column if not exists first_response_at timestamptz',
  'add column if not exists reopened_count integer not null default 0',
  'support_tickets_customer360_reopen_nonnegative'
 ])assert.ok(support.includes(token),token);
 for(const token of ['support_first_response_column','support_reopened_count_column',
  "('stripe_invoice_finance_snapshots')","('stripe_invoice_charge_links')","('stripe_refund_charge_links')",
  "'real_customer_certified',false","'live_payment_certified',false","'cron_execution_certified',false"])assert.ok(ready.includes(token),token);
 assert.doesNotMatch(support,/\b(?:delete from|truncate|update public.support_tickets)\b/i);
});
