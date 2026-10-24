import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MODULES, planAllows, itemFieldsFromForm, parseLaunchTasks, launchTasksToText, launchReadiness, parseRubric, scoreRubric, pulseQueue, studyStreak,
  sessionIcs, collapseQueue, offlineStatus, buildTree, searchItems, safeHttps, errorCode, ecosystemEnabled } from "../lib/eco/ecosystem.ts";
import { STARTER_CONTENT, AI_READINESS, LANGUAGE_PRO } from "../lib/eco/starter-content.ts";

const sql = readFileSync("supabase/migrations/20261026090000_learning_ecosystem_360.sql", "utf8");
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const form = o => k => o[k];

test("registry covers exactly the ten Prompt 1 modules, mirrors SQL kinds and plan gates", () => {
  assert.deepEqual(MODULES.map(m => m.number).sort((a, b) => a - b), [1, 6, 8, 9, 11, 12, 15, 26, 27, 28]);
  for (const m of MODULES) {
    assert.match(sql, new RegExp(`'${m.key}'`));
    for (const k of m.kinds) assert.match(sql, new RegExp(`module_key='${m.key}' and kind(=| in\\()[^)]*'${k}'`));
    for (const l of ["es", "en", "pt", "fr"]) assert.ok(m.name[l]);
  }
  assert.equal(planAllows("pro", "partner"), false);
  assert.equal(planAllows("enterprise", "partner"), true);
  assert.equal(planAllows("starter", "pulse"), true);
  assert.equal(planAllows(undefined, "pulse"), false);
  assert.match(sql, /p_module='partner' then 'enterprise'/);
  assert.equal(ecosystemEnabled({ GARCILOGA_ECOSYSTEM: "1" }), true);
  assert.equal(ecosystemEnabled({}), false);
});

test("item form validation rejects unsafe links, unknown kinds and incomplete sessions", () => {
  assert.equal(itemFieldsFromForm("studio", "session", form({ title: "Curso" })), null);
  assert.equal(itemFieldsFromForm("studio", "course", form({ title: "ab" })), null);
  assert.equal(itemFieldsFromForm("live", "session", form({ title: "Taller", starts_at: "2026-11-01T10:00", duration_minutes: "60", meeting_url: "javascript:alert(1)" })), null);
  assert.equal(itemFieldsFromForm("live", "session", form({ title: "Taller", duration_minutes: "60" })), null);
  const ok = itemFieldsFromForm("live", "session", form({ title: "Taller", starts_at: "2026-11-01T10:00", duration_minutes: "60", capacity: "20", meeting_url: "https://meet.example.com/x", tags: "Soporte, soporte, x", prerequisites: `${id(1)},bad` }));
  assert.equal(ok.meeting_url, "https://meet.example.com/x");
  assert.deepEqual(ok.tags, ["soporte"]);
  assert.deepEqual(ok.prerequisites, [id(1)]);
  assert.equal(safeHttps("https://user:pw@evil.com"), null);
  assert.equal(safeHttps("http://plain.com"), null);
  const g = itemFieldsFromForm("guilds", "guild", form({ title: "Guild QA", visibility: "private", audience: "hack" }));
  assert.equal(g.content.visibility, "private"); assert.equal(g.audience, "employees");
  assert.equal(errorCode("ERROR: SELF_APPROVAL"), "SELF_APPROVAL");
  assert.equal(errorCode("weird"), "SAVE_FAILED");
});

test("launch tasks parse, round-trip and reject forward dependencies or days past the phase", () => {
  const text = "30 | día 1 | manager | Accesos\n30 | día 5 | persona | Primer ticket [depende: 1]\n60 | día 45 | persona | Caso complejo";
  const t = parseLaunchTasks(text);
  assert.equal(t.length, 3); assert.equal(t[1].depends_on, 0); assert.equal(t[0].owner, "manager");
  assert.deepEqual(parseLaunchTasks(launchTasksToText(t)), t);
  assert.equal(parseLaunchTasks("30 | día 1 | persona | A [depende: 1]"), null);
  assert.equal(parseLaunchTasks("30 | día 40 | persona | Tarde"), null);
  const r = launchReadiness([{ phase: 30, status: "done", due_on: "2026-01-01" }, { phase: 30, status: "blocked", due_on: "2026-01-02" }, { phase: 60, status: "pending", due_on: "2099-01-01" }], "2026-06-01");
  assert.deepEqual([r.percent, r.phase30, r.phase60, r.phase90, r.overdue, r.blocked, r.level], [33, 50, 0, null, 1, 1, "atención"]);
});

