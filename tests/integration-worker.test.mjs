import test from "node:test";
import assert from "node:assert/strict";
import { createIntegrationWorker, runIntegrationWorkerTick } from "../lib/integration-engine/worker.mjs";
import { IntegrationError } from "../lib/integration-engine/core.mjs";

const make = (engine, overrides = {}) => createIntegrationWorker({
  engine, resolveWorkerActor: async tenantId => ({ tenantId, worker: true }),
  isTenantAllowed: async tenantId => tenantId === "org-a" || tenantId === "org-b",
  ...overrides,
});

test("scheduler runs only allowed tenants with trusted actor, bounded batches", async () => {
  const calls = [];
  const worker = make({ processDue: async arg => {
    calls.push(arg);
    return calls.length === 1 ? [{status:"succeeded",settled:true}] : [];
  } }, { batchSize:2, maxRounds:5 });
  const result = await runIntegrationWorkerTick(worker,["org-a","org-b"]);
  assert.equal(result.length,2);
  assert.equal(result[0].processed,1);
  assert.equal(result[1].processed,0);
  assert.equal(calls[0].actor.worker,true);
  assert.equal(calls[0].batchSize,2);
  await assert.rejects(worker.runOnce({tenantId:"other"}),{code:"FORBIDDEN"});
});

test("concurrent same-tenant workers do not overlap within one process", async () => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const worker = make({processDue:async () => {await pending;return []}});
  const first = worker.runOnce({tenantId:"org-a"});
  await new Promise(resolve => setImmediate(resolve));
  await assert.rejects(worker.runOnce({tenantId:"org-a"}),{code:"BUSY"});
  release();
  assert.equal((await first).outcome,"completed");
  assert.equal((await worker.runOnce({tenantId:"org-a"})).processed,0);
});

test("cancelled worker stops between batches and never schedules new tenants", async () => {
  const controller = new AbortController();
  let calls = 0;
  const worker = make({processDue:async()=>{calls++;controller.abort();return [{status:"succeeded",settled:true}]}},
    {batchSize:1,maxRounds:10});
  const results = await runIntegrationWorkerTick(worker,["org-a","org-b"],{signal:controller.signal});
  assert.equal(results.length,1);
  assert.equal(results[0].outcome,"cancelled");
  assert.equal(calls,1);
});

test("metrics are best effort, errors are sanitized, lock released after failures", async () => {
  let failure=true;
  const worker = make({processDue:async()=>{if(failure)throw Error("internal token=SECRET");return []}},
    {reportMetric:()=>{throw Error("metrics down")}});
  await assert.rejects(worker.runOnce({tenantId:"org-a"}), error =>
    error instanceof IntegrationError && error.code==="WORKER_FAILURE" && !error.message.includes("SECRET"));
  failure=false;
  assert.equal((await worker.runOnce({tenantId:"org-a"})).outcome,"completed");
});

test("scheduler continues across tenants when one connector fails without leaking exception details", async()=>{
  const calls=[];
  const worker=make({processDue:async({tenantId})=>{
    calls.push(tenantId);
    if(tenantId==="org-a")throw Error("sensitive-token should never appear");
    return [];
  }});
  const results=await runIntegrationWorkerTick(worker,["org-a","org-b"]);
  assert.deepEqual(calls,["org-a","org-b"]);
  assert.equal(results[0].outcome,"failed");
  assert.equal(results[0].code,"WORKER_FAILURE");
  assert.equal(results[1].outcome,"completed");
  assert.equal(JSON.stringify(results).includes("sensitive-token"),false);
});

test("scheduler rejects duplicate tenant IDs before starting any worker", async()=>{
  let count=0;
  const worker=make({processDue:async()=>{count++;return []}});
  await assert.rejects(runIntegrationWorkerTick(worker,["org-a","org-a"]),{code:"INVALID_INPUT"});
  assert.equal(count,0);
});
