import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { competencyMatrix, isValidated, matrixCsv } from "../lib/validated-evidence.ts";

const A = "a", now = new Date("2026-11-10T12:00:00Z");
const ev = (id, source, score, extra = {}) => ({ id, user_id: A, organization_id: "o", activity_key: "act-" + id, independent_key: "k" + id, kind: "deliverable",
  competency_scores: { communication: score }, assistance: "independent", review_source: source, observed_at: "2026-11-0" + id + "T10:00:00Z", critical_errors: [], reviewed_by: source === "manager" ? "m" : null, ...extra });

test("official level needs human review; self practice only raises provisional", () => {
  const self = [ev(1, "self", 3), ev(2, "self", 3), ev(3, "self", 3)];
  const [row] = competencyMatrix([{ user_id: A, name: "Ana" }], self, new Map(), new Map(), now).filter(r => r.key === "communication");
  assert.equal(row.people[0].level < 3, true);
  assert.equal(row.people[0].provisional, 3);
  assert.equal(row.provisionalAhead, 1);
  assert.deepEqual(row.people[0].validated, []);
  const human = [...self, ev(4, "manager", 3)];
  const [r2] = competencyMatrix([{ user_id: A, name: "Ana" }], human, new Map([["act-4", "Plan de onboarding"]]), new Map([["m", "Mario"]]), now).filter(r => r.key === "communication");
  assert.equal(r2.people[0].level, 3);
  assert.deepEqual(r2.people[0].validated.map(v => [v.activity, v.reviewer, v.score]), [["Plan de onboarding", "Mario", 3]]);
  assert.equal(r2.byLevel[3], 1);
});

test("evidence with critical errors is never validated", () => {
  assert.equal(isValidated(ev(5, "manager", 4, { critical_errors: ["x"] })), false);
  assert.equal(isValidated(ev(6, "admin", 2)), true);
});

test("CSV neutralizes formula injection and quotes separators", () => {
  const rows = [{ key: "communication", name: "Comunicación", byLevel: [0, 0, 0, 1, 0], provisionalAhead: 0,
    people: [{ user_id: A, name: "=HYPERLINK(\"x\")", level: 3, provisional: 3, validated: [{ id: "1", activity: "Plan, v2", kind: "deliverable", score: 3, reviewer: "Mario", observed_at: "2026-11-04T10:00:00Z" }] }] }];
  const csv = matrixCsv(rows).split("\n");
  assert.match(csv[1], /^Comunicación,"'=HYPERLINK\(""x""\)",3,/);
  assert.match(csv[1], /"Plan, v2"/);
});

test("data is read with the actor's RLS view and the export is manager-only", () => {
  const server = readFileSync("lib/validated-evidence-server.ts", "utf8");
  assert.match(server, /organizationView\(org,MANAGERS\)/);
  assert.match(server, /d\.supabase\.from\('learning_evidence_history'\)/);
  assert.doesNotMatch(server, /createAdminSupabase/);
  const route = readFileSync("app/teams/[organizationId]/evidence/export/route.ts", "utf8");
  assert.match(route, /'Cache-Control':'private, no-store'/);
});
