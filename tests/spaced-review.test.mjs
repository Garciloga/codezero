import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reviewSchedule, localDay } from "../lib/spaced-review.ts";

const at = (day, h = "18:00:00Z") => day + "T" + h;
const ev = (sample, outcome, day) => ({ sample, outcome, occurredAt: at(day) });

test("first review is due one day after passing", () => {
  const [i] = reviewSchedule([ev("sql-filter", "passed", "2026-10-01")], at("2026-10-02"));
  assert.equal(i.dueDay, "2026-10-02"); assert.equal(i.status, "due"); assert.equal(i.intervalDays, 1);
});

test("on-time reviews advance 1 → 3 → 7 → 14, then maintenance every 14", () => {
  const e = [ev("handoff", "passed", "2026-10-01"), ev("handoff", "reviewed", "2026-10-02"), ev("handoff", "reviewed", "2026-10-05"), ev("handoff", "reviewed", "2026-10-12"), ev("handoff", "reviewed", "2026-10-26")];
  const [i] = reviewSchedule(e, at("2026-10-27"));
  assert.equal(i.stage, 4); assert.equal(i.dueDay, "2026-11-09"); assert.match(i.reason, /Mantenimiento/);
});

test("reviewing early does not advance the stage", () => {
  const e = [ev("handoff", "passed", "2026-10-01"), ev("handoff", "reviewed", "2026-10-02"), ev("handoff", "reviewed", "2026-10-03")];
  const [i] = reviewSchedule(e, at("2026-10-03"));
  assert.equal(i.stage, 1); assert.equal(i.dueDay, "2026-10-05"); assert.equal(i.status, "upcoming");
});

test("no passed event, no schedule; bad dates are ignored", () => {
  assert.deepEqual(reviewSchedule([ev("api-11", "reviewed", "2026-10-01"), { sample: "x", outcome: "passed", occurredAt: "nope" }], at("2026-10-02")), []);
});

test("days follow Mexico City, not UTC", () => {
  assert.equal(localDay("2026-10-02T03:00:00Z"), "2026-10-01");
});

test("page reads only own events via RLS and hides the schedule on error", () => {
  const page = readFileSync("app/practice/page.tsx", "utf8");
  assert.match(page, /from\("practice_review_events"\)/);
  assert.match(page, /\.eq\("user_id",session\.user\.id\)/);
  assert.match(page, /reviews&&!reviews\.error/);
  assert.doesNotMatch(page, /createAdminSupabase/);
});