test("rubrics are explicit and scored by people within bounds", () => {
  const rub = parseRubric("Claridad | 3 | Se entiende\nTono | 20 | Adecuado\nx");
  assert.equal(rub.length, 2); assert.equal(rub[1].max, 10);
  assert.deepEqual(scoreRubric(rub, [3, 7]), { got: 10, max: 13, percent: 76.9, band: "competente" });
  assert.equal(scoreRubric(rub, [4, 1]), null);
  assert.equal(scoreRubric(rub, [1]), null);
});

test("pulse queue puts overdue reviews first and respects the daily goal; streak counts consecutive days", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  const q = pulseQueue(items, [{ item_id: "b", due_on: "2026-01-02" }, { item_id: "c", due_on: "2026-01-01" }, { item_id: "d", due_on: "2099-01-01" }], 2, "2026-01-05");
  assert.deepEqual(q.next.map(i => i.id), ["c", "b"]); assert.equal(q.due, 2); assert.equal(q.fresh, 1);
  assert.equal(studyStreak(["2026-01-05", "2026-01-04", "2026-01-02"], "2026-01-05"), 2);
  assert.equal(studyStreak(["2026-01-04", "2026-01-03"], "2026-01-05"), 2);
  assert.equal(studyStreak([], "2026-01-05"), 0);
});

test("ICS invitation is RFC 5545 shaped, escaped and never carries the meeting link", () => {
  const ics = sessionIcs({ id: id(9), title: "Taller; ventas, Q4", summary: "Línea 1\nLínea 2", starts_at: "2026-11-01T16:00:00.000Z", duration_minutes: 90, url: "https://app.example.com/teams/x/eco/live/y" }, new Date("2026-10-24T00:00:00Z"));
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/); assert.match(ics, /DTSTART:20261101T160000Z/); assert.match(ics, /DTEND:20261101T173000Z/);
  assert.match(ics, /SUMMARY:Taller\\; ventas\\, Q4/); assert.match(ics, /Línea 1\\nLínea 2/);
  assert.ok(ics.split("\r\n").every(l => l.length <= 75));
  assert.ok(!ics.includes("meet."));
});

test("offline queue collapses conflicts without duplicating progress; grants expire, revoke and go stale", () => {
  const ops = [
    { op_id: id(1), item_id: id(50), status: "in_progress", score: 90, answers: {}, recorded_at: "2026-01-01" },
    { op_id: id(2), item_id: id(50), status: "completed", score: 60, answers: {}, recorded_at: "2026-01-02" },
    { op_id: id(3), item_id: id(51), status: "in_progress", score: null, answers: {}, recorded_at: "2026-01-01" },
    { op_id: "bad", item_id: id(52), status: "completed", score: 1, answers: {}, recorded_at: "2026-01-01" },
  ];
  const c = collapseQueue(ops);
  assert.equal(c.length, 2); assert.equal(c.find(o => o.item_id === id(50)).op_id, id(2));
  const now = Date.parse("2026-06-01");
  assert.equal(offlineStatus(null, 1, now), "sin_descarga");
  assert.equal(offlineStatus({ item_id: "x", version: 1, expires_at: "2026-07-01", revoked_at: null }, 1, now), "vigente");
  assert.equal(offlineStatus({ item_id: "x", version: 1, expires_at: "2026-07-01", revoked_at: null }, 2, now), "desactualizada");
  assert.equal(offlineStatus({ item_id: "x", version: 1, expires_at: "2026-05-01", revoked_at: null }, 1, now), "caducada");
  assert.equal(offlineStatus({ item_id: "x", version: 1, expires_at: "2026-07-01", revoked_at: "2026-05-30" }, 1, now), "revocada");
  assert.match(sql, /SERVER_VALIDATION_REQUIRED/);
});

