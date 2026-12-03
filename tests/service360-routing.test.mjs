import assert from "node:assert/strict";
import test from "node:test";
import { parseRoutingAgent, parseSkillCodes } from "../lib/service360/routing.ts";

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
