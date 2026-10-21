import test from "node:test";
import assert from "node:assert/strict";
import { createIntegrationAdmin } from "../lib/integration-engine/admin.mjs";
import { createIntegrationEngine,createMemoryIntegrationStore } from "../lib/integration-engine/core.mjs";
import { createConnectorRegistry,createMemoryTenantConnectorStore,createConnectorManager,
  DEVELOPMENT_CONNECTORS } from "../lib/integration-engine/catalog.mjs";

const perms=["integrations:read","integrations:manage","integrations:retry","integrations:publish"];
const build=async()=>{
 const store=createMemoryIntegrationStore();
 const auth=({actor,tenantId,permission})=>actor.tenantId===tenantId&&actor.permissions.includes(permission);
 const engine=createIntegrationEngine({store,authorize:auth,handlers:{"mock.record":async()=>{}}});
 const connectors=createConnectorManager({
   registry:createConnectorRegistry(DEVELOPMENT_CONNECTORS),
   store:createMemoryTenantConnectorStore(),authorize:auth,
 });
 const admin=createIntegrationAdmin({engine,connectors,resolveActor:async ctx=>
   ctx?.identity?.trusted===true?ctx.identity.actor:null});
 const ctx=tenantId=>({identity:{trusted:true,actor:{tenantId,permissions:perms}}});
 return {engine,admin,ctx,store};
};
test("admin overview hides payload and secrets, but reports tenant statistics",async()=>{
 const {engine,admin,ctx}=await build();
 await admin.upsertWorkflow(ctx("org-a"),{
   id:"wf1",tenantId:"org-a",enabled:true,trigger:{eventType:"sample.event"},conditions:[],
   action:{handler:"mock.record",configuration:{sensitive:"not-disclosed"}},maxAttempts:2,
 });
 await engine.publish({id:"evt1",tenantId:"org-a",type:"sample.event",payload:{private:"never-expose"}},ctx("org-a").identity.actor);
 const dashboard=await admin.overview(ctx("org-a"));
 assert.equal(dashboard.counts.queued,1);
 assert.equal(dashboard.runs[0].workflowId,"wf1");
 assert.equal(JSON.stringify(dashboard).includes("never-expose"),false);
 assert.equal(JSON.stringify(dashboard).includes("not-disclosed"),false);
 assert.equal(dashboard.catalog[0].kind,"simulated");
});
test("admin denies anonymous actors, other tenants, malformed filters",async()=>{
 const {admin,ctx}=await build();
 await assert.rejects(admin.overview({}),{code:"UNAUTHORIZED"});
 await assert.rejects(admin.upsertWorkflow(ctx("org-a"),{tenantId:"org-b"}),{code:"FORBIDDEN"});
 await assert.rejects(admin.overview(ctx("org-a"),{status:"unknown"}),{code:"INVALID_INPUT"});
 await assert.rejects(admin.retryRun(ctx("org-a"),"../unsafe"),{code:"INVALID_INPUT"});
});
test("tenant connector operations remain scoped and simulations are labelled",async()=>{
 const {admin,ctx}=await build();
 assert.equal((await admin.configureConnector(ctx("org-a"),{connectorId:"mock"})).status,"simulated");
 assert.equal((await admin.installations(ctx("org-a")))[0].status,"simulated");
 assert.equal((await admin.installations(ctx("org-b"))).length,0);
 assert.equal(await admin.disableConnector(ctx("org-a"),"mock"),true);
});
