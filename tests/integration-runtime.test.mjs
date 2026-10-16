import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresIntegrationRuntime } from "../lib/integration-engine/runtime.mjs";

const actor = tenantId => ({tenantId, permissions:["integrations:manage","integrations:execute"]});
const noopDb = () => ({
  async query(sql) {
    if (/SELECT body FROM/.test(sql)) return {rows:[]};
    if (/RETURNING r\.\*/.test(sql)) return {rows:[]};
    return {rows:[]};
  },
  async transaction(work) { return work(this); },
});

test("runtime cannot start without DB and external authorization contracts", () => {
  const opts={
    handlers:{"mock.record":async()=>{}},authorize:async()=>true,
    resolveWorkerActor:async tenantId=>actor(tenantId),
    isTenantAllowed:async()=>true,
  };
  assert.throws(()=>createPostgresIntegrationRuntime(opts),{code:"INVALID_CONFIG"});
  assert.throws(()=>createPostgresIntegrationRuntime({...opts,db:noopDb(),pool:{}}),{code:"INVALID_CONFIG"});
  assert.throws(()=>createPostgresIntegrationRuntime({...opts,db:noopDb(),authorize:null}),{code:"INVALID_CONFIG"});
});

test("trusted runtime composes Postgres store, engine and worker without network access", async () => {
  const queries=[];
  const db=noopDb();
  const original=db.query;
  db.query=async function(sql,args) {queries.push({sql,args});return original.call(this,sql,args);};
  const runtime=createPostgresIntegrationRuntime({
    db,handlers:{"mock.record":async()=>{throw Error("should have no queued runs");}},
    authorize:async({actor,tenantId,permission}) =>
      actor.tenantId===tenantId && actor.permissions.includes(permission),
    resolveWorkerActor:async tenantId=>actor(tenantId),
    isTenantAllowed:async tenantId=>tenantId==="tenant-a",
    reportMetric:()=>{},
  });
  await runtime.engine.upsertWorkflow({
    id:"flow1",tenantId:"tenant-a",enabled:true,
    trigger:{eventType:"demo.event"},conditions:[],
    action:{handler:"mock.record",configuration:{}},
  },actor("tenant-a"));
  assert.equal((await runtime.runTick(["tenant-a"]))[0].processed,0);
  await assert.rejects(runtime.runTick(["tenant-b"]),{code:"FORBIDDEN"});
  assert.ok(queries.some(q=>q.sql.includes("garciloga_integrations.workflows")));
  assert.ok(queries.some(q=>q.sql.includes("FOR UPDATE SKIP LOCKED")));
});
