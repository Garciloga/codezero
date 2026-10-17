import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryIntegrationStore, createIntegrationEngine, IntegrationError, matchesConditions } from "../lib/integration-engine/core.mjs";

const tenantActor = (tenantId, permissions = ["integrations:publish", "integrations:manage", "integrations:execute", "integrations:read", "integrations:retry"]) =>
  ({ tenantId, permissions });
const make = (handlers = { "mock.record": async () => {} }, opts = {}) => {
  let now = 100000;
  const store = createMemoryIntegrationStore();
  const engine = createIntegrationEngine({ store, handlers, authorize: ({ actor, permission }) =>
    actor.permissions.includes(permission), clock: () => now, ...opts });
  return { engine, advance: ms => { now += ms; } };
};
const workflow = (tenantId = "org-a", overrides = {}) => ({
  id: "flow-1", tenantId, enabled: true, trigger: { eventType: "crm.customer.created" },
  conditions: [{ field: "payload.status", op: "eq", value: "active" }],
  action: { handler: "mock.record", configuration: { demo: true } }, maxAttempts: 3, ...overrides,
});
const event = (tenantId = "org-a", id = "evt-1", status = "active") =>
  ({ id, tenantId, type: "crm.customer.created", payload: { status } });

test("publishes matching events once and forwards stable idempotency key", async () => {
  const calls = [];
  const { engine } = make({ "mock.record": async ctx => { calls.push(ctx); } });
  const actor = tenantActor("org-a");
  await engine.upsertWorkflow(workflow(), actor);
  assert.deepEqual(await engine.publish(event(), actor), { accepted: true, runIds: ["flow-1:evt-1"] });
  assert.deepEqual(await engine.publish(event(), actor), { accepted: false, runIds: [] });
  assert.equal((await engine.processDue({ tenantId: "org-a", actor })).length, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].idempotencyKey, "org-a:flow-1:evt-1");
  assert.equal((await engine.listRuns("org-a", actor))[0].status, "succeeded");
});
test("filters conditions without eval and isolates tenant data", async () => {
  const { engine } = make();
  await engine.upsertWorkflow(workflow(), tenantActor("org-a"));
  assert.deepEqual((await engine.publish(event("org-a", "evt-2", "inactive"), tenantActor("org-a"))).runIds, []);
  await assert.rejects(engine.listRuns("org-a", tenantActor("org-b")), { code: "FORBIDDEN" });
  await assert.rejects(engine.publish(event("org-a", "evt-3"), tenantActor("org-b")), { code: "FORBIDDEN" });
  assert.equal(matchesConditions([{ field: "payload.profile.level", op: "in", value: [1, 2] }],
    { profile: { level: 2 } }), true);
  assert.throws(() => matchesConditions([{ field: "payload.__proto__", op: "exists", value: true }], {}), { code: "INVALID_INPUT" });
});
test("network errors back off then succeed; nonretryable failures go dead and can be replayed", async () => {
  let count = 0;
  const { engine, advance } = make({ "mock.record": async () => {
    count++;
    if (count === 1) throw new Error("temporarily unavailable");
    if (count === 3) throw Object.assign(new Error("invalid request"), { retryable: false });
  }});
  const actor = tenantActor("org-a");
  await engine.upsertWorkflow(workflow(), actor);
  await engine.publish(event(), actor);
  assert.equal((await engine.processDue({ tenantId: "org-a", actor }))[0].status, "queued");
  assert.equal((await engine.processDue({ tenantId: "org-a", actor })).length, 0);
  advance(1000);
  assert.equal((await engine.processDue({ tenantId: "org-a", actor }))[0].status, "succeeded");
  await engine.publish(event("org-a", "evt-2"), actor);
  assert.equal((await engine.processDue({ tenantId: "org-a", actor }))[0].status, "dead");
  assert.equal(await engine.retryDead("org-a", "flow-1:evt-2", actor), true);
  assert.equal((await engine.processDue({ tenantId: "org-a", actor }))[0].status, "succeeded");
});
test("lease expiry recovers safely; stale worker cannot commit", async () => {
  let now = 100000;
  const store = createMemoryIntegrationStore();
  const e = event();
  await store.ingest(e, [workflow()], now, 10, 60000);
  const [first] = await store.claimDue("org-a", now, 1, 2000);
  now += 2001;
  const [second] = await store.claimDue("org-a", now, 1, 2000);
  assert.notEqual(first.leaseId, second.leaseId);
  assert.equal(await store.settle("org-a", first.id, first.leaseId, { ok: true }, now), false);
  assert.equal(await store.settle("org-a", second.id, second.leaseId, { ok: true }, now), true);
});
test("rate limits are tenant-scoped and duplicate events do not burn capacity", async () => {
  const { engine } = make(undefined, { maxEventsPerMinute: 1 });
  const actor = tenantActor("org-a");
  await engine.upsertWorkflow(workflow(), actor);
  await engine.publish(event(), actor);
  assert.equal((await engine.publish(event(), actor)).accepted, false);
  await assert.rejects(engine.publish(event("org-a", "evt-2"), actor), { code: "RATE_LIMITED" });
  assert.equal((await engine.publish(event("org-b", "evt-2"), tenantActor("org-b"))).accepted, true);
});
test("invalid inputs, unregistered actions and lack of permission fail closed", async () => {
  const { engine } = make();
  const actor = tenantActor("org-a", []);
  await assert.rejects(engine.upsertWorkflow(workflow(), actor), { code: "FORBIDDEN" });
  await assert.rejects(engine.upsertWorkflow(workflow("org-a", { action: { handler: "unknown" } }), tenantActor("org-a")), { code: "UNREGISTERED_ACTION" });
  await assert.rejects(engine.publish(event(), actor), { code: "FORBIDDEN" });
  const good = tenantActor("org-a");
  await assert.rejects(engine.publish({ ...event(), payload: JSON.parse('{"__proto__":{"admin":true}}') }, good), { code: "INVALID_INPUT" });
  assert.ok(IntegrationError);
});

