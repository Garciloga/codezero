import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REVIEW_360_COMMERCIAL_STATUS, REVIEW_360_MIN_EVALUATED, REVIEW_360_CYCLE_PACKAGES, quote360GroupCycle } from "../lib/commercial-360-cycle-proposal.mjs";

test("360 pricing stays a draft and uses only whole group cycles starting at 12", () => {
  assert.equal(REVIEW_360_COMMERCIAL_STATUS, "draft_not_billable");
  assert.equal(REVIEW_360_MIN_EVALUATED, 12);
  assert.deepEqual(REVIEW_360_CYCLE_PACKAGES.map(x => x.capacity), [12, 21, 45, 100]);
  assert.equal(REVIEW_360_CYCLE_PACKAGES.length, 4);
  for (const n of [0, 1, 5, 11, -1, 12.5, NaN]) {
    assert.throws(() => quote360GroupCycle(n), /360_GROUP_MIN_12/);
  }
  assert.throws(() => quote360GroupCycle(101), /360_GROUP_OVER_100/);
  assert.throws(() => quote360GroupCycle(12, "individual"), /360_GROUP_VARIANT_UNKNOWN/);
});

test("360 participants select whole group tiers, not per-evaluator or per-person fees", () => {
  const boundaries = [[12,"team"],[13,"business"],[21,"business"],[22,"corporate"],[45,"corporate"],[46,"enterprise"],[100,"enterprise"]];
  for (const [count,key] of boundaries) {
    const quote = quote360GroupCycle(count);
    assert.equal(quote.packageKey, key);
    assert.equal(quote.perGroupCycle, true);
    assert.equal(quote.grantsEntitlements, false);
    assert.equal(quote.requiresOwnerApproval, true);
    assert.equal(quote.includesTax, false);
  }
});

test("commercial and product proposal documents agree on team size and price", () => {
  const commercial = readFileSync(new URL("../docs/commercial/GARCILOGA_360_PLANES_INTEGRALES_PROPUESTA_20261119.md", import.meta.url), "utf8");
  const product = readFileSync(new URL("../docs/product/people-intelligence-screening-background.md", import.meta.url), "utf8");
  const peso = value => "$" + (value / 100).toLocaleString("en-US", {maximumFractionDigits:0});
  for (const pkg of REVIEW_360_CYCLE_PACKAGES) {
    for (const text of [commercial, product]) {
      assert.ok(text.includes(pkg.name), pkg.name);
      assert.ok(text.includes(peso(pkg.selfServiceCents)), pkg.name+" self-service price");
      assert.ok(text.includes(peso(pkg.managedCents)), pkg.name+" managed price");
    }
  }
  for (const legacy of ["Team 5", "Business 15", "Corporate 30", "Enterprise 60"]) {
    assert.equal(commercial.includes(legacy), false, "stale commercial " + legacy);
    assert.equal(product.includes(legacy), false, "stale product " + legacy);
  }
});

import { REVIEW_360_INCLUDED_CYCLES_PER_YEAR, can360GroupCycleStart } from "../lib/commercial-360-cycle-proposal.mjs";
test("Growth includes 1 and Complete 2 group cycles; lower plans none", () => {
  assert.deepEqual({ ...REVIEW_360_INCLUDED_CYCLES_PER_YEAR }, { free: 0, core: 0, workforce: 0, growth: 1, complete: 2 });
});
test("360 start gate: 12 minimum, credit must cover the whole group, smallest fitting credit", () => {
  assert.equal(can360GroupCycleStart({ evaluatedWithSeat: 11, availableCreditCapacities: [100] }).reason, "360_GROUP_MIN_12");
  assert.equal(can360GroupCycleStart({ evaluatedWithSeat: 13, availableCreditCapacities: [12] }).reason, "360_GROUP_CREDIT_REQUIRED");
  assert.equal(can360GroupCycleStart({ evaluatedWithSeat: 101, availableCreditCapacities: [100] }).reason, "360_GROUP_OVER_100_REQUIRES_MULTIPLE_CYCLES");
  assert.deepEqual(can360GroupCycleStart({ evaluatedWithSeat: 13, availableCreditCapacities: [45, 21, 12] }), { allowed: true, reason: null, creditCapacity: 21 });
});
test("360 quota migration is enforced in DB and covered by a real SQL test", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261119120000_perf_360_group_cycle_quota.sql", import.meta.url), "utf8");
  for (const s of ["PERF360_GROUP_MIN_12", "PERF360_REQUIRES_GROUP_CYCLE_CREDIT", "PERF360_ROSTER_LOCKED", "perf_360_included_once_idx", "PERF360_SUBJECT_NOT_IN_GROUP"]) assert.ok(sql.includes(s), s);
  assert.ok(!/grant (insert|update|delete)[^;]*perf_360_cycle_credits/i.test(sql), "credits writable only by service role");
});
test("non-360 cycles cannot combine peer and direct_report reviews; UI no longer offers 360 as a checkbox", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261119130000_perf_review_kinds_by_mode.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("PERF_KIND_NOT_ALLOWED_FOR_MODE") && sql.includes("pg_advisory_xact_lock"));
  const form = readFileSync(new URL("../app/desempeno/cycle-form.tsx", import.meta.url), "utf8");
  assert.equal(form.includes("Permitir evaluación 360°"), false);
});
import { REVIEW_360_INCLUDED_BY_LIVE_BUNDLE } from "../lib/commercial-360-cycle-proposal.mjs";
test("only Complete (2) and People & Growth (1) live bundles include 360 cycles; SQL mirrors it, service role only", () => {
  assert.deepEqual({ ...REVIEW_360_INCLUDED_BY_LIVE_BUNDLE }, { complete: 2, people_growth: 1 });
  const sql = readFileSync(new URL("../supabase/migrations/20261119150000_perf_360_included_credit_issuance.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("when 'complete' then 'complete_included' when 'people_growth' then 'growth_included'"));
  assert.ok(!/grant execute on function public\.perf_360_issue_included_credits/i.test(sql));
});
test("paid-license trigger reconciles 360 credits without modifying payment functions and never blocks delivery", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261119190000_perf_360_credits_from_paid_licenses.sql", import.meta.url), "utf8");
  assert.ok(!/create or replace function public\.enterprise_live_(apply_paid_license|revoke_license)/i.test(sql));
  assert.ok(sql.includes("exception when others then null; -- never block license delivery"));
  assert.ok(sql.includes("_enterprise_complete_%") && sql.includes("_enterprise_people_growth_%"));
});
