import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 ENTERPRISE_BASE_MONTHLY_PRICE_ID,ENTERPRISE_BASE_MONTHLY_CENTS,
 monthlyPriceId,monthlyAmount,monthlyPriceBinding
} from '../lib/billing-currency.ts';
import {validSeatPrice,validSeatQuantity} from '../lib/seat-policy.ts';
const src=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('fixed Enterprise Base price is exactly MXN $40 per employee monthly, five minimum',()=>{
 assert.equal(ENTERPRISE_BASE_MONTHLY_PRICE_ID,'price_1UYzDR2M1CexOW4yUpUhuXGx');
 assert.equal(ENTERPRISE_BASE_MONTHLY_CENTS,4000);
 assert.equal(monthlyPriceId('enterprise','mxn'),ENTERPRISE_BASE_MONTHLY_PRICE_ID);
 assert.equal(monthlyPriceId('enterprise','usd'),null);
 assert.equal(monthlyPriceBinding(ENTERPRISE_BASE_MONTHLY_PRICE_ID)?.plan,'enterprise');
 assert.equal(monthlyPriceBinding(ENTERPRISE_BASE_MONTHLY_PRICE_ID)?.cents,4000);
 assert.equal(monthlyAmount('enterprise','mxn')*5,20000);
 assert.throws(()=>monthlyAmount('enterprise','usd'),/ENTERPRISE_MXN_ONLY/);
 for(const qty of [4,0,1,5.5,100001,'5'])assert.equal(validSeatQuantity(qty),false);
 assert.equal(validSeatQuantity(5),true);
});
test('the known exact active licensed monthly Stripe Price is the only accepted Enterprise reference',()=>{
 assert.equal(validSeatPrice({
  currency:'mxn',unit_amount:4000,billing_scheme:'per_unit',
  recurring:{interval:'month',interval_count:1,usage_type:'licensed'}
 },4000,'mxn'),true);
 assert.equal(validSeatPrice({
  currency:'mxn',unit_amount:4000,billing_scheme:'per_unit',
  recurring:{interval:'year',interval_count:1,usage_type:'licensed'}
 },4000,'mxn'),false);
 assert.equal(validSeatPrice({
  currency:'mxn',unit_amount:129900,billing_scheme:'per_unit',
  recurring:{interval:'month',interval_count:1,usage_type:'licensed'}
 },4000,'mxn'),false);
});
test('Free upgrade requires verified session and explicit terms; Enterprise requires extra live guard',()=>{
 const route=src('app/api/organizations/free/upgrade/route.ts');
 assert.match(route,/!\['starter','pro','enterprise'\]\.includes\(plan\)/);
 assert.match(route,/GARCILOGA_ENTERPRISE_BASE_DIRECT_UPGRADE!=='1'/);
 assert.match(route,/!key\.startsWith\('sk_live_'\)/);
 assert.match(route,/price\.livemode/);
 assert.match(route,/price\.tax_behavior!=='exclusive'/);
 assert.match(route,/product\.metadata\?\.scope!=='enterprise_modular'/);
 assert.match(route,/monthlyPriceId\(plan as 'starter'\|'pro'\|'enterprise',currency\)/);
 assert.match(route,/session\.profile\.role==='owner'/);
 assert.match(route,/payment_authorization/);
 assert.match(route,/permissions_acknowledged/);
 assert.match(route,/free_org_upgrade_reserve/);
 assert.match(route,/automatic_tax:\{enabled:true\}/);
 assert.doesNotMatch(route,/allow_promotion_codes:\s*true|trial_period_days/);
});
test('Free-to-enterprise preserves members and invitations only on a paid provider subscription',()=>{
 const sql=src('supabase/migrations/20261110150000_enterprise_base_free_upgrade_seats.sql');
 const seatOrderSchema=src('supabase/migrations/20261110150100_enterprise_base_seat_order_plan.sql');
 assert.match(seatOrderSchema,/check\(plan_name in \('starter','pro','enterprise'\)\)/);
 assert.match(sql,/p_plan not in \('starter','pro','enterprise'\)/);
 assert.match(sql,/if not p_active or not p_paid or p_until<=now\(\)/);
 assert.match(sql,/org:=free_row\.id/);
 assert.match(sql,/insert into public\.organizations\(id,name\)/);
 assert.match(sql,/insert into public\.organization_contracts/);
 assert.match(sql,/insert into public\.organization_memberships/);
 assert.match(sql,/insert into public\.organization_invitations/);
 assert.match(sql,/update public\.free_organizations set active=false,upgraded_at=now\(\)/);
 assert.match(sql,/p_seats<5/);
 assert.match(sql,/SEATS_BELOW_USAGE/);
 assert.match(sql,/revoke all on function public\.sync_company_seat_subscription/);
 assert.match(sql,/to service_role/);
});
test('Only Free organization owners can select the restricted Enterprise Base offer',()=>{
 const page=src('app/organizations/free/[organizationId]/upgrade/page.tsx');
 const form=src('app/organizations/free/[organizationId]/upgrade/upgrade-form.tsx');
 assert.match(page,/if\(!data\.isOwner\)redirect/);
 assert.match(page,/hasPlatformRole\?/);
 assert.match(page,/GARCILOGA_ENTERPRISE_BASE_DIRECT_UPGRADE==='1'/);
 assert.match(page,/enterpriseAvailable=\{enterpriseAvailable\}/);
 assert.match(form,/\.\.\.\(enterpriseAvailable \? \[\{ id: 'enterprise'/); // Select de app/ui: Enterprise Base solo si enterpriseAvailable
 assert.match(form,/effectiveCurrency=plan==='enterprise'\?'mxn':currency/);
 assert.match(form,/name="payment_authorization"/);
 assert.match(form,/name="permissions_acknowledged"/);
});