test("execution history records attempts and redacts unsafe handler messages", async () => {
  const { engine, advance } = make({ "mock.record": async () => {
    throw new Error("secret=must-not-appear-in-audit");
  }});
  const actor = tenantActor("org-a");
  await engine.upsertWorkflow(workflow("org-a", { maxAttempts: 2 }), actor);
  await engine.publish(event(), actor);
  await engine.processDue({ tenantId: "org-a", actor });
  advance(1000);
  await engine.processDue({ tenantId: "org-a", actor });
  const [run] = await engine.listRuns("org-a", actor);
  assert.equal(run.status, "dead");
  assert.equal(run.lastError, "HANDLER_FAILED");
  assert.deepEqual(run.history.map(entry => entry.type), ["enqueued", "started", "queued", "started", "dead"]);
  assert.equal(JSON.stringify(run).includes("must-not-appear"), false);
});

test("workflows reject raw credential fields while allowing references", async () => {
  const { engine }=make();
  const actor=tenantActor("org-a");
  await assert.rejects(engine.upsertWorkflow(workflow("org-a",{
    action:{handler:"mock.record",configuration:{nested:{access_token:"never-store-me"}}}
  }),actor),{code:"SECRET_IN_WORKFLOW"});
  await engine.upsertWorkflow(workflow("org-a",{
    action:{handler:"mock.record",configuration:{secretRef:"vault-ref-1"}}
  }),actor);
});

test("lease expiry alone prevents stale settlement and exhausted attempt enters audited DLQ", async () => {
  const store=createMemoryIntegrationStore();
  await store.ingest(event(),[workflow("org-a",{maxAttempts:1})],10000,10,60000);
  const [first]=await store.claimDue("org-a",10000,1,1000);
  assert.equal(await store.settle("org-a",first.id,first.leaseId,{ok:true},11000),false);
  assert.equal((await store.claimDue("org-a",11000,5,1000)).length,0);
  const [dead]=await store.listRuns("org-a");
  assert.equal(dead.status,"dead");
  assert.equal(dead.lastError,"LEASE_EXPIRED");
  assert.equal(dead.leaseUntil,null);
  assert.equal(dead.history.at(-1).type,"dead");
});

test("invalid later conditions cannot be masked by an early mismatch", async()=>{
 const {engine}=make();
 const actor=tenantActor("org-a");
 await assert.rejects(engine.upsertWorkflow(workflow("org-a",{
   conditions:[
     {field:"payload.status",op:"eq",value:"active"},
     {field:"payload.__proto__",op:"exists",value:true},
   ],
 }),actor),{code:"INVALID_INPUT"});
 assert.throws(()=>matchesConditions([
   {field:"payload.state",op:"eq",value:"expected"},
   {field:"payload.anything",op:"unknown",value:123},
 ],{state:"actual"}),{code:"INVALID_INPUT"});
});

