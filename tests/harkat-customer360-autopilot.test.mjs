import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mexicoDayKey,naraCustomerSuccessShard,NARA_CS_DAILY_ACCOUNTS,NARA_CS_DRAFTS_PER_ACCOUNT}
 from '../lib/nara/customer-success-autopilot-policy.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Nara monitors at most six customers and two drafts per account each day',()=>{
 assert.equal(NARA_CS_DAILY_ACCOUNTS,6);
 assert.equal(NARA_CS_DRAFTS_PER_ACCOUNT,2);
 for(const total of [0,1,6,7,17,180]){
  const shard=naraCustomerSuccessShard(total,new Date('2026-11-07T14:00:00Z'));
  assert.ok(shard.maxAccounts<=6);
  assert.equal(shard.maxDraftsPerAccount,2);
  assert.ok(shard.offset<=total || total===0);
 }
 assert.throws(()=>naraCustomerSuccessShard(-1,new Date()),/INVALID_ACCOUNT_COUNT/);
 assert.throws(()=>naraCustomerSuccessShard(1.5,new Date()),/INVALID_ACCOUNT_COUNT/);
});
test('successive Mexico days rotate fairly over all account shards',()=>{
 const offsets=new Set();
 for(let i=7;i<11;i++){
  const date=new Date('2026-11-'+String(i).padStart(2,'0')+'T14:00:00Z');
  assert.equal(mexicoDayKey(date),'2026-11-'+String(i).padStart(2,'0'));
  offsets.add(naraCustomerSuccessShard(18,date).offset);
 }
 assert.deepEqual([...offsets].sort((a,b)=>a-b),[0,6,12]);
});
test('the cron fails closed without two feature switches and authorized long secret',()=>{
 const route=read('app/api/cron/nara-customer-success/route.ts');
 for(const token of [
  "process.env.GARCILOGA_NARA_CS_AUTOPILOT_ENABLED!=='1'",
  "process.env.GARCILOGA_NARA_CS_INTERNAL_DRAFTS_ENABLED!=='1'",
  'cronAuthorized(req)',
  "secret.length<32",
  "timingSafeEqual(",
  "process.env.GARCILOGA_NARA_OWNER_ID",
  ".eq('role','owner')",
  "source:'nara_cs_autopilot'",
  "outboundSent:false",
  "spendAllowed:false",
  'naraCustomerSuccessShard(',
  'suggestions.slice(0,shard.maxDraftsPerAccount)',
 ])assert.ok(route.includes(token),token);
 assert.doesNotMatch(route,/\bfetch\(|sendEmail\(|\.checkout\(|publishToProvider\(/);
});
test('the autopilot reuses verified Customer 360 signals rather than trusting external copy',()=>{
 const server=read('lib/crm-customer-success-server.ts');
 const api=read('app/api/admin/direccion/crm/route.ts');
 const cron=read('app/api/cron/nara-customer-success/route.ts');
 for(const part of [
  "admin.rpc('crm_customer_usage_snapshot'",
  "admin.rpc('crm_customer_support_summary'",
  "admin.rpc('crm_customer_pulse_summary'",
  "customerSuccessPriorities({",
  "eq('organization_id',organizationId)",
 ])assert.ok(server.includes(part),part);
 assert.ok(api.includes('verifiedCustomerSuccessSuggestions(admin,id,account.organization_id)'));
 assert.ok(cron.includes('verifiedCustomerSuccessSuggestions(admin,account.id,account.organization_id)'));
 assert.ok(cron.includes('p_title:item.title')&&cron.includes('p_reason:item.reason'));
});
test('the database serializes a monthly signal and differentiates Nara from manual provenance',()=>{
 const sql=read('supabase/migrations/20261110182000_harkat_customer360_nara_autodrafts.sql');
 const prior=read('supabase/migrations/20261110175000_harkat_customer360_nara_cs_drafts.sql');
 const page=read('app/admin/direccion/clientes/[accountId]/page.tsx');
 for(const part of [
  "created_source text not null default 'owner_manual'",
  "created_source in ('owner_manual','nara_autopilot')",
  "public.crm_capture_customer_success_draft(",
  "set created_source='nara_autopilot'",
  "revoke all on function public.crm_capture_customer_success_autodraft(",
  "to service_role",
 ])assert.ok(sql.includes(part),part);
 assert.ok(prior.includes('unique(account_id,signal_key,month_bucket)'));
 assert.ok(page.includes('d.created_source'));
 assert.ok(page.includes('GARCILOGA_NARA_CS_AUTOPILOT_ENABLED'));
});
test('Vercel runs only an internal scheduled route, without activating production flags',()=>{
 const vercel=JSON.parse(read('vercel.json'));
 const route=vercel.crons.filter(x=>x.path==='/api/cron/nara-customer-success');
 assert.deepEqual(route,[{path:'/api/cron/nara-customer-success',schedule:'45 13 * * *'}]);
 assert.ok(!read('vercel.json').includes('GARCILOGA_NARA_CS_AUTOPILOT_ENABLED'));
});
