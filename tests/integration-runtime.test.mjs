import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresIntegrationRuntime } from "../lib/integration-engine/runtime.mjs";
import { createConnectorRegistry } from "../lib/integration-engine/catalog.mjs";

const actor = tenantId => ({tenantId, permissions:["integrations:manage","integrations:execute","integrations:maintenance"]});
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
  // An unauthorized tenant fails closed but no longer starves the entire tick.
  const denied = await runtime.runTick(["tenant-b"]);
  assert.equal(denied[0].outcome,"failed");
  assert.equal(denied[0].code,"FORBIDDEN");
  assert.ok(queries.some(q=>q.sql.includes("garciloga_integrations.workflows")));
  assert.ok(queries.some(q=>q.sql.includes("FOR UPDATE SKIP LOCKED")));
});

test("trusted admin facade uses persistent connector adapter and hides credential references",async()=>{
  const records=new Map();
  const db=noopDb();
  db.query=async(sql,args)=>{
    if(sql.includes("connector_installations") && sql.includes("INSERT INTO")){
      const [tenant_id,connector_id,secret_ref,enabled,status,last_checked_at]=args;
      records.set(tenant_id+":"+connector_id,{tenant_id,connector_id,secret_ref,enabled,status,last_checked_at});
      return {rows:[{connector_id}]};
    }
    if(sql.includes("connector_installations") && sql.includes("SELECT tenant_id")){
      const matching=[...records.values()].filter(r=>r.tenant_id===args[0]);
      return {rows:sql.includes("connector_id=$2")?matching.filter(r=>r.connector_id===args[1]):matching};
    }
    return {rows:[]};
  };
  const runtime=createPostgresIntegrationRuntime({
    db,handlers:{"mock.record":async()=>{}},
    authorize:async({actor,tenantId,permission})=>
      actor.tenantId===tenantId && actor.permissions.includes(permission),
    resolveWorkerActor:async tenantId=>actor(tenantId),
    isTenantAllowed:async()=>false,
    connectorRegistry:createConnectorRegistry([
      {id:"demo",label:"Demonstration",kind:"simulated",auth:"none",triggers:[],actions:[]},
    ]),
    resolveAdminActor:async ctx=>ctx?.actor??null,
  });
  const operator={actor:{tenantId:"org-a",permissions:["integrations:read","integrations:manage"]}};
  assert.equal((await runtime.admin.configureConnector(operator,{connectorId:"demo"})).status,"simulated");
  assert.equal((await runtime.admin.installations(operator))[0].status,"simulated");
  assert.equal((await runtime.admin.overview(operator)).catalog[0].label,"Demonstration");
  await assert.rejects(runtime.admin.overview({}),{code:"UNAUTHORIZED"});
  await assert.rejects(runtime.admin.overview({actor:{tenantId:"org-b",permissions:[]}}),{code:"FORBIDDEN"});
});

test("runtime exposes separately authorized retention, never automatic housekeeping",async()=>{
 const calls=[];
 const db=noopDb();
 const original=db.query;
 db.query=async function(sql,args){calls.push({sql,args});return original.call(this,sql,args);};
 const runtime=createPostgresIntegrationRuntime({
  db,handlers:{"mock.record":async()=>{}},
  authorize:async({actor,tenantId,permission})=>actor.tenantId===tenantId &&
    actor.permissions.includes(permission),
  resolveWorkerActor:async tenantId=>actor(tenantId),
  isTenantAllowed:async()=>true,
  clock:()=>Date.UTC(2026,9,16),
 });
 await runtime.runTick(["tenant-a"]);
 assert.equal(calls.some(x=>x.sql.includes("WITH victims AS")),false,
   "worker tick must not purge history implicitly");
 await assert.rejects(runtime.retention.prune({tenantId:"tenant-a",actor:actor("tenant-b")}),
   {code:"FORBIDDEN"});
 assert.equal((await runtime.retention.prune({
   tenantId:"tenant-a",actor:actor("tenant-a"),
   runRetentionDays:30,eventRetentionDays:60,batchSize:5,
 })).deletedRuns,0);
 assert.ok(calls.some(x=>x.sql.includes("DELETE FROM garciloga_integrations.runs")));
 assert.ok(calls.some(x=>x.sql.includes("DELETE FROM garciloga_integrations.events")));
});