test("bounded action timeout produces a safe retry while lease remains valid",async()=>{
 let now=100000;
 const store=createMemoryIntegrationStore();
 const engine=createIntegrationEngine({
   store,authorize:({actor,tenantId})=>actor.tenantId===tenantId,
   handlers:{"mock.record":async()=>new Promise(()=>{})},
   clock:()=>now,leaseMs:1000,actionTimeoutMs:60,baseDelayMs:500,
 });
 const actor=tenantActor("org-a");
 await engine.upsertWorkflow(workflow(),actor);
 await engine.publish(event(),actor);
 const result=await engine.processDue({tenantId:"org-a",actor});
 assert.equal(result[0].settled,true);
 assert.equal(result[0].status,"queued");
 const [run]=await engine.listRuns("org-a",actor);
 assert.equal(run.lastError,"ACTION_TIMEOUT");
 assert.equal(run.status,"queued");
});

test("cancelled action receives abort signal and can be retried",async()=>{
 const controller=new AbortController();
 let started;
 const startedPromise=new Promise(resolve=>{started=resolve});
 let receivedSignal;
 const store=createMemoryIntegrationStore();
 const engine=createIntegrationEngine({
   store,authorize:({actor,tenantId})=>actor.tenantId===tenantId,
   handlers:{"mock.record":async({signal})=>{receivedSignal=signal;started();return new Promise(()=>{})}},
   clock:()=>100000,leaseMs:1000,actionTimeoutMs:600,
 });
 const actor=tenantActor("org-a");
 await engine.upsertWorkflow(workflow(),actor);
 await engine.publish(event(),actor);
 const active=engine.processDue({tenantId:"org-a",actor,signal:controller.signal});
 await startedPromise;
 controller.abort();
 const result=await active;
 assert.equal(result[0].status,"queued");
 assert.equal(receivedSignal.aborted,true);
 assert.equal((await engine.listRuns("org-a",actor))[0].lastError,"ACTION_CANCELLED");
});

test("an expired fenced settlement is reported as unsettled, never succeeded",async()=>{
 const store=createMemoryIntegrationStore();
 let current=100000;
 const engine=createIntegrationEngine({
   store,authorize:({actor,tenantId})=>actor.tenantId===tenantId,
   handlers:{"mock.record":async()=>{current+=1001}},
   clock:()=>current,leaseMs:1000,actionTimeoutMs:750,
 });
 const actor=tenantActor("org-a");
 await engine.upsertWorkflow(workflow(),actor);
 await engine.publish(event(),actor);
 const result=await engine.processDue({tenantId:"org-a",actor});
 assert.equal(result[0].settled,false);
 assert.equal(result[0].status,"unsettled");
 assert.equal((await engine.listRuns("org-a",actor))[0].status,"running");
});

test("worker deadline shortens action timeout and prevents another handler from starting",async()=>{
 let invoked=0;
 const store=createMemoryIntegrationStore();
 const engine=createIntegrationEngine({
   store,authorize:({actor,tenantId})=>actor.tenantId===tenantId,
   handlers:{"mock.record":async()=>{invoked++;return new Promise(()=>{})}},
   clock:()=>100000,leaseMs:1000,actionTimeoutMs:700,
 });
 const actor=tenantActor("org-a");
 await engine.upsertWorkflow(workflow(),actor);
 await engine.publish(event(),actor);
 const start=Date.now();
 const first=await engine.processDue({tenantId:"org-a",actor,deadlineAtMs:start+100});
 assert.equal(first[0].status,"queued");
 assert.equal(invoked,1);
 assert.ok(Date.now()-start<350);
 const skipped=await engine.processDue({tenantId:"org-a",actor,deadlineAtMs:Date.now()+20});
 assert.deepEqual(skipped,[]);
 assert.equal(invoked,1);
 await assert.rejects(engine.processDue({tenantId:"org-a",actor,deadlineAtMs:-3}),
   {code:"INVALID_INPUT"});
});

test("deadline already passed returns without claiming due work",async()=>{
 const store=createMemoryIntegrationStore();
 let calls=0;
 const engine=createIntegrationEngine({
   store,authorize:({actor,tenantId})=>actor.tenantId===tenantId,
   handlers:{"mock.record":async()=>{calls++}},
 });
 const actor=tenantActor("org-a");
 await engine.upsertWorkflow(workflow(),actor);
 await engine.publish(event(),actor);
 assert.deepEqual(await engine.processDue({
   tenantId:"org-a",actor,deadlineAtMs:Date.now()-1,
 }),[]);
 assert.equal(calls,0);
 assert.equal((await engine.listRuns("org-a",actor))[0].status,"queued");
});

