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
