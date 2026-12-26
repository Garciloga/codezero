import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { createPostgresConnectorStore } from "../lib/integration-engine/postgres-connectors.mjs";
import { createConnectorManager,createConnectorRegistry } from "../lib/integration-engine/catalog.mjs";

const ddl=readFileSync(new URL("../lib/integration-engine/schema.sql",import.meta.url),"utf8");
const definitions=[{id:"external-demo",label:"External QA fixture",
  kind:"external",auth:"api_key",triggers:[],actions:[]}];
const actor={tenantId:"qa-org-a",permissions:["integrations:manage","integrations:read"]};

test("real embedded PostgreSQL fences a stale verification after disable",async()=>{
 const db=new PGlite();
 try {
   await db.exec(ddl);
   const store=createPostgresConnectorStore(db);
   let signalStarted,finish;
   const started=new Promise(resolve=>{signalStarted=resolve});
   const pendingExternal=new Promise(resolve=>{finish=resolve});
   const manager=createConnectorManager({
     registry:createConnectorRegistry(definitions),store,
     authorize:async({actor,tenantId,permission})=>actor.tenantId===tenantId&&actor.permissions.includes(permission),
     verifyExternal:async()=>{signalStarted();await pendingExternal;return {verified:true}},
   });
   await manager.configure({tenantId:"qa-org-a",connectorId:"external-demo",secretRef:"vault-ref-1"},actor);
   const verification=manager.verify("qa-org-a","external-demo",actor);
   await started;
   await manager.disable("qa-org-a","external-demo",actor);
   finish();
   await assert.rejects(verification,{code:"VERIFICATION_STALE"});
   const record=await store.get("qa-org-a","external-demo");
   assert.equal(record.status,"disabled");
   assert.equal(record.enabled,false);
   assert.equal(record.generation,1);
 } finally {await db.close()}
});

test("real embedded PostgreSQL rejects verifier from previous identical-key configuration",async()=>{
 const db=new PGlite();
 try {
   await db.exec(ddl);
   const store=createPostgresConnectorStore(db);
   await store.put({tenantId:"qa-org-a",connectorId:"external-demo",
     secretRef:"vault-ref-1",enabled:true,status:"unverified"});
   const old=await store.get("qa-org-a","external-demo");
   await store.put({tenantId:"qa-org-a",connectorId:"external-demo",
     secretRef:"vault-ref-1",enabled:true,status:"unverified"});
   assert.equal(await store.finishVerification("qa-org-a","external-demo",
     old.generation,true,new Date().toISOString()),false);
   assert.equal(await store.finishVerification("qa-org-a","external-demo",
     old.generation+1,true,new Date().toISOString()),true);
   assert.equal((await store.get("qa-org-a","external-demo")).status,"verified");
   assert.equal((await store.list("qa-org-b")).length,0);
 } finally {await db.close()}
});
