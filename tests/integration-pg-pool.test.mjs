import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresPoolClient } from "../lib/integration-engine/pg-pool-client.mjs";

function setup({ failAt = null, rollbackFailure = false } = {}) {
  const calls = [];
  const client = {
    async query(sql, args) {
      calls.push({ where: "client", sql, args });
      if (sql === failAt || (sql === "ROLLBACK" && rollbackFailure)) throw Error("simulated SQL error");
      return { rows: [{ value: "ok" }] };
    },
    release(broken) { calls.push({ where: "release", broken }); },
  };
  const pool = {
    async connect() { calls.push({ where: "connect" }); return client; },
    async query(sql, args) { calls.push({ where: "pool", sql, args }); return { rows: [] }; },
  };
  return { pool, calls };
}

test("transactions use one checked-out client and commit before release", async () => {
  const {pool,calls} = setup();
  const db = createPostgresPoolClient(pool);
  assert.equal((await db.transaction(tx => tx.query("SELECT $1::text AS value",["tenant-a"]))).rows[0].value,"ok");
  assert.deepEqual(calls.map(c=>c.sql ?? c.where),
    ["connect","BEGIN","SELECT set_config('statement_timeout', $1::text, true), set_config('lock_timeout', $2::text, true)","SELECT $1::text AS value","COMMIT","release"]);
  assert.deepEqual(calls[2].args,["15000ms","3000ms"]);
  assert.deepEqual(calls[3].args,["tenant-a"]);
  assert.equal(calls[5].broken,false);
  await db.query("SELECT 1");
  assert.deepEqual(calls.slice(-6).map(c=>c.sql ?? c.where),[
    "connect","BEGIN",
    "SELECT set_config('statement_timeout', $1::text, true), set_config('lock_timeout', $2::text, true)",
    "SELECT 1","COMMIT","release",
  ]);
  assert.equal(calls.at(-1).where,"release");
  assert.equal(calls.filter(c=>c.where==="pool").length,0);
});

test("callback errors roll back and never commit", async () => {
  const {pool,calls} = setup();
  const db = createPostgresPoolClient(pool);
  await assert.rejects(db.transaction(async tx => {
    await tx.query("SELECT 1");
    throw Error("fail");
  }), /fail/);
  assert.deepEqual(calls.map(c=>c.sql??c.where),["connect","BEGIN","SELECT set_config('statement_timeout', $1::text, true), set_config('lock_timeout', $2::text, true)","SELECT 1","ROLLBACK","release"]);
  assert.equal(calls.at(-1).broken,false);
});

test("failed COMMIT or ROLLBACK invalidates connection", async () => {
  const commit=setup({failAt:"COMMIT"});
  await assert.rejects(createPostgresPoolClient(commit.pool).transaction(async()=>42), /SQL error/);
  assert.equal(commit.calls.at(-1).broken,true);

  const rollback=setup({rollbackFailure:true});
  await assert.rejects(createPostgresPoolClient(rollback.pool).transaction(async()=>{throw Error("original");}),/original/);
  assert.equal(rollback.calls.at(-1).broken,true);
});

test("invalid pool and transaction invocation fail closed", async () => {
  assert.throws(()=>createPostgresPoolClient({query:async()=>{}}),{code:"INVALID_DB"});
  const {pool} = setup();
  await assert.rejects(createPostgresPoolClient(pool).transaction(null),{code:"INVALID_INPUT"});
});

test("bounded, parameterized transaction-local timeouts cannot leak to other tenants",async()=>{
  const {pool,calls}=setup();
  const adapter=createPostgresPoolClient(pool,{statementTimeoutMs:6000,lockTimeoutMs:500});
  await adapter.transaction(tx=>tx.query("SELECT 1"));
  const local=calls.find(c=>c.sql?.startsWith("SELECT set_config("));
  assert.ok(local);
  assert.deepEqual(local.args,["6000ms","500ms"]);
  assert.ok(local.sql.includes("$1::text"));
  assert.ok(local.sql.includes("$2::text"));
  assert.equal(calls.at(-1).broken,false);
  await adapter.transaction(tx=>tx.query("SELECT 2"));
  assert.equal(calls.filter(c=>c.sql?.startsWith("SELECT set_config(")).length,2);
});

test("invalid timeout policy fails closed before checking out connection",async()=>{
 const {pool,calls}=setup();
 for(const config of [
  {statementTimeoutMs:0,lockTimeoutMs:1},
  {statementTimeoutMs:3000,lockTimeoutMs:3000},
  {statementTimeoutMs:3000,lockTimeoutMs:5000},
  {statementTimeoutMs:1000000,lockTimeoutMs:1},
  {statementTimeoutMs:3000,lockTimeoutMs:1.1},
  {statementTimeoutMs:3000,lockTimeoutMs:30,acquireTimeoutMs:0},
  {statementTimeoutMs:3000,lockTimeoutMs:30,acquireTimeoutMs:30001},
 ]) {
  assert.throws(()=>createPostgresPoolClient(pool,config),{code:"INVALID_CONFIG"});
 }
 assert.equal(calls.length,0);
});

test("configuration query failure rolls back before releasing connection",async()=>{
 const sql="SELECT set_config('statement_timeout', $1::text, true), set_config('lock_timeout', $2::text, true)";
 const {pool,calls}=setup({failAt:sql});
 await assert.rejects(createPostgresPoolClient(pool).transaction(async()=>{}),/simulated SQL error/);
 assert.deepEqual(calls.map(c=>c.sql??c.where),["connect","BEGIN",sql,"ROLLBACK","release"]);
 assert.equal(calls.at(-1).broken,false);
});

test("standalone SQL failures also receive timeout policy, rollback and release",async()=>{
  const {pool,calls}=setup({failAt:"SELECT broken"});
  const db=createPostgresPoolClient(pool,{statementTimeoutMs:1500,lockTimeoutMs:300});
  await assert.rejects(db.query("SELECT broken"),/simulated SQL error/);
  assert.equal(calls.some(c=>c.sql==="ROLLBACK"),true);
  assert.equal(calls.at(-1).where,"release");
  assert.equal(calls.at(-1).broken,false);
  const policy=calls.find(c=>c.sql?.startsWith("SELECT set_config("));
  assert.deepEqual(policy.args,["1500ms","300ms"]);
  assert.equal(calls.filter(c=>c.where==="pool").length,0);
});

test("pool checkout times out and releases a late-arriving client as broken",async()=>{
 let complete;
 const released=[];
 const pool={
  async query(){throw Error("pool.query must not be used")},
  connect(){return new Promise(resolve=>{complete=resolve})},
 };
 const adapter=createPostgresPoolClient(pool,{acquireTimeoutMs:50});
 await assert.rejects(adapter.query("SELECT 1"),{code:"DB_ACQUIRE_TIMEOUT"});
 const client={
  query:async()=>{throw Error("late connection must not execute SQL")},
  release(broken){released.push(broken)},
 };
 complete(client);
 // Flush the late checkout continuation without sleeping.
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 assert.deepEqual(released,[true]);
});

test("pool checkout rejects invalid client without leaking a checked-out connection",async()=>{
 const released=[];
 const pool={query:async()=>({rows:[]}),
  connect:async()=>({release(broken){released.push(broken)}})};
 await assert.rejects(createPostgresPoolClient(pool).query("SELECT 1"),{code:"INVALID_DB"});
 assert.deepEqual(released,[true]);
});
