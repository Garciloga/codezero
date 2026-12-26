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

test("the simulated provider keeps threads isolated and enforces the call lifecycle", async () => {
  const { applySimulatedEvent, simulatedProvider } = await import("../lib/service360/simulated-provider.ts");
  const { demoApplyProviderEvent } = await import("../lib/service360/demo.ts");
  const initial = { channel: "phone", threadId: "phone-1", events: [] };
  const ringing = simulatedProvider.call("1", "phone-1", "call.ringing");
  const answered = simulatedProvider.call("2", "phone-1", "call.answered");
  const completed = simulatedProvider.call("3", "phone-1", "call.completed");
  assert.equal(applySimulatedEvent(initial, answered), initial);
  const inQueue = applySimulatedEvent(initial, ringing);
  assert.equal(applySimulatedEvent(inQueue, ringing), inQueue);
  assert.equal(applySimulatedEvent(inQueue, simulatedProvider.call("4", "other", "call.missed")), inQueue);
  assert.equal(applySimulatedEvent(inQueue, completed), inQueue);
  const finished = applySimulatedEvent(applySimulatedEvent(inQueue, answered), completed);
  assert.deepEqual(finished.events.map((event) => event.kind), ["call.ringing", "call.answered", "call.completed"]);

  const initialTickets = createDemoTickets();
  const queuedTickets = demoApplyProviderEvent(initialTickets, ringing);
  assert.equal(demoApplyProviderEvent(queuedTickets, ringing), queuedTickets);
  const finishedTickets = finished.events.slice(1).reduce(demoApplyProviderEvent, queuedTickets);
  assert.equal(finishedTickets[0].status, "resolved");
  assert.equal(demoMetrics(finishedTickets).resolved, demoMetrics(initialTickets).resolved + 1);
  const missed = simulatedProvider.call("2", "phone-1", "call.missed");
  assert.equal(demoApplyProviderEvent(queuedTickets, missed)[0].status, "pending");

  const textThread = { threadId: "mail-1", channel: "email", events: [] };
  const incoming = simulatedProvider.message("email", "1", "mail-1", "message.received");
  const reply = simulatedProvider.message("email", "2", "mail-1", "message.replied");
  assert.equal(applySimulatedEvent(textThread, reply), textThread);
  const replied = applySimulatedEvent(applySimulatedEvent(textThread, incoming), reply);
  assert.equal(replied.events.length, 2);
  assert.equal(replied.events.reduce(demoApplyProviderEvent, initialTickets)[0].firstReply, 720);
});

test("routing selects the least loaded eligible agent with a stable tie-break", async () => {
  const { chooseService360Assignee } = await import("../lib/service360/distribution.ts");
  const ticket = { department: 2, channel: 4 };
  const candidate = { id: 4, department: 2, channels: [4], available: true, capacity: 2, activeTickets: 0 };
  assert.equal(chooseService360Assignee(ticket, [
    { ...candidate, id: 1, department: 3 },
    { ...candidate, id: 2, channels: [2] },
    { ...candidate, id: 3, available: false },
    { ...candidate, id: 5, activeTickets: 1 },
    { ...candidate, id: 6 },
    candidate,
  ]), 4);
  assert.equal(chooseService360Assignee(ticket, [{ ...candidate, activeTickets: 2 }]), null);
});

test("incoming tickets stay queued when eligible agents reach capacity", async () => {
  const { simulatedProvider } = await import("../lib/service360/simulated-provider.ts");
  const { demoApplyProviderEvent } = await import("../lib/service360/demo.ts");
  let tickets = createDemoTickets();
  const assignments = [];
  for (let index = 0; index < 4; index++) {
    tickets = demoApplyProviderEvent(tickets, simulatedProvider.message("whatsapp", "1", `route-${index}`, "message.received"));
    assignments.push(tickets[0].agent);
  }
  assert.deepEqual(assignments, [10, 0, 10, null]);
  tickets = tickets.map((ticket) => ticket.id === 1 ? demoSetStatus(ticket, "resolved") : ticket);
  tickets = demoApplyProviderEvent(tickets, simulatedProvider.message("whatsapp", "1", "route-next", "message.received"));
  assert.equal(tickets[0].agent, 0);
});