test("batch claims just in time so later jobs never inherit an expired lease",async()=>{
 let now=100000;
 const calls=[];
 const store=createMemoryIntegrationStore();
 const originalClaim=store.claimDue.bind(store);
 const claims=[];
 store.claimDue=async(tenant,at,batch,lease)=>{
   claims.push({at,batch,lease});
   return originalClaim(tenant,at,batch,lease);
 };
 const engine=createIntegrationEngine({
   store,authorize:({actor,tenantId})=>actor.tenantId===tenantId,
   handlers:{"mock.record":async({event})=>{calls.push(event.id);now+=700;}},
   clock:()=>now,leaseMs:1000,actionTimeoutMs:750,
 });
 const actor=tenantActor("org-a");
 await engine.upsertWorkflow(workflow(),actor);
 await engine.publish(event("org-a","e1"),actor);
 await engine.publish(event("org-a","e2"),actor);
 const results=await engine.processDue({tenantId:"org-a",actor,batchSize:2});
 assert.deepEqual(calls,["e1","e2"]);
 assert.deepEqual(results.map(r=>({settled:r.settled,status:r.status})),[
   {settled:true,status:"succeeded"},{settled:true,status:"succeeded"},
 ]);
 assert.deepEqual(claims.map(c=>c.batch),[1,1]);
 assert.deepEqual(claims.map(c=>c.at),[100000,100700]);
 assert.deepEqual((await engine.listRuns("org-a",actor)).map(r=>r.status),["succeeded","succeeded"]);
});

test("a worker cancellation does not claim a second job from its batch",async()=>{
 const ctrl=new AbortController();
 const store=createMemoryIntegrationStore();
 let claims=0;
 const oldClaim=store.claimDue.bind(store);
 store.claimDue=async(...args)=>{claims++;return oldClaim(...args)};
 const engine=createIntegrationEngine({
   store,authorize:({actor,tenantId})=>actor.tenantId===tenantId,
   handlers:{"mock.record":async()=>{ctrl.abort()}},
   clock:()=>100000,leaseMs:1000,actionTimeoutMs:750,
 });
 const actor=tenantActor("org-a");
 await engine.upsertWorkflow(workflow(),actor);
 await engine.publish(event("org-a","e1"),actor);
 await engine.publish(event("org-a","e2"),actor);
 const result=await engine.processDue({tenantId:"org-a",actor,batchSize:2,signal:ctrl.signal});
 assert.equal(result.length,1);
 assert.equal(claims,1);
 const runs=await engine.listRuns("org-a",actor);
 assert.equal(runs[1].status,"queued");
 assert.equal(runs[1].attempts,0);
});

test("database claim protocol refuses returning more than requested",async()=>{
 const store=createMemoryIntegrationStore();
 store.claimDue=async()=>[{},{}];
 const engine=createIntegrationEngine({
   store,authorize:({actor,tenantId})=>actor.tenantId===tenantId,
   handlers:{"mock.record":async()=>{}},
 });
 await assert.rejects(engine.processDue({
   tenantId:"org-a",actor:tenantActor("org-a"),batchSize:2,
 }),{code:"STORE_PROTOCOL"});
});

test("slow database claim never starts a handler after the lease time budget",async()=>{
 const store=createMemoryIntegrationStore();
 const original=store.claimDue.bind(store);
 store.claimDue=async(...args)=>{
   await new Promise(resolve=>setTimeout(resolve,110));
   return original(...args);
 };
 let handlerCalls=0;
 const engine=createIntegrationEngine({
   store,authorize:({actor,tenantId})=>actor.tenantId===tenantId,
   handlers:{"mock.record":async()=>{handlerCalls++;}},
   clock:()=>100000,leaseMs:100,actionTimeoutMs:75,
 });
 const actor=tenantActor("org-a");
 await engine.upsertWorkflow(workflow(),actor);
 await engine.publish(event(),actor);
 const results=await engine.processDue({tenantId:"org-a",actor,batchSize:2});
 assert.deepEqual(results,[]);
 assert.equal(handlerCalls,0);
 const [run]=await engine.listRuns("org-a",actor);
 assert.equal(run.status,"running");
 assert.equal(run.attempts,1);
});

