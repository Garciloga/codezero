import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const draft=readFileSync(new URL("../docs/drafts/2026-10/garciloga4-webhook-claim-isolated.DRAFT.sql",import.meta.url),"utf8");
const claim="select public.claim_billing_webhook_event($1::text,$2::text) as result";
test("F10 isolated Postgres claims are atomic, fenced and eventually retryable",async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
  create table public.stripe_webhook_events(
    event_id text primary key,event_type text not null,status text not null default 'processed',
    attempts integer not null default 1,processed_at timestamptz,last_error text,
    updated_at timestamptz not null default now());
  alter table public.stripe_webhook_events enable row level security;
  revoke all on public.stripe_webhook_events from public,anon,authenticated;
  grant select,insert,update on public.stripe_webhook_events to service_role;`);
  await db.exec(draft);
  const call=async(id,type="invoice.paid")=>
    (await db.query(claim,[id,type])).rows[0].result;
  const one=await call("evt_Draft1");
  assert.deepEqual(one,{state:"claimed",attempt:1});
  assert.deepEqual(await call("evt_Draft1"),{state:"busy",attempt:1});
  await db.exec("update public.stripe_webhook_events set updated_at=now()-interval '10 minutes' where event_id='evt_Draft1'");
  assert.deepEqual(await call("evt_Draft1"),{state:"claimed",attempt:2});
  // Fencing prevents an older processor from finalizing a reclaimed event.
  const older=await db.query("update public.stripe_webhook_events set status='processed' where event_id='evt_Draft1' and attempts=1 returning event_id");
  assert.equal(older.rows.length,0);
  await db.exec("update public.stripe_webhook_events set status='processed' where event_id='evt_Draft1' and attempts=2");
  assert.deepEqual(await call("evt_Draft1"),{state:"processed",attempt:2});
  await assert.rejects(()=>call("evt_Draft1","invoice.payment_failed"),/WEBHOOK_TYPE_CONFLICT/);

  await db.exec("begin;set local role authenticated;");
  await assert.rejects(()=>db.query(claim,["evt_Attacker1","invoice.paid"]),/permission denied/i);
  await db.exec("rollback");
  await db.exec("begin;set local role anon;");
  await assert.rejects(()=>db.query(claim,["evt_Attacker2","invoice.paid"]),/permission denied/i);
  await db.exec("rollback");
  await assert.rejects(()=>call("not_an_event"),/INVALID_WEBHOOK_CLAIM/);
 }finally{await db.close();}
});
