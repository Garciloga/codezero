import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const load=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const schema=[
 '20261015_finance_foundation_qa_only.sql',
 '20261015_finance_explicit_deny_rls_qa_only.sql',
 '20261015_finance_obligation_create_idempotency_qa_only.sql',
 '20261015_finance_consistent_snapshot_qa_only.sql'
].map(name=>load('supabase/qa/migrations/'+name));
const page=load('app/internal/finance/page.tsx');
const plan=load('app/internal/finance/planning/page.tsx');
const entry=load('app/api/internal/finance/entries/route.ts');
const obligations=load('app/api/internal/finance/obligations/route.ts');
test('finance QA migrations are guarded, isolated from production automatic migrations',()=>{
 for(const sql of schema){
  assert.match(sql,/QA.ONLY/i);
  assert.match(sql,/(QA_FINANCE_FOUNDATION_REQUIRED|QA_ONLY_FINANCE_FOUNDATION)/);
 }
 assert.match(schema[0],/ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS deleted_at/);
 assert.match(schema[2],/request_key uuid NOT NULL/);
 assert.match(schema[3],/finance_entries_consistent_snapshot/);
 assert.match(schema[3],/finance_obligations_consistent_snapshot/);
});
test('financial snapshot UI is authorization gated and fails closed',()=>{
 for(const ui of [page,plan]){
  const permission=ui.indexOf("access.permissions.has('finance.view')");
  const rpc=ui.indexOf(".rpc('finance_");
  assert.ok(permission>=0&&rpc>permission,'must gate RPC before reading finance');
  assert.match(ui,/loadFinanceSnapshot/);
  assert.match(ui,/mexicoCityDate\(\)/);
 }
 const helper=load('lib/finance-reporting.ts');
 assert.match(helper,/FINANCE_SNAPSHOT_UNAVAILABLE/);
 assert.match(helper,/FINANCE_REPORT_LIMIT_EXCEEDED/);
});
test('three finance mutating actions preserve key and session security',()=>{
 for(const api of [entry,obligations]){
  assert.match(api,/getServerUser/);
  assert.match(api,/requireInternalPermission\(user.id,'finance.write'\)/);
  assert.match(api,/isTrustedBrowserRequest/);
  assert.match(api,/consumeRateLimit/);
  assert.match(api,/p_request_key:requestKey/);
 }
 assert.match(page,/name="request_key" value=\{randomUUID\(\)\}/);
 assert.ok((plan.match(/name="request_key" value=\{randomUUID\(\)\}/g)||[]).length>=2);
});
test('isolated QA candidate stays draft and build/test gated',()=>{
 const vercel=JSON.parse(load('vercel.json'));
 assert.equal(vercel.git.deploymentEnabled['gpt-work/launch-cycles-1-5-finance-qa-20261015'],false);
 assert.equal(vercel.buildCommand,'npm test && npm run build');
 const validator=load('supabase/qa/validate_finance_foundation.sql');
 assert.match(validator,/FINANCE_SNAPSHOT_GRANT_ERROR/);
 assert.match(validator,/LEGACY_NON_IDEMPOTENT_FINANCE_RPC_EXPOSED/);
 const smoke=load('supabase/qa/smoke_finance_snapshot_1001_rollback.sql');
 assert.match(smoke,/generate_series\(1,1001\)/);
 assert.match(smoke,/ROLLBACK;/);
});
