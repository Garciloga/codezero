import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { availableActions, courseHash, modulesFromForm, moduleToForm, nextState, parseCourseContent } from "../lib/course-editorial.ts";

const sql = readFileSync("supabase/migrations/20261024110000_course_editorial.sql", "utf8");
const lesson = { title: "Primer contacto", body: "Saluda, confirma el objetivo y acuerda el siguiente paso.", minutes: 10 };
const course = { title: "Onboarding", summary: "Un curso corto para el primer mes con clientes nuevos.", audience: "Customer Success", modules: [{ title: "Arranque", lessons: [lesson] }] };

test("state machine matches the database transition", () => {
  assert.equal(nextState("draft", "submit"), "in_review");
  assert.equal(nextState("in_review", "approve"), "approved");
  assert.equal(nextState("in_review", "request_changes"), "changes_requested");
  assert.equal(nextState("changes_requested", "reopen"), "draft");
  assert.equal(nextState("approved", "publish"), "published");
  assert.equal(nextState("draft", "publish"), null);
  assert.equal(nextState("published", "submit"), null);
  for (const [from, to] of [["draft','changes_requested", "in_review"], ["in_review", "approved"], ["approved", "published"]]) assert.match(sql, new RegExp(from + "'\\) then '" + to + "'|'" + from + "' then '" + to + "'"));
});

test("four eyes: contributors never get approval actions", () => {
  const all = new Set(["academic.edit", "academic.approve"]);
  assert.deepEqual(availableActions("in_review", all, true), []);
  assert.deepEqual(availableActions("in_review", all, false).sort(), ["approve", "request_changes"]);
  assert.deepEqual(availableActions("approved", new Set(["academic.edit"]), false), []);
  assert.match(sql, /raise exception 'FOUR_EYES'/);
  assert.match(sql, /e\.action in\('create','save'\)/);
});

test("content is bounded, normalized and round-trips through the form", () => {
  assert.deepEqual(parseCourseContent(course), course);
  assert.equal(parseCourseContent({ ...course, extra: 1, modules: [] }), null);
  assert.equal(parseCourseContent({ ...course, modules: [{ title: "Arranque", lessons: [{ ...lesson, minutes: 0 }] }] }), null);
  const parsed = parseCourseContent({ ...course, modules: modulesFromForm(["Arranque", ""], [moduleToForm(course.modules[0]), ""]) });
  assert.deepEqual(parsed, course);
  assert.equal(courseHash(course), courseHash(JSON.parse(JSON.stringify(course))));
  assert.match(courseHash(course), /^[0-9a-f]{64}$/);
});

test("migration is additive, server-only, versioned and audited", () => {
  assert.doesNotMatch(sql, /drop table|delete from/i);
  assert.match(sql, /revoke all on public\.course_drafts,public\.course_draft_versions,public\.course_editorial_events from public,anon,authenticated/);
  assert.match(sql, /unique\(course_id,version\)/);
  assert.match(sql, /course_versions_one_published/);
  assert.match(sql, /STALE_STATE/); assert.match(sql, /STALE_CONTENT/);
  assert.match(sql, /'academic\.edit','academic\.approve'/);
  assert.match(sql, /set state='superseded'/);
});

test("routes check the permission each action needs and roles stay unchanged", () => {
  const route = readFileSync("app/api/internal/academic/courses/route.ts", "utf8");
  assert.match(route, /isTrustedBrowserRequest/);
  assert.match(route, /ACTION_PERMISSION\[action\]/);
  assert.match(route, /editorialSession\(needed\)/);
  const access = readFileSync("lib/course-editorial-access.ts", "utf8");
  assert.match(access, /GARCILOGA_COURSE_EDITOR==='1'/);
  assert.match(access, /supportSession\(\)/);
  const roles = readFileSync("lib/internal-access.ts", "utf8");
  assert.match(roles, /academic: \{label:'Academic quality',permissions:\['academic\.view'\]\}/);
});
