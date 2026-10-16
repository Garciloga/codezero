import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { requireSqlState } from "../scripts/crm-sqlstate.mjs";

test("expected PostgreSQL SQLSTATE passes and is returned",async()=>{
  const sqlError=Object.assign(new Error("access denied"),{code:"42501"});
  assert.equal(await requireSqlState("RLS denial",async()=>{throw sqlError;},"42501"),"42501");
});

test("wrong SQLSTATE never masquerades as a valid denial",async()=>{
  await assert.rejects(
    requireSqlState("FK violation",async()=>{throw Object.assign(new Error("permission denied"),{code:"42501"});},"23503"),
    {code:"ERR_ASSERTION"}
  );
});

test("missing table, fixture errors and exceptions without SQLSTATE are not expected denials",async()=>{
  for (const error of [
    Object.assign(new Error("missing relation"),{code:"42P01"}),
    new Error("invalid JS fixture"),
    Object.assign(new Error("syntax error"),{code:"42601"})
  ]) {
    await assert.rejects(
      requireSqlState("RLS expected",async()=>{throw error;},"42501"),
      {code:"ERR_ASSERTION"}
    );
  }
});

test("unexpected successful queries fail closed",async()=>{
  await assert.rejects(requireSqlState("should reject",async()=>42,"42501"),{code:"ERR_ASSERTION"});
});

test("malformed SQLSTATE expectations are rejected before the query executes",async()=>{
  let called=false;
  await assert.rejects(requireSqlState("invalid",async()=>{called=true;},"foo"),/CRM_SQLSTATE_EXPECTATION_INVALID/);
  assert.equal(called,false);
});

test("all CRM integration denial cases declare an expected SQLSTATE",()=>{
  const source=readFileSync("scripts/crm-db-check.mjs","utf8");
  const matches=[...source.matchAll(/await deniedWithSqlState\("([^"]+)",[\s\S]*?,"([A-Z0-9]{5})"\);/g)];
  assert.ok(matches.length>=19,"expected the full CRM negative/role-revocation cases");
  const names=matches.map(([,name])=>name);
  assert.ok(names.includes("supervisor cannot update CRM accounts"));
  assert.ok(names.includes("downgraded manager cannot insert CRM accounts"));
  for(const [,name,state] of matches) {
    assert.ok(name.length>8);
    assert.match(state,/^[A-Z0-9]{5}$/);
  }
  assert.doesNotMatch(source,/await denied\(/);
  assert.match(source,/import \{ requireSqlState \} from "\.\/crm-sqlstate\.mjs"/);
});
