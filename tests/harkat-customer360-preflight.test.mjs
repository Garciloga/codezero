import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {naraCustomerSuccessShard} from '../lib/nara/customer-success-autopilot-policy.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const logic=read('lib/nara/customer-success-preflight.ts');
const page=read('app/admin/direccion/customer-success-monitor/page.tsx');

test('read-only preview scans a bounded Mexico-day shard and reuses the same verified evidence',()=>{
 for(const marker of [
  'mexicoDayKey(now)',
  'naraCustomerSuccessShard(count,now)',
  "eq('stage','won').not('organization_id','is',null)",
  ".range(shard.offset,shard.offset+shard.maxAccounts-1)",
  'verifiedCustomerSuccessSuggestions(',
  'suggestions.slice(0,shard.maxDraftsPerAccount)',
  'sourceErrors++',
  "status:'source_unavailable'",
  "status:'nothing_to_suggest'",
  'sideEffects:false',
 ])assert.ok(logic.includes(marker),marker);
 assert.equal(naraCustomerSuccessShard(65,new Date('2026-11-07T21:00:00Z')).maxAccounts,6);
 assert.equal(naraCustomerSuccessShard(65,new Date('2026-11-07T21:00:00Z')).maxDraftsPerAccount,2);
});
test('diagnostic never makes an external request or changes customer, draft, lease or audit tables',()=>{
 assert.doesNotMatch(logic,/\bfetch\s*\(|\.insert\s*\(|\.update\s*\(|\.upsert\s*\(|\.delete\s*\(/);
 assert.doesNotMatch(logic,/crm_capture_customer_success|crm_cs_monitor_claim|crm_cs_monitor_finish/);
 assert.doesNotMatch(logic,/createAdminSupabase\(\)/); // injection only, never creates another privileged client
});
test('preview runs only when owner explicitly selects diagnostics and never certifies cron execution',()=>{
 for(const marker of [
  "if(!operationsEnabled())notFound()",
  'await getServerUser()',
  'await supportSession()',
  "role!=='owner'",
  "if(diagnostico==='1')",
  'await previewNaraCustomerSuccess(admin,new Date())',
  'href="/admin/direccion/customer-success-monitor?diagnostico=1"',
  'Sin prioridades verificables',
  'No es posible certificar seguimiento sobre clientes reales',
  'no acreditan ejecución del cron',
 ])assert.ok(page.includes(marker),marker);
 assert.ok(!page.includes('method="post"'));
});
test('missing data is explicitly unknown and eligible count is not conflated with prospect count',()=>{
 assert.ok(logic.includes('noCustomerAccounts:count===0'));
 assert.ok(logic.includes('status:\'source_unavailable\''));
 assert.ok(logic.includes("status:'suggestions'|'nothing_to_suggest'|'source_unavailable'"));
 assert.ok(logic.includes("countError||count===null"));
 assert.ok(!logic.includes("from('crm_contacts')"));
});
