import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evidenceFromHistory, parsePlanForm, planProgress } from "../lib/training-plans.ts";

const sql = readFileSync("supabase/migrations/20261024130000_training_plans.sql", "utf8");
const A = "3f1b2c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d", B = "4f1b2c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";
const now = Date.parse("2026-11-10T12:00:00Z");

test("progress per person: done, overdue, not started", () => {
  const assignments = [
    { user_id: A, activity_key: "route_unit:1", due_at: "2026-11-01T05:59:59Z" },
    { user_id: A, activity_key: "route_unit:2", due_at: "2026-11-01T05:59:59Z" },
    { user_id: B, activity_key: "route_unit:1", due_at: "2026-12-01T05:59:59Z" },
    { user_id: B, activity_key: "route_unit:2", due_at: "2026-12-01T05:59:59Z" },
  ];
  const r = planProgress([A, B], [1, 2], assignments, [{ user_id: A, activity_key: "route_unit:1", completed: true }], now);
  assert.deepEqual(r.people.map(p => [p.done, p.overdue, p.status]), [[1, 1, "overdue"], [0, 0, "not_started"]]);
  assert.equal(r.percent, 25); assert.equal(r.overduePeople, 1);
  const all = planProgress([A], [1], assignments, [{ user_id: A, activity_key: "route_unit:1", completed: true }], now);
  assert.equal(all.people[0].status, "done"); assert.equal(all.completedPeople, 1);
});

test("only manager/admin reviewed history counts, mapped to the assignment key", () => {
  const ev = evidenceFromHistory([{ user_id: A, activity_key: "common-communication", review_source: "manager" }, { user_id: A, activity_key: "common-communication", review_source: "self" }], [{ id: 7, content_key: "common-communication" }]);
  assert.deepEqual(ev, [{ user_id: A, activity_key: "route_unit:7", completed: true }]);
});

test("form parsing dedupes and rejects bad input", () => {
  const ok = parsePlanForm({ name: "Plan Q4", objective: "Preparar al equipo nuevo", owner: A, due: "2026-12-15", activities: ["3", "3", "5"], targets: [B, B] });
  assert.deepEqual(ok.activities, [3, 5]); assert.deepEqual(ok.targets, [B]);
  assert.equal(parsePlanForm({ ...ok, owner: "x", activities: ["1"], targets: [] }), null);
  assert.equal(parsePlanForm({ name: "Plan", objective: "Objetivo válido", owner: A, due: "2026-12-15", activities: [], targets: [] }), null);
});

test("SQL authorizes every person, is idempotent and never deletes assignments", () => {
  assert.match(sql, /v\.can_manage\) then raise exception 'FORBIDDEN_TARGET'/);
  assert.equal((sql.match(/FORBIDDEN_TARGET/g) ?? []).length >= 2, true); // save and activation
  assert.match(sql, /on conflict\(organization_id,user_id,activity_key\) do update set due_at=least/);
  assert.match(sql, /at time zone 'America\/Mexico_City'/);
  assert.doesNotMatch(sql, /delete from public\.learning_assignments/);
  assert.match(sql, /revoke all on public\.training_plans,public\.training_plan_items,public\.training_plan_targets from public,anon,authenticated/);
  assert.match(sql, /add column if not exists training_plan_id/);
});

test("pages read people through the actor's RLS view", () => {
  const ctx = readFileSync("lib/training-plans-server.ts", "utf8");
  assert.match(ctx, /organizationView\(org,MANAGERS\)/);
  const detail = readFileSync("app/teams/[organizationId]/plans/[planId]/page.tsx", "utf8");
  assert.match(detail, /filter\(id=>visible\.has\(id\)\)/);
  assert.match(detail, /c\.supabase\.from\('learning_assignments'\)/);
});
