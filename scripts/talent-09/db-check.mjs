// Disposable PGlite only. Requires npm ci. Never connects to a remote database.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  BASELINE_STUB,
  seedSql,
  users,
  ids,
  ORG_A,
  ORG_B,
  uuid,
} from "../../tests/fixtures/talent-foundation.mjs";

const db = new PGlite();
async function as(user, fn) {
  await db.exec(
    `reset role; select set_config('request.jwt.claim.sub','${user ?? ""}',false); set role ${user ? "authenticated" : "anon"};`,
  );
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}
const snapshot = (org, client) =>
  JSON.stringify({ organizationId: org, clientId: client });
async function insert(actor, org, client, createdBy = actor) {
  return as(actor, () =>
    db.query(
      `insert into public.talent_intelligence_scenarios(organization_id,client_id,created_by,engine_version,snapshot,scenario) values ($1,$2,$3,'talent.intelligence.v1',$4,'{}') returning id`,
      [org, client, createdBy, snapshot(org, client)],
    ),
  );
}
try {
  await db.exec(BASELINE_STUB);
  await db.exec(
    readFileSync(
      "supabase/migrations/20261105090000_talent_foundation.sql",
      "utf8",
    ),
  );
  await db.exec(seedSql());
  await db.exec(readFileSync("scripts/talent-09/schema.sql", "utf8"));
  const saved = (await insert(users.ownerA, ORG_A, ids.clientA)).rows[0].id;
  await insert(users.ownerB, ORG_B, ids.clientB);
  for (const actor of [users.ownerA, users.ownerB])
    assert.equal(
      (
        await as(actor, () =>
          db.query("select * from public.talent_intelligence_scenarios"),
        )
      ).rows.length,
      1,
    );
  assert.equal(
    (
      await as(users.ownerA, () =>
        db.query(
          "select * from public.talent_intelligence_scenarios where organization_id=$1",
          [ORG_B],
        ),
      )
    ).rows.length,
    0,
  );
  for (const actor of [
    users.recruiterA,
    users.hmA,
    users.candidateA,
    users.outsider,
  ]) {
    assert.equal(
      (
        await as(actor, () =>
          db.query("select * from public.talent_intelligence_scenarios"),
        )
      ).rows.length,
      0,
    );
    await assert.rejects(insert(actor, ORG_A, ids.clientA));
  }
  await assert.rejects(
    as(null, () =>
      db.query("select * from public.talent_intelligence_scenarios"),
    ),
  );
  await assert.rejects(insert(users.ownerA, ORG_B, ids.clientB));
  await assert.rejects(insert(users.ownerA, ORG_A, ids.clientB));
  await assert.rejects(
    insert(users.ownerA, ORG_A, ids.clientA, users.recruiterA),
  );
  await assert.rejects(
    as(users.ownerA, () =>
      db.query("update public.talent_intelligence_scenarios set client_id=$1", [
        ids.clientB,
      ]),
    ),
  );
  await assert.rejects(
    as(users.ownerA, () =>
      db.query("delete from public.talent_intelligence_scenarios"),
    ),
  );
  // Second client in the same tenant: export FK binds the precise client, not only org.
  const second = uuid(909);
  await db.query(
    "insert into public.talent_clients(id,organization_id,name) values ($1,$2,$3)",
    [second, ORG_A, "QA second client"],
  );
  await assert.rejects(
    as(users.ownerA, () =>
      db.query(
        `insert into public.talent_intelligence_exports(organization_id,client_id,scenario_id,created_by) values ($1,$2,$3,$4)`,
        [ORG_A, second, saved, users.ownerA],
      ),
    ),
  );
  await as(users.ownerA, () =>
    db.query(
      `insert into public.talent_intelligence_exports(organization_id,client_id,scenario_id,created_by) values ($1,$2,$3,$4)`,
      [ORG_A, ids.clientA, saved, users.ownerA],
    ),
  );
  assert.equal(
    (
      await as(users.ownerB, () =>
        db.query("select * from public.talent_intelligence_exports"),
      )
    ).rows.length,
    0,
  );
  await assert.rejects(
    as(users.ownerA, () =>
      db.query("delete from public.talent_intelligence_exports"),
    ),
  );
  // Suspension revokes existing access through foundation helper, including history.
  await db.query("update public.profiles set status='suspended' where id=$1", [
    users.ownerA,
  ]);
  assert.equal(
    (
      await as(users.ownerA, () =>
        db.query("select * from public.talent_intelligence_scenarios"),
      )
    ).rows.length,
    0,
  );
  await db.exec(readFileSync("scripts/talent-09/rollback.sql", "utf8"));
  assert.equal(
    (await db.query("select count(*)::int n from public.talent_clients"))
      .rows[0].n,
    3,
  );
  await db.exec(readFileSync("scripts/talent-09/schema.sql", "utf8"));
  console.log(
    "PASS: tenant/client FK, owner RLS, forged actor, anon, immutable history, export audit, suspension, rollback/reapply. Baseline is a fixture.",
  );
} finally {
  await db.close();
}
