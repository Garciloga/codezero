import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {enterpriseLiveCheckoutSelection,enterpriseLiveCheckoutGate}
 from '../lib/enterprise-live-checkout-policy.ts';
import {ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS}
 from '../lib/enterprise-modular-live-stripe-preflight.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('all seven fixed Stripe Live prices have exact annual totals at five seats',()=>{
 const expected=[120000,180000,240000,288000,348000,408000,480000];
 assert.deepEqual(ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS.map((x,i)=>{
  const p=enterpriseLiveCheckoutSelection({sku:x.priceId,seats:5});
  assert.equal(p.annualUnitCents,x.annualSeatCents);
  assert.equal(p.quantity,5);
  assert.equal(p.currency,'mxn');
  return p.annualSubtotalCents;
 }),expected);
});
test('invalid SKU, seat quantity or value shape never reaches Checkout',()=>{
 const sku=ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS[0].priceId;
 for(const input of [null,undefined,{},[],{sku:'price_fake',seats:5},
  {sku,seats:4},{sku,seats:0},{sku,seats:1001},{sku,seats:5.5},
  {sku,seats:'5'},{sku,seats:Infinity},{sku,seats:-1},{sku,quantity:5}]){
  assert.throws(()=>enterpriseLiveCheckoutSelection(input));
 }
});
test('release switch stays false even with all production flags and a fake live key',()=>{
 const flags={CODEZERO_WORKSPACE_PRODUCTION:'1',CODEZERO_ENVIRONMENT:'production',
 VERCEL_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co',
 GARCILOGA_ENTERPRISE_MODULAR_LIVE_CHECKOUT:'1',
 GARCILOGA_ENTERPRISE_MODULAR_LIVE_WEBHOOK_VERIFIED:'1',
 GARCILOGA_ENTERPRISE_MODULAR_LIVE_SCHEMA_VERIFIED:'1',
 GARCILOGA_ENTERPRISE_MODULAR_LIVE_ENTITLEMENTS_VERIFIED:'1',STRIPE_SECRET_KEY:'sk_live_fake'};
 assert.equal(enterpriseLiveCheckoutGate(flags),false);
 assert.equal(enterpriseLiveCheckoutGate({...flags,STRIPE_SECRET_KEY:'sk_test_fake'}),false);
 assert.equal(enterpriseLiveCheckoutGate({...flags,VERCEL_ENV:'preview'}),false);
});
test('public Checkout requires manager, owned tenant, CSRF, terms and rate limit',()=>{
 const route=read('app/api/enterprise-modular/live-checkout/route.ts');
 const server=read('lib/enterprise-live-checkout-server.ts');
 assert.match(route,/if\(!enterpriseLiveCheckoutGate\(\)\)return fail\('ENTERPRISE_LIVE_NOT_READY',404\)/);
 assert.match(route,/trustedWorkspaceMutation\(req,/);
 assert.match(route,/companyContext\(org\)/);
 assert.match(route,/!ctx\|\|!ctx\.manager/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/b\.terms_accepted!==true/);
 assert.match(server,/isPlatformInternalOrganization\(/);
 assert.match(server,/requireEnterpriseNoLegacyDoubleCharge\(/);
 assert.match(server,/stripe\.checkout\.sessions\.create/);
 assert.match(server,/annualSubtotalCents/);
 assert.match(server,/prices\.retrieve\(selection\.priceId\)/);
 assert.match(server,/price\.unit_amount!==selection\.annualUnitCents/);
 assert.match(server,/automatic_tax:\{enabled:true\}/);
 assert.match(server,/tax_id_collection:\{enabled:true\}/);
 assert.match(server,/expires_at:expiry/);
 assert.match(server,/idempotencyKey:'gc-enterprise-live-session-'/);
 assert.match(server,/checkout_created/);
 assert.doesNotMatch(server,/allow_promotion_codes:\s*true|trial_period_days/);
});
test('signed webhook must re-fetch paid invoice and matching subscription before immutable receipt',()=>{
 const webhook=read('app/api/stripe/webhook/route.ts');
 const processor=read('lib/enterprise-live-webhook-server.ts');
 assert.match(webhook,/stripe\.webhooks\.constructEvent\(body, signature, webhookSecret\)/);
 assert.match(webhook,/handleEnterpriseLiveStripeEvent\(stripe,admin,event\)/);
 assert.match(processor,/stripe\.invoices\.retrieve\(e\.id\)/);
 assert.match(processor,/stripe\.subscriptions\.retrieve\(subId\)/);
 assert.match(processor,/invoice\.status!=='paid'/);
 assert.match(processor,/invoice\.amount_paid!==total/);
 assert.match(processor,/item\.quantity!==validated\.quantity/);
 assert.match(processor,/enterprise_live_record_paid_invoice/);
 assert.doesNotMatch(processor,/commercial_recompute_entitlements|\.from\('organization_module_entitlements'\)|has_module_access/);
});
test('SQL ledger has tenant RLS, service-only atomic receipts and immutable evidence',()=>{
 const sql=read('supabase/migrations/20261106221000_enterprise_live_payment_ledger.sql');
 assert.match(sql,/enterprise_live_one_open_contract_per_org/);
 assert.match(sql,/unique \(organization_id,request_key\)/);
 assert.match(sql,/enable row level security/g);
 assert.match(sql,/to authenticated\s+using \(codezero_private\.commercial_admin/);
 assert.match(sql,/enterprise_live_receipt_append_only/);
 assert.ok(sql.includes('drop policy if exists enterprise_live_orders_owner_read'));
 assert.ok(sql.includes('drop policy if exists enterprise_live_receipts_owner_read'));
 assert.ok(sql.includes('drop trigger if exists enterprise_live_receipt_no_mutation'));
 assert.match(sql,/revoke all on function public\.enterprise_live_record_paid_invoice/);
 assert.match(sql,/to service_role/);
 assert.match(sql,/ENTREPRISE_LIVE_RECEIPT_IMMUTABLE|ENTERPRISE_LIVE_RECEIPT_IMMUTABLE/);
 assert.match(sql,/entitlements_granted boolean not null default false check \(entitlements_granted=false\)/);
 assert.doesNotMatch(sql,/insert into public\.organization_module_entitlements|update public\.organization_module_entitlements/);
});
