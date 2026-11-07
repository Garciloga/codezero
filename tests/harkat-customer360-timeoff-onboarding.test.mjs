import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261110172000_harkat_customer360_timeoff_onboarding.sql');
const page=read('app/admin/direccion/clientes/[accountId]/page.tsx');
const mappingFix=read('supabase/migrations/20261110172100_harkat_customer360_timeoff_upgrade_mapping.sql');
const api=read('app/api/admin/direccion/crm/route.ts');
const policy=read('lib/crm-customer-adoption.ts');

test('Time Off measurement is tenant-scoped and includes free and enterprise user actions',()=>{
 for(const token of [
  'public.leave_requests l','public.free_time_off_requests f',
  'c.organization_id=l.tenant_id',
  'join members m on m.user_id=t.user_id','join members m on m.user_id=f.user_id',
  "l.status<>'DRAFT'::public.leave_request_status",
  'time_off_actions_30d','count(distinct user_id)',
 ])assert.ok(sql.includes(token),token);
 assert.ok(mappingFix.includes('join public.free_organizations fo on fo.id=f.organization_id'));
 assert.ok(mappingFix.includes('c.organization_id=fo.upgraded_organization_id'));
 assert.ok(mappingFix.includes('revoke all on function public.crm_customer_usage_snapshot(uuid)'));
 assert.match(policy,/time_off_actions_30d:number/);
 assert.match(page,/Time Off <b>\{usage.time_off_actions_30d\}/);
});

test('Onboarding 7/30/60/90 is idempotent per account and owner-authorized',()=>{
 for(const token of [
  "('onboarding_7'","('onboarding_30'","('onboarding_60'","('onboarding_90'",
  "on conflict (account_id,milestone_key) where milestone_key is not null do nothing",
  "codezero_private.is_platform_staff(p_actor)",
  "revoke all on function public.crm_create_onboarding_plan(uuid,uuid) from public,anon,authenticated",
  'grant execute on function public.crm_create_onboarding_plan(uuid,uuid) to service_role',
 ])assert.ok(sql.includes(token),token);
 assert.match(api,/action==='customer_onboarding_plan'/);
 assert.match(api,/account.stage!=='won'/);
 assert.match(api,/p_actor:user.id/);
 assert.match(page,/onboardingCompleted/);
 assert.match(page,/action" value="customer_onboarding_plan"/);
 assert.match(page,/crm-form/);
 assert.match(page,/crm-owner-ui/);
});

test('No notifications, billing, or org write side effects in this increment',()=>{
 assert.doesNotMatch(sql,/notify_email|stripe|update public\.organization_memberships|insert into public\.organization_contracts/i);
 assert.doesNotMatch(api,/stripe\.checkout\.sessions\.create|sendEmail\(/);
});
