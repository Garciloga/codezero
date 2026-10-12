import test from "node:test";
import assert from "node:assert/strict";
import {PGlite} from "@electric-sql/pglite";
import {readFileSync} from "node:fs";

// No remote connections, Supabase keys, Stripe keys or real users in this test.
const sql=readFileSync(new URL("../docs/drafts/2026-10/garciloga4-cycle-quota-isolated.DRAFT.sql",import.meta.url),"utf8");
const user="00000000-0000-4000-8000-000000000011";
const other="00000000-0000-4000-8000-000000000022";
const invoke="select public.consume_paid_cycle_quota($1::uuid,$2::text,$3::timestamptz,$4::text,$5::text,$6::text,$7::int) as outcome";
test("T02 isolated PostgreSQL: atomic monthly-cycle quota, receipts, upgrades, RLS, no direct client access",async()=>{
 const db=new PGlite();
 try{
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls;");
  await db.exec(sql);
  const insert=await db.query(`
    insert into codezero_private.billing_quota_cycles
    (user_id,subscription_id,period_start,period_end,metric,plan_limit,verified_invoice_id)
    values ($1,'sub_TestFoo',now()-interval '10 days',now()+interval '20 days',
      'exams',3,'in_TestFoo')
    returning period_start`,[user]);
  const since=insert.rows[0].period_start;
  const args=(who,key,amount,hash="fingerprint")=>[who,"sub_TestFoo",since,"exams",key,hash,amount];
  const call=async(values)=>(await db.query(invoke,values)).rows[0].outcome;
  let a=await call(args(user,"attempt0001",2));
  assert.deepEqual({...a},{allowed:true,reason:"granted",used:2,limit:3,remaining:1});
  a=await call(args(user,"attempt0001",2));
  assert.equal(a.reason,"duplicate");
  assert.equal(a.used,2);
  await assert.rejects(()=>call(args(user,"attempt0001",1)),/QUOTA_IDEMPOTENCY_CONFLICT/);
  a=await call(args(user,"attempt0002",2));
  assert.deepEqual({allowed:a.allowed,reason:a.reason,remaining:a.remaining},{allowed:false,reason:"limit_reached",remaining:1});
  const spent=(await db.query("select used from codezero_private.billing_quota_cycles where user_id=$1",[user])).rows[0].used;
  assert.equal(spent,2);

  // Trusted confirmation of paid plan change is outside this schema;
  // this direct update is a fixture that asserts spent credits survive.
  await db.query("update codezero_private.billing_quota_cycles set plan_limit=5 where user_id=$1",[user]);
  a=await call(args(user,"attempt0003",3));
  assert.equal(a.allowed,true);assert.equal(a.used,5);
  a=await call(args(user,"attempt0004",1));
  assert.equal(a.allowed,false);

  const foreign=await call(args(other,"attempt0001",1));
  assert.equal(foreign.allowed,false);
  assert.equal(foreign.reason,"NO_VERIFIED_CYCLE");

  // The customer role has no ability to read the table or call the RPC.
  await db.exec("BEGIN; SET LOCAL ROLE authenticated;");
  await assert.rejects(()=>db.query(invoke,args(user,"attemptHACK",1)),/permission denied/i);
  await db.exec("ROLLBACK;");
  await db.exec("BEGIN; SET LOCAL ROLE authenticated;");
  await assert.rejects(()=>db.query("select * from codezero_private.billing_quota_cycles"),/permission denied/i);
  await db.exec("ROLLBACK;");

  const events=(await db.query("select count(*)::integer as n from codezero_private.billing_quota_attempts where user_id=$1",[user])).rows[0].n;
  assert.equal(events,2);
 }finally{await db.close();}
});
test("T02/F07: expired and absent invoice cycles cannot consume quotas in disposable Postgres",async()=>{
 const db=new PGlite();
 try{
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls;");
  await db.exec(sql);
  const row=await db.query(`
    insert into codezero_private.billing_quota_cycles
    (user_id,subscription_id,period_start,period_end,metric,plan_limit,verified_invoice_id)
    values ($1,'sub_Expired001',now()-interval '90 days',now()-interval '50 days',
       'exams',20,'in_Expired')
    returning period_start`,[user]);
  const t=row.rows[0].period_start;
  const resp=(await db.query(invoke,[user,"sub_Expired001",t,"exams","attempt0001","f",1])).rows[0].outcome;
  assert.equal(resp.allowed,false);
  assert.equal(resp.reason,"CYCLE_INACTIVE");
  const unprovisioned=(await db.query(invoke,[other,"sub_Expired001",t,"exams","attempt0001","f",1])).rows[0].outcome;
  assert.equal(unprovisioned.reason,"NO_VERIFIED_CYCLE");
 }finally{await db.close();}
});