test("tree and search helpers", () => {
  const rows = [{ id: "a", parent_id: null, title: "Academia", summary: "", tags: [] }, { id: "b", parent_id: "a", title: "Curso de atención", summary: "", tags: ["soporte"] }, { id: "c", parent_id: "zz", title: "Huérfano", summary: "", tags: [] }];
  const t = buildTree(rows);
  assert.deepEqual(t.map(n => n.item.id), ["a", "c"]); assert.equal(t[0].children[0].item.id, "b");
  assert.deepEqual(searchItems(rows, "atencion").map(r => r.id), ["b"]);
  assert.deepEqual(searchItems(rows, "", "soporte").map(r => r.id), ["b"]);
});

test("starter content is real, reviewable and carries explicit rubrics for every role path and language", () => {
  assert.ok(AI_READINESS.length >= 5 && LANGUAGE_PRO.length >= 5);
  const roles = AI_READINESS.flatMap(i => i.position_keys);
  for (const r of ["support", "customer_success", "project_manager", "operations", "manager"]) assert.ok(roles.includes(r), r);
  assert.deepEqual([...new Set(LANGUAGE_PRO.map(i => i.language))].sort(), ["en", "es", "fr", "pt"]);
  for (const i of STARTER_CONTENT) {
    assert.ok(i.body.length > 300, i.title); assert.ok(i.rubric.length >= 3, i.title);
    assert.ok(!/lorem|placeholder|TODO/i.test(i.body), i.title);
    assert.ok(itemFieldsFromForm(i.module, i.kind, form({ title: i.title, body: i.body })), i.title);
  }
});

test("SQL keeps writes behind service_role functions and RLS on every eco table", () => {
  const tables = [...sql.matchAll(/create table public\.(eco_[a-z_]+)/g)].map(m => m[1]);
  assert.ok(tables.length >= 15);
  for (const t of tables) assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
  assert.doesNotMatch(sql, /grant (insert|update|delete|all)[^;]*to authenticated/);
  assert.match(sql, /eco_can_view\(p_item uuid,p_user uuid\) returns boolean language plpgsql stable security definer set search_path=''/);
});

test("offline vault encrypts at rest, binds copies to the organization and fails closed", async () => {
  const { newVaultKey, sealVault, openVault } = await import("../lib/eco/offline-vault.ts");
  const key = await newVaultKey();
  const state = { packages: [{ id: "x", title: "Procedimiento secreto de reembolsos" }], queue: [], synced_at: null };
  const sealed = await sealVault(key, "org-a", state);
  assert.ok(!sealed.includes("secreto"));
  assert.deepEqual(await openVault(key, "org-a", sealed), state);
  assert.deepEqual((await openVault(key, "org-b", sealed)).packages, []);
  assert.deepEqual((await openVault(await newVaultKey(), "org-a", sealed)).packages, []);
  assert.deepEqual((await openVault(key, "org-a", "{bad")).packages, []);
  assert.notEqual(await sealVault(key, "org-a", state), sealed);
});

test("language level and AI recommendations are explicit, orientative and need human-graded evidence", async () => {
  const { languageLevel, aiRecommendation } = await import("../lib/eco/ecosystem.ts");
  assert.equal(languageLevel([90, 95]), null);
  assert.deepEqual(languageLevel([40, 80, 80, 76]), { average: 69, samples: 4, level: "B1" });
  assert.equal(languageLevel([95, 92, 91]).level, "C1");
  const items = [{ id: "g", kind: "path", position_keys: [] }, { id: "s", kind: "path", position_keys: ["support"] }, { id: "d", kind: "diagnostic", position_keys: [] }];
  assert.equal(aiRecommendation(items, "support", null).path.id, "s");
  assert.equal(aiRecommendation(items, "support", null).stage, "diagnóstico pendiente");
  assert.equal(aiRecommendation(items, "sales", 85).path.id, "g");
  assert.equal(aiRecommendation(items, "sales", 30).cases, false);
});

