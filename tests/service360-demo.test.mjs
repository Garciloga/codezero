import test from "node:test";
import assert from "node:assert/strict";
import { createDemoTickets, demoCompany, demoMetrics, demoSetStatus } from "../lib/service360/demo.ts";

test("the simulator covers the requested fictional footprint", () => {
  const tickets = createDemoTickets();
  assert.equal(demoCompany.brands.length, 3);
  assert.equal(demoCompany.departments.length, 5);
  assert.equal(demoCompany.agents.length, 20);
  assert.equal(demoCompany.supervisors.length, 3);
  assert.equal(new Set(tickets.map(({ channel }) => channel)).size, 10);
  assert.equal(new Set(tickets.map(({ priority }) => priority)).size, 4);
  assert.ok(tickets.some(({ quality }) => quality !== null));
  assert.ok(tickets.every(({ conversation, recommendation }) => conversation && recommendation));
});

test("indicators reflect the selected tickets and reset to seeded values", () => {
  const tickets = createDemoTickets();
  const original = demoMetrics(tickets);
  assert.deepEqual(original, { backlog: 10, resolved: 10, slaAlerts: 8, firstResponse: 11, resolution: 43 });
  const resolved = demoSetStatus(tickets[0], "resolved");
  const updated = demoMetrics([resolved, ...tickets.slice(1)]);
  assert.equal(updated.backlog, original.backlog - 1);
  assert.equal(updated.slaAlerts, original.slaAlerts - 1);
  assert.equal(updated.resolved, original.resolved + 1);
  assert.deepEqual(demoSetStatus(resolved, "open"), tickets[0]);
  assert.deepEqual(demoMetrics(createDemoTickets()), original);
  assert.equal(demoMetrics([]).firstResponse, null);
  assert.equal(demoMetrics([]).resolution, null);
});
