import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { createPostgresIntegrationStore } from "../lib/integration-engine/postgres-store.mjs";
import { createIntegrationEngine } from "../lib/integration-engine/core.mjs";

const schema = readFileSync(new URL("../lib/integration-engine/schema.sql", import.meta.url), "utf8");
const perms = ["integrations:manage","integrations:publish","integrations:read",
  "integrations:execute","integrations:retry"];
const actor = tenantId => ({ tenantId, permissions:perms });
const sampleFlow = tenantId => ({ id:"flow1",tenantId,enabled:true,
  trigger:{eventType:"sample.created"},
  conditions:[{field:"payload.active",op:"eq",value:true}],
  action:{handler:"mock.record",configuration:{test:true}},maxAttempts:3 });
const sampleEvent = (tenantId, id) => ({ id,tenantId,type:"sample.created",payload:{active:true} });
const allow = ({actor,tenantId,permission}) => actor.tenantId===tenantId && actor.permissions.includes(permission);

test("Postgres adapter: real SQL, atomic idempotency, retries, leases and deny-by-default RLS", async () => {
  const db = new PGlite();
  let now=100000;
  try {
    await db.exec(schema);
    const store = createPostgresIntegrationStore(db);
    let attempts=0;
    const engine = createIntegrationEngine({store,authorize:allow,
      handlers:{"mock.record":async()=>{attempts++; if(attempts===1)throw Object.assign(new Error("unavailable"),{code:"NETWORK_FAILURE"});}},
      clock:()=>now, maxEventsPerMinute:10,leaseMs:1000,baseDelayMs:1000});
    for(const tenant of ["tenant-a","tenant-b"])await engine.upsertWorkflow(sampleFlow(tenant),actor(tenant));
    assert.deepEqual(await engine.publish(sampleEvent("tenant-a","event1"),actor("tenant-a")),
      {accepted:true,runIds:["flow1:event1"]});
    assert.equal((await engine.publish(sampleEvent("tenant-a","event1"),actor("tenant-a"))).accepted,false);
    assert.equal((await engine.publish(sampleEvent("tenant-b","event1"),actor("tenant-b"))).accepted,true);
    await assert.rejects(()=>engine.listRuns("tenant-a",actor("tenant-b")),{code:"FORBIDDEN"});
    assert.equal((await engine.listRuns("tenant-a",actor("tenant-a"))).length,1);
    assert.equal((await engine.processDue({tenantId:"tenant-a",actor:actor("tenant-a")}))[0].status,"queued");
    assert.deepEqual(await engine.processDue({tenantId:"tenant-a",actor:actor("tenant-a")}),[]);
    now+=1000;
    assert.equal((await engine.processDue({tenantId:"tenant-a",actor:actor("tenant-a")}))[0].status,"succeeded");
    const [run]=await engine.listRuns("tenant-a",actor("tenant-a"));
    assert.equal(run.status,"succeeded");
    assert.equal(run.attempts,2);
    assert.deepEqual(run.history.map(h=>h.type),["enqueued","started","queued","started","succeeded"]);

    // Store adapters in different worker processes share durable database state.
    const secondStore=createPostgresIntegrationStore(db);
    assert.equal((await secondStore.listRuns("tenant-a"))[0].status,"succeeded");

    // Lease fencing: an expired worker may not commit even if it eventually succeeds.
    now+=1000;
    await engine.publish(sampleEvent("tenant-a","event2"),actor("tenant-a"));
    const [stale]=await store.claimDue("tenant-a",now,1,1000);
    now+=1001;
    const [replacement]=await secondStore.claimDue("tenant-a",now,1,1000);
    assert.notEqual(stale.leaseId,replacement.leaseId);
    assert.equal(await store.settle("tenant-a",stale.id,stale.leaseId,{ok:true},now),false);
    assert.equal(await secondStore.settle("tenant-a",replacement.id,replacement.leaseId,{ok:true},now),true);

    // A failed second run inside the event transaction rolls back both run and event writes.
    const directEvent={id:"rolled-back",tenantId:"tenant-a",type:"sample.created",payload:{}};
    const good=sampleFlow("tenant-a"),invalid={...sampleFlow("tenant-a"),id:"missing-workflow"};
    await assert.rejects(()=>store.ingest(directEvent,[good,invalid],now,10,60000));
    assert.equal((await db.query("SELECT count(*)::int n FROM garciloga_integrations.events WHERE tenant_id=$1 AND id=$2",
      ["tenant-a","rolled-back"])).rows[0].n,0);

    // Unprivileged API roles cannot reach schema or tables.
    await db.exec("CREATE ROLE anon; CREATE ROLE authenticated");
    for(const role of ["anon","authenticated"]){
      let blocked=false;
      await db.exec("BEGIN; SET LOCAL ROLE "+role);
      try { await db.query("SELECT * FROM garciloga_integrations.runs"); }
      catch { blocked=true; }
      finally { await db.exec("ROLLBACK"); }
      assert.equal(blocked,true,role+" must not access private workflow rows");
    }

    // No real provider connected; this is an embedded Postgres engine.
  } finally { await db.close(); }
});

test("Postgres adapter: per-tenant abuse protection, DLQ replay and timeout recovery",async()=>{
 const db=new PGlite();
 let now=400000;
 try {
  await db.exec(schema);
  const store=createPostgresIntegrationStore(db);
  const engine=createIntegrationEngine({store,authorize:allow,
    handlers:{"mock.record":async()=>{throw Object.assign(new Error("permanent"),{retryable:false,code:"BAD_REQUEST"});}},
    clock:()=>now,maxEventsPerMinute:1,leaseMs:1000});
  await engine.upsertWorkflow(sampleFlow("org"),actor("org"));
  await engine.publish(sampleEvent("org","evt-1"),actor("org"));
  assert.equal((await engine.publish(sampleEvent("org","evt-1"),actor("org"))).accepted,false);
  await assert.rejects(()=>engine.publish(sampleEvent("org","evt-2"),actor("org")),{code:"RATE_LIMITED"});
  assert.equal((await engine.processDue({tenantId:"org",actor:actor("org")}))[0].status,"dead");
  assert.equal(await engine.retryDead("org","flow1:evt-1",actor("org")),true);
  const [r]=await engine.listRuns("org",actor("org"));
  assert.equal(r.status,"queued");
  assert.equal(r.history.at(-1).type,"manual_retry");
  now+=61000;
  assert.equal((await engine.publish(sampleEvent("org","evt-2"),actor("org"))).accepted,true);
  const [lease]=await store.claimDue("org",now,1,1000);
  assert.equal(lease.status,"running");
  now+=1001;
  await store.claimDue("org",now,5,1000);
  assert.equal((await store.listRuns("org")).some(x=>x.history.some(h=>h.type==="lease_recovered")),true);
 }finally{await db.close()}
});