test("uploads are typed by bytes and active PDFs are rejected", async () => {
  const { sniffAsset, pdfIsSafe, assetName } = await import("../lib/eco/assets.ts");
  const b = s => new TextEncoder().encode(s);
  assert.equal(sniffAsset(b("%PDF-1.7\n")), "pdf");
  assert.equal(sniffAsset(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image");
  assert.equal(sniffAsset(b("RIFF....WEBPVP8 ")), "image");
  assert.equal(sniffAsset(b("<html><script>")), null);
  assert.equal(pdfIsSafe(b("%PDF-1.7\n1 0 obj<</Type/Catalog>>endobj\n%%EOF")), true);
  assert.equal(pdfIsSafe(b("%PDF-1.7\n<</OpenAction<</S/JavaScript/JS(app.alert(1))>>>>\n%%EOF")), false);
  assert.equal(pdfIsSafe(b("%PDF-1.7\n<</S/J#61vaScript>>\n%%EOF")), false);
  assert.equal(pdfIsSafe(b("%PDF-1.7 truncated")), false);
  assert.equal(assetName("../../etc/pa<ss>wd.pdf"), "....etcpasswd.pdf");
});

test("rich text parses into safe blocks without raw HTML or unsafe links", async () => {
  const { parseRich } = await import("../lib/eco/rich-text.ts");
  const a = "00000000-0000-4000-8000-000000000001";
  const b = parseRich(`## Paso 1\nHola **mundo** y _calma_ con [guía](https://x.example.com/a)\n\n- uno\n- dos\n1. primero\n> Nota\n![Diagrama](asset:${a})\n[mal](javascript:alert(1)) <script>x</script>`);
  assert.deepEqual(b.map(x => x.t), ["h2", "p", "ul", "ol", "quote", "img", "p"]);
  assert.deepEqual(b[1].c.map(x => x.t), ["text", "b", "text", "i", "text", "a"]);
  assert.equal(b[2].items.length, 2); assert.equal(b[5].asset, a);
  assert.ok(b[6].c.every(x => x.t === "text"));
  assert.match(b[6].c[0].v, /<script>/);
});

test("guild thread search matches posts and replies, accent-insensitive", async () => {
  const { searchThreads } = await import("../lib/eco/ecosystem.ts");
  const posts = [{ id: "a", parent_id: null, title: "Métricas de soporte", body: "¿Cuáles usan?" }, { id: "b", parent_id: "a", body: "Usamos CSAT y tiempo de respuesta" }, { id: "c", parent_id: null, title: "Onboarding", body: "Plantilla 30/60/90" }];
  assert.deepEqual([...searchThreads(posts, "metricas csat")], ["a"]);
  assert.deepEqual([...searchThreads(posts, "plantilla")], ["c"]);
  assert.deepEqual([...searchThreads(posts, "")].sort(), ["a", "c"]);
  assert.equal(searchThreads(posts, "inexistente").size, 0);
});

test("knowledge categories are bounded hierarchical paths with counted tree navigation", async () => {
  const { categoryPath, categoryTree, inCategory, itemFieldsFromForm } = await import("../lib/eco/ecosystem.ts");
  assert.equal(categoryPath(" Finanzas / Reembolsos/ Excepciones "), "Finanzas / Reembolsos / Excepciones");
  assert.equal(categoryPath("a/b"), null); assert.equal(categoryPath("Uno/Dos/Tres/Cuatro/Cinco"), null); assert.equal(categoryPath(""), null);
  const t = categoryTree(["Finanzas / Reembolsos", "Finanzas", "Soporte / SLA", null]);
  assert.deepEqual(t.map(x => [x.path, x.depth, x.count]), [["Finanzas", 0, 2], ["Finanzas / Reembolsos", 1, 1], ["Soporte", 0, 1], ["Soporte / SLA", 1, 1]]);
  assert.equal(inCategory("Finanzas / Reembolsos", "Finanzas"), true); assert.equal(inCategory("Finanzas2", "Finanzas"), false);
  const k = itemFieldsFromForm("knowledge", "article", n => ({ title: "Política", category: "Finanzas/Reembolsos", playbook_ids: "00000000-0000-4000-8000-000000000001,x" })[n]);
  assert.equal(k.content.category, "Finanzas / Reembolsos"); assert.deepEqual(k.content.playbook_ids, ["00000000-0000-4000-8000-000000000001"]);
  const st = itemFieldsFromForm("studio", "lesson", n => ({ title: "Lección", activity_keys: "cs_case_1, BAD KEY, cs_case_1" })[n]);
  assert.deepEqual(st.content.activity_keys, ["cs_case_1"]);
});
