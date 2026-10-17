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
  assert.ok(matches.length>=31,"expected all 31 CRM permission, tenant isolation, integrity and atomic-rollback denials");
  assert.ok(matches.map(([,name])=>name).includes("workspace fixture rejects undeclared roles"));
  assert.ok(matches.map(([,name])=>name).includes("workspace fixture requires membership display_name"));
  const names=matches.map(([,name])=>name);
  assert.ok(names.includes("CRM writers cannot update protected organization_id column"));
  assert.ok(names.includes("immutable tenant trigger blocks privileged organization_id change"));
  assert.ok(names.includes("tenant B cannot create CRM accounts in tenant A"));
  assert.ok(names.includes("downgraded manager cannot insert CRM accounts"));
  assert.ok(names.includes("failed contact creation cancels the lead conversion"));
  assert.ok(names.includes("deactivated member cannot invoke privileged CRM conversion"));
  assert.ok(names.includes("unconfirmed member cannot invoke privileged CRM conversion"));
  assert.ok(names.includes("foreign tenant cannot pass owner organization to lead conversion"));
  assert.ok(names.includes("second playbook task failure rolls back first generated task"));
  for(const [,name,state] of matches) {
    assert.ok(name.length>8);
    assert.match(state,/^[A-Z0-9]{5}$/);
  }
  assert.doesNotMatch(source,/await denied\(/);
  assert.match(source,/import \{ requireSqlState \} from "\.\/crm-sqlstate\.mjs"/);
});

test("RLS UPDATE USING(false) asserts zero affected rows rather than an exception",()=>{
  const source=readFileSync("scripts/crm-db-check.mjs","utf8");
  assert.match(source,/const supervisorUpdate=await actingAs\(uid\(2\)/);
  assert.match(source,/supervisorUpdate\.rows\.length,0/);
  assert.match(source,/stillActive\.lifecycle,"customer"/);
  assert.doesNotMatch(source,/deniedWithSqlState\("supervisor cannot update CRM accounts"/);
});

test("protected organization column and privileged tenant-identity trigger are independently tested",()=>{
  const source=readFileSync("scripts/crm-db-check.mjs","utf8");
  assert.match(source,/deniedWithSqlState\("CRM writers cannot update protected organization_id column"/);
  assert.match(source,/deniedWithSqlState\("immutable tenant trigger blocks privileged organization_id change"/);
  assert.match(source,/"42501"\);[\s\S]*?"P0001"\);/);
});

test("anonymous SQL gate rejects reads, writes, audit and conversion RPC",()=>{
  const source=readFileSync("scripts/crm-db-check.mjs","utf8");
  assert.match(source,/async function actingAsAnonymous\(fn\)/);
  assert.match(source,/begin; set local role anon;/);
  for(const label of [
    "anonymous cannot read CRM leads",
    "anonymous cannot create CRM accounts",
    "anonymous cannot read CRM audit",
    "anonymous cannot call lead conversion RPC",
  ]) {
    assert.ok(source.includes('await deniedWithSqlState("'+label+'"'),label);
  }
  const calls=[...source.matchAll(/await deniedWithSqlState\("anonymous [^"]+",[\s\S]*?,"([A-Z0-9]{5})"\);/g)];
  assert.equal(calls.length,4);
  assert.ok(calls.every(([,sqlState])=>sqlState==="42501"));
});
