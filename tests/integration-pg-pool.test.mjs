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
    ["connect","BEGIN","SELECT $1::text AS value","COMMIT","release"]);
  assert.deepEqual(calls[2].args,["tenant-a"]);
  assert.equal(calls[4].broken,false);
  await db.query("SELECT 1");
  assert.equal(calls.at(-1).where,"pool");
});

test("callback errors roll back and never commit", async () => {
  const {pool,calls} = setup();
  const db = createPostgresPoolClient(pool);
  await assert.rejects(db.transaction(async tx => {
    await tx.query("SELECT 1");
    throw Error("fail");
  }), /fail/);
  assert.deepEqual(calls.map(c=>c.sql??c.where),["connect","BEGIN","SELECT 1","ROLLBACK","release"]);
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
