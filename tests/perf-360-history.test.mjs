import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { historyTrends } from "../lib/perf/history.ts";

test("orders cycles oldest to newest and computes change between the last two known levels", () => {
  const { cycles, trends } = historyTrends([
    { cycle_id: "b", cycle_name: "2026-2", ends_on: "2026-12-31", competency_key: "data", current_level: "3.50" },
    { cycle_id: "a", cycle_name: "2026-1", ends_on: "2026-06-30", competency_key: "data", current_level: 2.75 },
    { cycle_id: "a", cycle_name: "2026-1", ends_on: "2026-06-30", competency_key: "planning", current_level: 3 },
  ]);
  assert.deepEqual(cycles.map(c => c.id), ["a", "b"]);
  assert.equal(trends.find(t => t.competency === "data").change, 0.75);
  const planning = trends.find(t => t.competency === "planning");
  assert.equal(planning.change, null);
  assert.deepEqual(planning.points.map(p => p.level), [3, null]);
});

test("history SQL reuses perf_skills_gap and only reads closed 360 cycles", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261119200000_perf_360_history.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("public.perf_skills_gap(c.id, p_subject)"));
  assert.ok(sql.includes("pc.review_mode = '360' and pc.state = 'closed'"));
});
