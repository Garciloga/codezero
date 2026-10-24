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


test("editor rejects malformed durations rather than silently changing minutes", () => {
 for (const minutes of ["10minutes", "1.5", "1e2", "+10", "10 |", ""]) {
  assert.equal(modulesFromForm(["Arranque"], [`## Lección | ${minutes}\n${lesson.body}`]), null, minutes);
 }
 assert.equal(parseCourseContent({...course, modules:modulesFromForm(["Arranque"], [`## Lección | 241\n${lesson.body}`])}),null);
});

test("editor never drops unheaded text, partially filled modules or unpaired fields", () => {
 assert.equal(modulesFromForm(["Arranque"], ["Texto que no debe desaparecer\n"+moduleToForm(course.modules[0])]), null);
 assert.equal(modulesFromForm(["Arranque"], ["Texto sin encabezado"]), null);
 assert.equal(modulesFromForm(["Arranque"], [""]), null);
 assert.equal(modulesFromForm(["Arranque"], []), null);
 assert.equal(modulesFromForm([], [moduleToForm(course.modules[0])]), null);
 assert.equal(modulesFromForm([""], ["Texto que no debe desaparecer"]), null);
 assert.equal(parseCourseContent({...course,modules:modulesFromForm([""],[moduleToForm(course.modules[0])])}), null);
 assert.deepEqual(modulesFromForm([""], ["  \n"]), []);
});

test("course form round-trip preserves pipe titles and heading-like body lines", () => {
 const complex={...course,modules:[{title:"Módulo con contenido",lessons:[
  {...lesson,title:"Pregunta | respuesta",body:"Contenido antes del encabezado.\n## Este es contenido, no otra lección\n\\## Una línea escapada también se conserva."},
  {...lesson,title:"Segunda lección"}
 ]}]};
 const encoded=moduleToForm(complex.modules[0]);
 const decoded=modulesFromForm([complex.modules[0].title],[encoded]);
 assert.deepEqual(parseCourseContent({...complex,modules:decoded}),complex);
 assert.equal(courseHash(parseCourseContent({...complex,modules:decoded})),courseHash(complex));
 assert.deepEqual(parseCourseContent({...course, modules:modulesFromForm(["Arranque"],[moduleToForm(course.modules[0]).replace(/\n/g,"\r\n")])}),course);
});
