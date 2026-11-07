import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {enterpriseLiveReleaseBlockers,enterpriseModularLivePaymentsEnabled} from '../lib/enterprise-modular-live-stripe-preflight.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('license tables are isolated from legacy subscriptions and enforce RLS',()=>{
 const sql=read('supabase/migrations/20261106235000_enterprise_live_license_delivery.sql');
 for(const t of ['enterprise_live_sku_certifications','enterprise_live_license_grants','enterprise_live_license_seats'])
  assert.ok(sql.includes('alter table public.'+t+' enable row level security'));
 assert.match(sql,/certified boolean not null default false/);
 assert.match(sql,/entitlement_keys text\[\] not null default '\{\}'/);
 assert.match(sql,/cardinality\(sku.entitlement_keys\)=0/);
 assert.doesNotMatch(sql,/insert into public\.organization_module_subscriptions|update public\.organization_contracts/);
});
test('source of enterprise rights is a paid invoice plus platform owner certification',()=>{
 const sql=read('supabase/migrations/20261106235000_enterprise_live_license_delivery.sql');
 assert.match(sql,/public.enterprise_live_apply_paid_license/);
 assert.match(sql,/from public.enterprise_live_payment_receipts r/);
 assert.match(sql,/v.order_status<>'paid'/);
 assert.match(sql,/enterprise_live_sku_certifications/);
 assert.match(sql,/sku.certified_by/);
 assert.match(sql,/i.platform_owner_id=sku.certified_by/);
 assert.match(sql,/not sku.certified/);
 assert.match(sql,/ENTERPRISE_SKU_RIGHTS_UNCERTIFIED/);
 assert.match(sql,/last_event_created<=excluded.last_event_created/);
 assert.match(sql,/to service_role/);
});
test('seat scope is member-assigned, bounded by paid quantity, and expires automatically',()=>{
 const sql=read('supabase/migrations/20261106235000_enterprise_live_license_delivery.sql');
 assert.match(sql,/codezero_private.commercial_admin\(p_org,actor\)/);
 assert.match(sql,/m.organization_id=p_org and m.user_id=p_user and m.active/);
 assert.match(sql,/if used>lic.quantity then raise exception 'ENTERPRISE_SEAT_LIMIT_REACHED'/);
 assert.match(sql,/g.status='active' and g.paid_until>now\(\)/);
 assert.match(sql,/s.user_id=p_user/);
 assert.match(sql,/org_module_access/);
 assert.match(sql,/organization_module_entitlements e/);
});
test('webhook grants only from paid invoice; cancels only the matching subscription',()=>{
 const handler=read('lib/enterprise-live-webhook-server.ts');
 assert.match(handler,/enterprise_live_record_paid_invoice/);
 assert.match(handler,/enterprise_live_apply_paid_license/);
 assert.match(handler,/enterprise_live_revoke_license/);
 assert.match(handler,/p_subscription_id:sub.id/);
 assert.match(handler,/p_event_created:event.created/);
 assert.doesNotMatch(handler,/commercial_recompute_entitlements/);
});
test('seat API enforces manager, origin, per-user rate limit and service-side SQL checks',()=>{
 const route=read('app/api/enterprise-modular/live-license-seats/route.ts');
 const page=read('app/teams/[organizationId]/enterprise-licenses/page.tsx');
 const component=read('app/teams/[organizationId]/enterprise-licenses/license-seats.tsx');
 assert.match(route,/trustedWorkspaceMutation/);
 assert.match(route,/companyContext/);
 assert.match(route,/!ctx\|\|!ctx.manager/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/ctx.supabase.rpc\('enterprise_live_assign_seat'/);
 assert.match(page,/!ctx\|\|!ctx.manager/);
 assert.match(component,/used.length>=\(selected\?\.quantity\?\?0\)/);
});
test('ordinary members can inspect only paid rights they have been assigned',()=>{
 const policy=read('supabase/migrations/20261106235100_enterprise_live_grant_member_visibility.sql');
 const api=read('app/api/commercial/entitlements/route.ts');
 assert.match(policy,/commercial_member\(organization_id/);
 assert.match(policy,/s.user_id=\(select auth.uid\(\)\)/);
 assert.match(api,/enterprise_live_license_grants/);
 assert.match(api,/enterprise_live_license_seats/);
 assert.match(api,/paid_until/);
 assert.match(api,/usable:canUse/);
});
test('marketing release remains disabled by independent SKU readiness blockers',()=>{
 const blockers=enterpriseLiveReleaseBlockers();
 assert.ok(blockers.unverifiedModules.length>0);
 assert.equal(blockers.missingEntitlementReconciliation,false);
 assert.equal(enterpriseModularLivePaymentsEnabled({
  CODEZERO_WORKSPACE_PRODUCTION:'1',CODEZERO_ENVIRONMENT:'production',
  VERCEL_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co',
  GARCILOGA_ENTERPRISE_MODULAR_LIVE_CHECKOUT:'1',
  GARCILOGA_ENTERPRISE_MODULAR_LIVE_WEBHOOK_VERIFIED:'1',
  GARCILOGA_ENTERPRISE_MODULAR_LIVE_SCHEMA_VERIFIED:'1',
  GARCILOGA_ENTERPRISE_MODULAR_LIVE_ENTITLEMENTS_VERIFIED:'1',
  STRIPE_SECRET_KEY:'sk_live_dummy'
 }),false);
});
