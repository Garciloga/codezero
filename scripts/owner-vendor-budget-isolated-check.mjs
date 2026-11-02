// Self-contained CRM/Finance budget database certification. No network, QA secrets or production writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const uuid=(n)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=uuid(1),outsider=uuid(2),provider=uuid(3);
const request=(n)=>uuid(n+100);
const rpc='select public.owner_set_vendor_budget_v1($1,$2,$3,$4,$5,$6) as result';
const run=(actor,id,period,contract,cents,version)=>db.query(rpc,[actor,id,period,contract,cents,version]);
const rejectWith=async(promise,reason)=>assert.rejects(promise,e=>String(e?.message??e).includes(reason),'expected '+reason);
try{
 await db.exec(`
 create role anon;
 create role authenticated;
 create role service_role bypassrls;
 grant usage on schema public to anon,authenticated,service_role;
 create table public.profiles(id uuid primary key,role text not null,status text not null,deleted_at timestamptz);
 create table public.finops_contracts(id uuid primary key);
 create table public.admin_audit_log(actor_user_id uuid,action text,target_type text,target_id text,metadata jsonb);
 insert into public.profiles(id,role,status) values
 ('${owner}','owner','active'),('${outsider}','admin','active');
 insert into public.finops_contracts(id) values('${provider}');
 grant select on public.profiles,public.finops_contracts to service_role;
 grant insert,select on public.admin_audit_log to service_role;
 `);
 await db.exec(readFileSync('supabase/migrations/20261104120000_owner_vendor_budgets.sql','utf8'));
 const permissions=(await db.query(`select
 has_table_privilege('anon','public.owner_vendor_budgets','SELECT') as anon_read,
 has_table_privilege('authenticated','public.owner_vendor_budgets','SELECT') as member_read,
 has_function_privilege('anon','public.owner_set_vendor_budget_v1(uuid,uuid,text,uuid,bigint,integer)','EXECUTE') as anon_rpc,
 has_function_privilege('authenticated','public.owner_set_vendor_budget_v1(uuid,uuid,text,uuid,bigint,integer)','EXECUTE') as member_rpc,
 has_function_privilege('service_role','public.owner_set_vendor_budget_v1(uuid,uuid,text,uuid,bigint,integer)','EXECUTE') as server_rpc,
 (select relrowsecurity from pg_class where oid='public.owner_vendor_budgets'::regclass) as rls`)).rows[0];
 assert.deepEqual(permissions,{anon_read:false,member_read:false,anon_rpc:false,member_rpc:false,server_rpc:true,rls:true});
 console.log('PASS RLS and direct role grants');

 await db.exec('set role service_role');
 let result=(await run(owner,request(1),'2026-11',provider,25000,0)).rows[0].result;
 assert.equal(result.version,1);assert.equal(result.replay,false);
 result=(await run(owner,request(1),'2026-11',provider,25000,0)).rows[0].result;
 assert.equal(result.version,1);assert.equal(result.replay,true);
 await rejectWith(run(owner,request(1),'2026-11',provider,25001,1),'IDEMPOTENCY_CONFLICT');
 await rejectWith(run(owner,request(2),'2026-11',provider,30000,0),'BUDGET_VERSION_CONFLICT');
 result=(await run(owner,request(3),'2026-11',provider,30000,1)).rows[0].result;
 assert.equal(result.version,2);
 await rejectWith(run(owner,request(4),'2026-11',provider,32000,1),'BUDGET_VERSION_CONFLICT');
 await rejectWith(run(outsider,request(5),'2026-11',provider,25000,2),'FORBIDDEN');
 await rejectWith(run(owner,request(6),'2026-15',provider,25000,2),'INVALID_BUDGET');
 await rejectWith(run(owner,request(7),'2026-11',uuid(999),25000,0),'UNKNOWN_CONTRACT');
 console.log('PASS create/update/replay/conflict/actor/period/contract');
 const rows=(await db.query('select period,budget_cents,version from public.owner_vendor_budgets')).rows;
 assert.equal(rows.length,1);assert.equal(Number(rows[0].budget_cents),30000);assert.equal(rows[0].version,2);
 const audits=(await db.query("select metadata->>'version' as version from public.admin_audit_log where action='owner_vendor_budget_saved' order by (metadata->>'version')::integer")).rows;
 assert.deepEqual(audits.map(x=>x.version),['1','2']);
 console.log('PASS persistence and exactly-once audit');
 await db.exec('reset role');
}finally{await db.close();}
