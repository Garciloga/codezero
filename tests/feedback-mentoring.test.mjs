import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { groupResults, hiddenGroups, pairState, parseFeedbackStart } from "../lib/feedback-mentoring.ts";

const sql = readFileSync("supabase/migrations/20261024160000_feedback_and_mentoring.sql", "utf8");
const U = i => `${i}f1b2c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d`;

test("start validation: 360 needs 3 to 12 colleagues; 180 ignores them", () => {
  assert.equal(parseFeedbackStart({ kind: "360", focus: "Cómo comunico avances", days: "14", reviewers: [U(1), U(2)] }), null);
  assert.equal(parseFeedbackStart({ kind: "360", focus: "Cómo comunico avances", days: "14", reviewers: [U(1), U(2), U(3)] }).reviewers.length, 3);
  assert.deepEqual(parseFeedbackStart({ kind: "180", focus: "Cómo comunico avances", days: "14", reviewers: [U(1)] }).reviewers, []);
  assert.equal(parseFeedbackStart({ kind: "180", focus: "Cómo comunico", days: "3", reviewers: [] }), null);
});

test("hidden groups are reported, never shown", () => {
  const rows = [{ relation: "manager", author_visible: true, strengths: "x".repeat(10), improve: "y".repeat(10), example: null }];
  assert.deepEqual(hiddenGroups([{ relation: "peer", submitted: true }, { relation: "peer", submitted: true }, { relation: "manager", submitted: true }], rows), ["peer"]);
  assert.deepEqual(groupResults(rows).map(g => g.relation), ["manager"]);
});

test("mentoring needs both to accept", () => {
  const p = { id: "p", mentor_id: "a", mentee_id: "b", goal: "g", mentor_accepted_at: "t", mentee_accepted_at: null, ended_at: null };
  assert.equal(pairState(p, "a"), "waiting_other"); assert.equal(pairState(p, "b"), "waiting_me");
  assert.equal(pairState({ ...p, mentee_accepted_at: "t" }, "a"), "active");
});

test("privacy is enforced in SQL", () => {
  assert.match(sql, /revoke all on public\.feedback_requests,public\.feedback_reviewers,public\.mentoring_pairs from public,anon,authenticated/);
  assert.doesNotMatch(sql, /grant [^;]*on public\.feedback_[^;]* to authenticated/);
  assert.match(sql, /if not \(p_actor=q\.subject_id or \(q\.share_with_manager and p_actor=boss\)\) then raise exception 'FORBIDDEN'/);
  assert.match(sql, /g\.relation=f\.relation and g\.submitted_at is not null\)>=3/);
  assert.match(sql, /case when f\.relation in\('self','manager'\) then f\.reviewer_id else null end/);
  assert.match(sql, /order by f\.relation,random\(\)/);
  assert.match(sql, /insert into public\.feedback_requests\(organization_id,subject_id,[^)]*\) values\(p_org,p_actor,/);
  assert.match(sql, /codezero_private\.colleagues\(p_org,p_actor\) c where c\.user_id=x/);
  assert.doesNotMatch(sql.replace(/--[^\n]*/g, ""), /score|rating|puntaje/i);
});

test("route never takes identity from the form", () => {
  const route = readFileSync("app/api/teams/feedback/route.ts", "utf8");
  assert.match(route, /actor=session\.user\.id/);
  assert.doesNotMatch(route, /form\.get\('(subject|reviewer_id|actor)/);
});
