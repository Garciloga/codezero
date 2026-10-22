import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PRACTICE_REVIEW_SAMPLES, validPracticeReview } from "../lib/practice-review.ts";
import { PRACTICE_ACTIVITIES, API_LABS } from "../lib/practice-learning.ts";

const sql = readFileSync("supabase/migrations/20261024090000_practice_review_events.sql", "utf8");
const id = "3f1b2c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";

test("sample list matches the practice catalog and the database check", () => {
  const catalog = [...PRACTICE_ACTIVITIES.map(a => a.id), ...API_LABS.map(a => a.id)].sort();
  assert.deepEqual([...PRACTICE_REVIEW_SAMPLES].sort(), catalog);
  for (const s of PRACTICE_REVIEW_SAMPLES) assert.match(sql, new RegExp("'" + s + "'"));
});

test("payload validation is strict", () => {
  assert.equal(validPracticeReview({ sample: "sql-filter", outcome: "passed", requestId: id }), true);
  assert.equal(validPracticeReview({ sample: "sql-filter", outcome: "passed", requestId: "x" }), false);
  assert.equal(validPracticeReview({ sample: "otro", outcome: "passed", requestId: id }), false);
  assert.equal(validPracticeReview({ sample: "sql-filter", outcome: "passed", requestId: id, user_id: id }), false);
});

test("migration is additive, idempotent, private and has retention", () => {
  assert.doesNotMatch(sql, /\b(drop|alter table public\.(?!practice_review_events))\b/i);
  assert.match(sql, /unique\(user_id,request_id\)/);
  assert.match(sql, /on conflict\(user_id,request_id\) do nothing/);
  assert.match(sql, /REQUEST_REUSED/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /actor uuid:=auth\.uid\(\)/);
  assert.doesNotMatch(sql, /p_user/);
  assert.match(sql, /interval '400 days'/);
  assert.match(sql, /revoke all on function public\.purge_practice_review_events\(\) from public,anon,authenticated/);
});

test("route and client never send identity and never block practice", () => {
  const route = readFileSync("app/api/practice-review/route.ts", "utf8");
  assert.match(route, /trustedWorkspaceMutation/);
  assert.match(route, /validPracticeReview\(body\)/);
  const client = readFileSync("app/components/practice-learning-preview.tsx", "utf8");
  assert.match(client, /\/api\/practice-review/);
  assert.match(client, /\.catch\(\(\) => \{\}\)/);
});
