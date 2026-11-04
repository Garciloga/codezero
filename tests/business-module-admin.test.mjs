import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const action=read('app/admin/business-modules/actions.ts');
const page=read('app/admin/business-modules/page.tsx');
const sql=read('supabase/migrations/20261104100500_business_module_entitlement_audit.sql');
test('only authenticated active platform owner may authorize modules',()=>{
 assert.match(action,/requireOwner\(user\.id\)/);
 assert.match(action,/session\.auth\.getUser\(\)/);
 assert.match(action,/isUuid\(id\)/);
 assert.match(action,/reason\.trim\(\)\.length<8/);
 assert.match(page,/requireOwner\(user\.id\)/);
});
test('all per-company changes leave permanent DB audit without billing effects',()=>{
 assert.match(sql,/create trigger business_module_entitlement_audit_after/);
 assert.match(sql,/alter table public\.business_module_entitlement_audit enable row level security/);
 assert.match(sql,/revoke all on public\.business_module_entitlement_audit from public,anon,authenticated/);
 assert.match(action,/business_module_entitlements/);
 assert.ok(!action.includes('stripe.checkout') && !action.includes('createPayment(') && !action.includes('stripe.subscriptions'));
});
