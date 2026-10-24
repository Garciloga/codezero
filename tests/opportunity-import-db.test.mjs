import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
test('opportunity imports are private, idempotent and transactional',async()=>{
 const db=new PGlite();try{
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create table public.addons(key text primary key,label text,billing_type text,entitlement_key text,monthly_limit integer,status text);");
 await db.exec(readFileSync('supabase/migrations/20261025090000_opportunities.sql','utf8'));
 await db.exec(readFileSync('supabase/manual/opportunity-discovery.sql','utf8'));
 const uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
 await db.query('insert into auth.users values($1),($2)',[uid,other]);
 const item={key:'https://himalayas.app/companies/example/jobs/success',data:{title:'Customer Success',company:'Example',source:'Himalayas',url:'https://himalayas.app/companies/example/jobs/success'}};
 const save=async(user,items)=>(await db.query('select public.import_opportunity_vacancies($1,$2::jsonb) as result',[user,JSON.stringify(items)])).rows[0].result;
 assert.equal((await save(uid,[item])).records.length,1);
 assert.deepEqual(await save(uid,[item,item]),{records:[],skipped:2});
 assert.equal((await save(other,[item])).records.length,1);
 await db.exec('set role authenticated');
 await assert.rejects(save(uid,[item]),/permission denied/);
 await db.exec('reset role');
 await db.query("insert into public.opportunity_records(user_id,kind,data) values($1,'vacancy',$2::jsonb)",[uid,JSON.stringify({...item.data,url:item.key+'-manual/?utm_source=test'})]);
 const manual={key:item.key+'-manual',data:{...item.data,url:item.key+'-manual'}};
 assert.equal((await save(uid,[manual])).skipped,1);
 await assert.rejects(save(uid,[{...item,key:'https://evil.test/'}]),/INVALID_IMPORT/);
 await db.query("insert into public.opportunity_records(user_id,kind,data) select $1,'vacancy','{}'::jsonb from generate_series(1,1497)",[uid]);
 const next=n=>({key:item.key+'-'+n,data:{...item.data,url:item.key+'-'+n}});
 await assert.rejects(save(uid,[next(1),next(2)]),/RECORD_LIMIT/);
 assert.equal((await db.query('select count(*)::int as n from public.opportunity_records where user_id=$1',[uid])).rows[0].n,1499);
 assert.equal((await save(uid,[next(1)])).records.length,1);
 assert.equal((await save(uid,[item])).skipped,1);
 }finally{await db.close();}
});