test("a lease that expires during execution is not reclaimed twice in one batch",async()=>{
 const store=createMemoryIntegrationStore();
 let now=100000;
 let invoked=0;
 const engine=createIntegrationEngine({
   store,authorize:({actor,tenantId})=>actor.tenantId===tenantId,
   handlers:{"mock.record":async()=>{invoked++;now+=1001;}},
   clock:()=>now,leaseMs:1000,actionTimeoutMs:750,
 });
 const actor=tenantActor("org-a");
 await engine.upsertWorkflow(workflow(),actor);
 await engine.publish(event(),actor);
 const result=await engine.processDue({tenantId:"org-a",actor,batchSize:10});
 assert.deepEqual(result.map(x=>({status:x.status,settled:x.settled})),[
   {status:"unsettled",settled:false}
 ]);
 assert.equal(invoked,1);
 const [run]=await engine.listRuns("org-a",actor);
 assert.equal(run.attempts,1);
 assert.equal(run.status,"running");
});

test("workflow filters reject large and nested values before database writes",async()=>{
 const {engine}=make();
 const actor=tenantActor("org-a");
 const unsafe=[
   [{field:"payload.state",op:"in",value:[{nested:"not-a-scalar"}]}],
   [{field:"payload.state",op:"in",value:[Array(100).fill("x")]}],
   [{field:"payload.state",op:"in",value:["x".repeat(513)]}],
   [{field:"payload.state",op:"eq",value:"x".repeat(513)}],
   [{field:"payload.state",op:"eq",value:Number.POSITIVE_INFINITY}],
   [{field:"payload.state",op:"in",value:[Number.NaN]}],
   [{field:"payload.state",op:"eq",value:"x".repeat(8100)}],
 ];
 for(const conditions of unsafe){
   await assert.rejects(engine.upsertWorkflow(workflow("org-a",{conditions}),actor),
     {code:"INVALID_INPUT"});
 }
 // Bounds are inclusive; legitimate scalar comparisons must keep working.
 await engine.upsertWorkflow(workflow("org-a",{conditions:[
   {field:"payload.status",op:"in",value:["active","inactive",null,7,true]},
   {field:"payload.status",op:"neq",value:"retired"},
 ]}),actor);
 assert.deepEqual((await engine.publish(event("org-a","bounded1"),actor)).runIds,
   ["flow-1:bounded1"]);
});

test("filter configuration forbids dangerous object keys and excessive JSON size",async()=>{
 const {engine}=make();
 const actor=tenantActor("org-a");
 const object=JSON.parse('{"field":"payload.status","op":"in","value":["active"],"__proto__":{"polluted":true}}');
 await assert.rejects(engine.upsertWorkflow(workflow("org-a",{conditions:[object]}),actor),
   {code:"INVALID_INPUT"});
 const many=Array.from({length:16},(_,i)=>({
   field:"payload.status",op:"eq",value:"v".repeat(510),
 }));
 await assert.rejects(engine.upsertWorkflow(workflow("org-a",{conditions:many}),actor),
   {code:"INVALID_INPUT"});
});

test("workflow and event JSON reject lossy serialization and exotic objects",async()=>{
 const {engine}=make();
 const actor=tenantActor("org-a");
 for(const value of [NaN,Infinity,-Infinity,undefined,()=>0,Symbol("x"),
   new Date("2026-10-16T00:00:00Z"),new Map([["a",1]]),new Uint8Array([1])]){
   await assert.rejects(engine.upsertWorkflow(workflow("org-a",{
     action:{handler:"mock.record",configuration:{unsafe:value}},
   }),actor),{code:"INVALID_INPUT"});
   await assert.rejects(engine.publish({...event("org-a","invalid-type"),payload:{unsafe:value}},
     actor),{code:"INVALID_INPUT"});
 }
 const cyclic={};cyclic.self=cyclic;
 await assert.rejects(engine.publish({...event("org-a","cycle"),payload:cyclic},actor),
   {code:"INVALID_INPUT"});
 await engine.upsertWorkflow(workflow(),actor);
 assert.equal((await engine.publish({...event("org-a","valid-json"),
   payload:{status:"active",nested:[1,true,null,{ok:"yes"}]}},actor)).accepted,true);
});

test("engine rejects nonboolean authorization results for tenant operations",async()=>{
 const store=createMemoryIntegrationStore();
 const engine=createIntegrationEngine({
   store,handlers:{"mock.record":async()=>{}},
   authorize:async()=>({allowed:false,reason:"not authorized"}),
 });
 const actor=tenantActor("org-a");
 await assert.rejects(engine.upsertWorkflow(workflow(),actor),{code:"FORBIDDEN"});
 await assert.rejects(engine.publish(event(),actor),{code:"FORBIDDEN"});
 await assert.rejects(engine.listRuns("org-a",actor),{code:"FORBIDDEN"});
 await assert.rejects(engine.retryDead("org-a","flow-1:evt-1",actor),{code:"FORBIDDEN"});
});
