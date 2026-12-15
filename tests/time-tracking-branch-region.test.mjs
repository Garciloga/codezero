import test from "node:test";
import assert from "node:assert/strict";
import { normalizeBranchRegion } from "../lib/time-tracking/branch-region.ts";
test("branch regions accept optional input, normalized codes and CDMX aliases", () => {
  for (const value of ["MX-CMX", "mx-cmx", " mx – cmx ", "MX CMX", "CDMX", "mx-cdmx", "Ciudad de México", "Mexico City", "D.F."]) assert.equal(normalizeBranchRegion(value), "MX-CMX", value);
  for (const value of ["", "  "]) assert.equal(normalizeBranchRegion(value), null);
  assert.equal(normalizeBranchRegion("México"), "MX");
  assert.equal(normalizeBranchRegion("us-ca"), "US-CA");
  assert.equal(normalizeBranchRegion("mx-jal"), "MX-JAL");
  assert.equal(normalizeBranchRegion("unknown location"), undefined);
  assert.equal(normalizeBranchRegion("MX-TOOLONG"), undefined);
});
