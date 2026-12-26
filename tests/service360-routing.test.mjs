import assert from "node:assert/strict";
import test from "node:test";
import { parseRoutingAgent, parseSkillCodes, summarizeRoutingCapacity } from "../lib/service360/routing.ts";

test("distinguishes retaining a window, pausing and setting finite availability", () => {
  assert.deepEqual(parseRoutingAgent("1", ""), { capacity: 1, hours: null });
  assert.deepEqual(parseRoutingAgent("12", "0"), { capacity: 12, hours: 0 });
  assert.deepEqual(parseRoutingAgent("100", "8"), { capacity: 100, hours: 8 });
});

test("rejects noncanonical capacities and unsupported windows", () => {
  for (const pair of [["1", "3"], ["25", null], ["00", "2"], ["101", "2"], ["2.5", "4"], [0, "0"], [" 1", "2"]]) {
    assert.equal(parseRoutingAgent(...pair), null);
  }
});


test("normalizes and deduplicates comma-separated skill codes", () => {
  assert.deepEqual(parseSkillCodes("Billing, refund_L2, Billing"), ["billing", "refund_l2"]);
  assert.deepEqual(parseSkillCodes("  "), []);
  for (const value of [null, "bad skill", "billing,", "a,,b", "équipe", "x".repeat(33), Array(13).fill("x").join(",")]) {
    assert.equal(parseSkillCodes(value), null);
  }
});

test("workload excludes expired windows and clamps an overloaded agent’s capacity to zero", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");
  const availableUntil = "2026-12-03T13:00:00Z";
  const agents = [
    { availableUntil, maxActive: 4, active: 1 },
    { availableUntil, maxActive: 2, active: 3 },
    { availableUntil: "2026-12-03T12:00:00Z", maxActive: 9, active: 0 },
    { availableUntil, maxActive: null, active: 0 },
    { availableUntil: null, maxActive: 10, active: 0 },
  ];
  assert.deepEqual(summarizeRoutingCapacity(agents, now), { availableAgents: 2, freeSlots: 3 });
  assert.deepEqual(summarizeRoutingCapacity([], now), { availableAgents: 0, freeSlots: 0 });
});

test("workload uses workforce availability without falling back to a manual window", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");
  const agents = [
    { available: true, availableUntil: null, maxActive: 4, active: 1 },
    { available: false, availableUntil: "2026-12-03T13:00:00Z", maxActive: 6, active: 0 },
    { available: true, availableUntil: null, maxActive: null, active: 0 },
  ];
  assert.deepEqual(summarizeRoutingCapacity(agents, now), { availableAgents: 1, freeSlots: 3 });
});
