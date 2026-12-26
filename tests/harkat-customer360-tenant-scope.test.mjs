import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertCustomerSuccessAccountScope} from '../lib/crm-customer-success-scope.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const id='11111111-1111-4111-8111-111111111111';
const org='22222222-2222-4222-8222-222222222222';
const otherOrg='33333333-3333-4333-8333-333333333333';
const account={id,stage:'won',organization_id:org};
const organization={id:org,active:true};

test('only a won account bound to the exact active organization passes',()=>{
 assert.doesNotThrow(()=>assertCustomerSuccessAccountScope(account,organization,id,org));
});
test('account in another organization is denied even if both organizations are active',()=>{
 assert.throws(()=>assertCustomerSuccessAccountScope(account,{id:otherOrg,active:true},id,otherOrg),
  /CUSTOMER_SUCCESS_ACCOUNT_SCOPE_MISMATCH/);
 assert.throws(()=>assertCustomerSuccessAccountScope(account,organization,id,otherOrg),
  /CUSTOMER_SUCCESS_ACCOUNT_SCOPE_MISMATCH/);
});
test('leads, lost deals, unlinked accounts and inactive organizations fail closed',()=>{
 for(const stage of ['lead','lost','proposal','negotiation']){
  assert.throws(()=>assertCustomerSuccessAccountScope({...account,stage},organization,id,org),
   /CUSTOMER_SUCCESS_ACCOUNT_SCOPE_MISMATCH/);
 }
 assert.throws(()=>assertCustomerSuccessAccountScope({...account,organization_id:null},organization,id,org));
 assert.throws(()=>assertCustomerSuccessAccountScope(account,{id:org,active:false},id,org));
 assert.throws(()=>assertCustomerSuccessAccountScope(null,organization,id,org));
 assert.throws(()=>assertCustomerSuccessAccountScope(account,null,id,org));
 assert.throws(()=>assertCustomerSuccessAccountScope(account,organization,'not-a-uuid',org));
});
test('shared verifier checks account and organization before contract, seats or other signals',()=>{
 const server=read('lib/crm-customer-success-server.ts');
 const verify=server.indexOf('assertCustomerSuccessAccountScope(');
 const sources=server.indexOf("admin.rpc('crm_customer_usage_snapshot'");
 assert.ok(verify>0&&sources>verify,'Tenant binding must precede all private source reads.');
 for(const token of [
  "admin.from('crm_accounts').select('id,stage,organization_id').eq('id',accountId).maybeSingle()",
  "admin.from('organizations').select('id,active').eq('id',organizationId).maybeSingle()",
  "CUSTOMER_SUCCESS_SCOPE_UNAVAILABLE",
  "CUSTOMER_SUCCESS_USAGE_SCOPE_MISMATCH",
 ])assert.ok(server.includes(token),token);
 assert.ok(read('lib/nara/customer-success-preflight.ts').includes('verifiedCustomerSuccessSuggestions('));
 assert.ok(read('app/api/cron/nara-customer-success/route.ts').includes('verifiedCustomerSuccessSuggestions('));
});
test('QA tenant isolation fixture uses automatic rollback and tests no cross-account archived drafts',()=>{
 const fixture=read('tests/sql/harkat-customer360-qa-tenant-isolation.sql');
 for(const token of [
  'QA_CUSTOMER360_SCOPE_ROLLBACK',
  'crm_customer_usage_snapshot(v_acca)',
  'crm_customer_usage_snapshot(v_accb)',
  'crm_customer_support_summary(v_acca)',
  'crm_customer_support_summary(v_accb)',
  'crm_customer_pulse_summary(v_acca)',
  'crm_customer_pulse_summary(v_accb)',
  'crm_customer_payment_reconciliation(v_acca)',
  'crm_customer_payment_reconciliation(v_accb)',
  'crm_customer_usage_snapshot(v_acc_lead) is not null',
  'crm_archive_customer_success_draft(',
  'QA_CROSS_TENANT_DRAFT_ARCHIVE_ALLOWED',
 ])assert.ok(fixture.includes(token),token);
 assert.ok(fixture.includes("sqlerrm<>'QA_CUSTOMER360_SCOPE_ROLLBACK'"));
});

test('owner-only readiness panel never certifies a monitor that scanned no real customers',()=>{
 const ui=read('app/admin/direccion/customer-success-monitor/page.tsx');
 for(const marker of [
  'id="certificacion-nara"',
  "role!=='owner'",
  "eq('stage','won').not('organization_id','is',null)",
  "last?.status==='completed'&&last.scanned>0&&last.errors===0",
  "verifiedCustomerCount===0",
  'no debe considerarse certificada con clientes reales',
  'conciliación financiera Live',
 ])assert.ok(ui.includes(marker),marker);
 assert.ok(!ui.includes('href="/api/cron/nara-customer-success"'));
});
