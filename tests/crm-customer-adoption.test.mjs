import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const source=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('Harkat Customer 360 usage is scoped, service-only, and does not invent metrics',()=>{
 const sql=source('supabase/migrations/20261110171000_harkat_customer_usage_observations.sql');
 const page=source('app/admin/direccion/clientes/[accountId]/page.tsx');
 const job=source('lib/operations-server.ts');
 for(const part of ["join members m on m.user_id","a.stage='won'","security invoker","revoke all on function public.crm_customer_usage_snapshot","to service_role","clock_in_utc","suite_academy_read_progress"]){
  assert.ok(sql.includes(part),part);
 }
 assert.match(page,/crm_customer_usage_snapshot/);
 assert.match(page,/Indicador parcial y descriptivo/);
 assert.match(job,/crm_customer_usage_batch/);
 assert.match(job,/CUSTOMER_ACTIVITY_UNAVAILABLE/);
 for(const token of ['Math.random(','mockUsage','seedFakeActivity'])assert.ok(!page.includes(token));
});
test('Customer 360 adoption policy passes runtime cases',()=>{
 const result=spawnSync(process.execPath,['--experimental-strip-types','--test','tests/crm-customer-adoption.runtime.mjs'],{
  cwd:new URL('..',import.meta.url),encoding:'utf8',timeout:30000
 });
 assert.equal(result.status,0,result.stdout+'\n'+result.stderr);
});
