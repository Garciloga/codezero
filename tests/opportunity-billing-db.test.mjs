import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
test('checkout reservations are private, stable across retries, and expire before replacement',async()=>{
 const db=new PGlite();try{
  await db.exec("create role anon;create role authenticated;create role service_role;create table profiles(id uuid primary key);create table account_addons(user_id uuid,addon_key text);create table addons(key text primary key,status text);insert into addons values('opportunities','coming_soon');insert into profiles values('00000000-0000-4000-8000-000000000001');");
  await db.exec(fs.readFileSync('supabase/manual/opportunity-billing.sql','utf8'));
  const reserve=async amount=>(await db.query("select reserve_opportunity_checkout('00000000-0000-4000-8000-000000000001',$1) as r",[amount])).rows[0].r;
  const first=await reserve(4800),retry=await reserve(6000);assert.equal(retry.operation_id,first.operation_id);assert.equal(retry.amount_cents,4800);
  await assert.rejects(reserve(1));
  await db.exec("update opportunity_checkout_reservations set expires_at=now()-interval '1 second'");const next=await reserve(6000);assert.notEqual(next.operation_id,first.operation_id);assert.equal(next.amount_cents,6000);
  const rights=(await db.query("select has_function_privilege('anon','reserve_opportunity_checkout(uuid,integer)','execute') as anon,has_function_privilege('authenticated','reserve_opportunity_checkout(uuid,integer)','execute') as authenticated,has_function_privilege('service_role','reserve_opportunity_checkout(uuid,integer)','execute') as service,relrowsecurity as rls from pg_class where relname='opportunity_checkout_reservations'")).rows[0];
  assert.deepEqual(rights,{anon:false,authenticated:false,service:true,rls:true});
 }finally{await db.close();}
});
