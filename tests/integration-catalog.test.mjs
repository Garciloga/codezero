import test from "node:test";
import assert from "node:assert/strict";
import { createConnectorRegistry, createMemoryTenantConnectorStore, createConnectorManager,
  DEVELOPMENT_CONNECTORS } from "../lib/integration-engine/catalog.mjs";

const records = [...DEVELOPMENT_CONNECTORS, { id: "external-demo", label: "External placeholder",
  kind: "external", auth: "api_key", triggers: [], actions: [{ id: "sync", label: "Sync" }] }];
const actor = (tenantId, perms = ["integrations:manage", "integrations:read"]) => ({ tenantId, perms });
const setup = verifyExternal => createConnectorManager({ registry: createConnectorRegistry(records),
  store: createMemoryTenantConnectorStore(),
  authorize: ({ actor, permission }) => actor.perms.includes(permission), verifyExternal });
test("catalog validates unique operations and returns defensive copies", () => {
  const registry = createConnectorRegistry(records);
  const listed = registry.list();
  listed[0].label = "tampered";
  assert.equal(registry.get("mock").label, "Demonstration adapter");
  assert.equal(registry.hasAction("external-demo", "sync"), true);
  assert.throws(() => createConnectorRegistry([...records, records[0]]), { code: "DUPLICATE_CONNECTOR" });
});
test("connector cannot be called real when simulated; external stays unverified", async () => {
  const manager = setup();
  const a = actor("org-a");
  assert.equal((await manager.configure({ tenantId: "org-a", connectorId: "mock" }, a)).status, "simulated");
  assert.equal((await manager.configure({ tenantId: "org-a", connectorId: "external-demo", secretRef: "vault-ref-1" }, a)).status, "unverified");
  await assert.rejects(manager.verify("org-a", "external-demo", a), { code: "VERIFICATION_UNAVAILABLE" });
  assert.equal((await manager.listInstallations("org-a", a))[1].secretRef, "(managed reference)");
});
test("real connector verification requires explicit checker and never exposes raw secret", async () => {
  const manager = setup(async ({ tenantId, secretRef }) => ({ verified: tenantId === "org-a" && secretRef === "vault-ref-1" }));
  const a = actor("org-a");
  await manager.configure({ tenantId: "org-a", connectorId: "external-demo", secretRef: "vault-ref-1" }, a);
  assert.equal((await manager.verify("org-a", "external-demo", a)).status, "verified");
  assert.equal((await manager.disable("org-a", "external-demo", a)), true);
  assert.equal((await manager.listInstallations("org-a", a))[0].status, "disabled");
});
test("tenant isolation, permission and secrets fail closed", async () => {
  const manager = setup();
  await assert.rejects(manager.configure({ tenantId: "org-b", connectorId: "mock" }, actor("org-a")), { code: "FORBIDDEN" });
  await assert.rejects(manager.catalog("org-a", actor("org-a", [])), { code: "FORBIDDEN" });
  await assert.rejects(manager.configure({ tenantId: "org-a", connectorId: "external-demo", secretRef: "raw secret 123" }, actor("org-a")), { code: "INVALID_CREDENTIAL_REF" });
});

test("concurrent connector disable fences external verification even if it completes later",async()=>{
 const registry=createConnectorRegistry(records),store=createMemoryTenantConnectorStore();
 let started,complete;
 const startedPromise=new Promise(resolve=>{started=resolve});
 const gate=new Promise(resolve=>{complete=resolve});
 const manager=createConnectorManager({registry,store,
   authorize:async()=>true,
   verifyExternal:async()=>{started();await gate;return {verified:true}},
 });
 const a=actor("org-a");
 await manager.configure({tenantId:"org-a",connectorId:"external-demo",secretRef:"vault-ref-1"},a);
 const verification=manager.verify("org-a","external-demo",a);
 await startedPromise;
 assert.equal(await manager.disable("org-a","external-demo",a),true);
 complete();
 await assert.rejects(verification,{code:"VERIFICATION_STALE"});
 const [installation]=await manager.listInstallations("org-a",a);
 assert.equal(installation.status,"disabled");
 assert.equal(installation.enabled,false);
 assert.equal(installation.secretRef,"(managed reference)");
});

test("reconfiguration with the same vault reference fences a stale verification",async()=>{
 const store=createMemoryTenantConnectorStore();
 let started,complete;
 const startedPromise=new Promise(resolve=>{started=resolve});
 const gate=new Promise(resolve=>{complete=resolve});
 const manager=createConnectorManager({registry:createConnectorRegistry(records),store,
   authorize:async()=>true,
   verifyExternal:async()=>{started();await gate;return {verified:true}},
 });
 const a=actor("org-a");
 await manager.configure({tenantId:"org-a",connectorId:"external-demo",secretRef:"vault-ref-1"},a);
 const pending=manager.verify("org-a","external-demo",a);
 await startedPromise;
 await manager.configure({tenantId:"org-a",connectorId:"external-demo",secretRef:"vault-ref-1"},a);
 complete();
 await assert.rejects(pending,{code:"VERIFICATION_STALE"});
 assert.equal((await store.get("org-a","external-demo")).status,"unverified");
});

test("admin catalog projection never leaks newly added vault/provider fields",async()=>{
 const store=createMemoryTenantConnectorStore();
 const manager=createConnectorManager({
   registry:createConnectorRegistry(records),store,authorize:async()=>true,
 });
 const a=actor("org-a");
 await manager.configure({tenantId:"org-a",connectorId:"external-demo",
   secretRef:"vault-ref-1"},a);
 const record=await store.get("org-a","external-demo");
 // Simulates columns added later by a credential vault or provider adapter.
 await store.put({...record,
   accessToken:"sensitive-provider-token",
   refreshToken:"sensitive-refresh-token",
   privateKey:"sensitive-key",
   credentials:{clientSecret:"sensitive-client-secret"},
   metadata:{internalUrl:"http://metadata"},
 });
 const output=await manager.listInstallations("org-a",a);
 assert.deepEqual(Object.keys(output[0]).sort(),[
   "connectorId","enabled","lastCheckedAt","secretRef","status",
 ].sort());
 assert.equal(output[0].secretRef,"(managed reference)");
 assert.equal(JSON.stringify(output).includes("sensitive"),false);
 assert.equal(JSON.stringify(output).includes("internalUrl"),false);
 assert.equal(JSON.stringify(output).includes("vault-ref-1"),false);
});

test("connector manager rejects truthy permission objects instead of treating them as grants",async()=>{
 const manager=createConnectorManager({
   registry:createConnectorRegistry(records),
   store:createMemoryTenantConnectorStore(),
   authorize:async()=>({allow:false}),
 });
 const a=actor("org-a");
 await assert.rejects(manager.catalog("org-a",a),{code:"FORBIDDEN"});
 await assert.rejects(manager.configure({tenantId:"org-a",connectorId:"mock"},a),
   {code:"FORBIDDEN"});
 await assert.rejects(manager.listInstallations("org-a",a),{code:"FORBIDDEN"});
 await assert.rejects(manager.disable("org-a","mock",a),{code:"FORBIDDEN"});
});
