import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  DEFAULT_TASKS, AREAS, addDays, parseLastDay, buildTasks, canResolveTask, visibleTasks, progress, canCloseRun, isOverdue,
  sanitizeTitle, sanitizeNote, isArea, MAX_TASKS_PER_RUN,
} from "../lib/offboarding/policy.ts";

const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("fechas: sumar días no depende de la zona horaria y cruza mes y año", () => {
  assert.equal(addDays("2026-11-13", 0), "2026-11-13");
  assert.equal(addDays("2026-11-30", 1), "2026-12-01");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
  assert.equal(addDays("2028-03-01", -1), "2028-02-29");
});

test("último día: formato y calendario estrictos; de 30 días atrás a un año", () => {
  const today = "2026-11-13";
  assert.deepEqual(parseLastDay("2026-11-13", today), {ok: true, value: "2026-11-13"});
  assert.equal(parseLastDay("2026-10-14", today).ok, true);   // 30 días atrás
  assert.equal(parseLastDay("2026-10-13", today).ok, false);  // 31 días atrás
  assert.equal(parseLastDay("2027-11-13", today).ok, true);
  assert.equal(parseLastDay("2027-11-14", today).ok, false);
  assert.equal(parseLastDay("2026-02-30", today).ok, false);
  assert.equal(parseLastDay("13/11/2026", today).ok, false);
  assert.equal(parseLastDay(undefined, today).ok, false);
});

test("tareas sugeridas: cubren las cuatro áreas, títulos únicos y claves esenciales obligatorias", () => {
  assert.ok(DEFAULT_TASKS.length >= 12 && DEFAULT_TASKS.length <= MAX_TASKS_PER_RUN);
  for (const area of AREAS) assert.ok(DEFAULT_TASKS.some(t => t.area === area), "falta el área " + area);
  assert.equal(new Set(DEFAULT_TASKS.map(t => t.title)).size, DEFAULT_TASKS.length);
  for (const t of DEFAULT_TASKS) { assert.ok(sanitizeTitle(t.title)); assert.ok(t.description.length <= 500); }
  const required = title => DEFAULT_TASKS.find(t => t.title.includes(title))?.required;
  for (const key of ["Revocar accesos", "Entregar equipo de cómputo", "Calcular y revisar el finiquito", "Reasignar clientes"]) assert.equal(required(key), true, key);
  assert.equal(required("Entrevista de salida"), false);
});

test("tareas iniciales: fechas relativas al último día y nunca en el pasado", () => {
  const tasks = buildTasks("2026-11-20", "2026-11-13");
  assert.equal(tasks.length, DEFAULT_TASKS.length);
  const handoff = tasks.find(t => t.title.startsWith("Reunión de traspaso"));
  assert.equal(handoff.dueOn, "2026-11-13");                       // -7 días = hoy
  assert.equal(tasks.find(t => t.title.startsWith("Revocar accesos")).dueOn, "2026-11-20");
  assert.equal(tasks.find(t => t.title.startsWith("Registrar la baja")).dueOn, "2026-11-21");
  // Salida muy próxima: nada queda vencido de origen.
  for (const t of buildTasks("2026-11-14", "2026-11-13")) assert.ok(t.dueOn >= "2026-11-13");
  // Orden estable y creciente.
  assert.deepEqual(tasks.map(t => t.sortOrder), [...tasks.map(t => t.sortOrder)].sort((a, b) => a - b));
});

test("resolver tareas: gestión todo; la persona solo marca como hechas las suyas; nadie sin acceso", () => {
  for (const to of ["DONE", "SKIPPED", "PENDING"]) assert.equal(canResolveTask("MANAGE", "IT", to, "PENDING"), true);
  assert.equal(canResolveTask("SELF", "EMPLOYEE", "DONE", "PENDING"), true);
  assert.equal(canResolveTask("SELF", "EMPLOYEE", "SKIPPED", "PENDING"), false);   // no omite
  assert.equal(canResolveTask("SELF", "EMPLOYEE", "PENDING", "DONE"), false);      // no reabre
  assert.equal(canResolveTask("SELF", "EMPLOYEE", "DONE", "DONE"), false);
  for (const area of ["HR", "IT", "MANAGER"]) assert.equal(canResolveTask("SELF", area, "DONE", "PENDING"), false);
  assert.equal(canResolveTask("NONE", "EMPLOYEE", "DONE", "PENDING"), false);
});

test("visibilidad: la persona solo ve sus tareas; sin acceso no ve nada", () => {
  const tasks = DEFAULT_TASKS.map(t => ({area: t.area, title: t.title}));
  assert.equal(visibleTasks("MANAGE", tasks).length, tasks.length);
  const own = visibleTasks("SELF", tasks);
  assert.ok(own.length > 0 && own.every(t => t.area === "EMPLOYEE"));
  assert.deepEqual(visibleTasks("NONE", tasks), []);
});

test("avance y cierre: omitidas cuentan como resueltas; no se cierra con obligatorias pendientes ni sin tareas", () => {
  const p = progress([
    {status: "DONE", required: true}, {status: "SKIPPED", required: true}, {status: "PENDING", required: false}, {status: "PENDING", required: true}]);
  assert.deepEqual(p, {total: 4, done: 1, skipped: 1, pending: 2, requiredPending: 1, percent: 50});
  assert.equal(canCloseRun(p), false);
  assert.equal(canCloseRun(progress([{status: "DONE", required: true}, {status: "PENDING", required: false}])), true);
  assert.equal(canCloseRun(progress([])), false);
  assert.equal(progress([]).percent, 0);
});

test("vencida: solo pendientes con fecha anterior a hoy", () => {
  assert.equal(isOverdue("PENDING", "2026-11-12", "2026-11-13"), true);
  assert.equal(isOverdue("PENDING", "2026-11-13", "2026-11-13"), false);
  assert.equal(isOverdue("DONE", "2020-01-01", "2026-11-13"), false);
});

test("textos y áreas: se limpian y se validan", () => {
  assert.equal(sanitizeTitle("  Entregar   llaves "), "Entregar llaves");
  assert.equal(sanitizeTitle("a"), null);
  assert.equal(sanitizeTitle(7), null);
  assert.equal(sanitizeNote("   "), null);
  assert.equal(sanitizeNote("x".repeat(900)).length, 500);
  assert.equal(isArea("HR"), true);
  assert.equal(isArea("FINANCE"), false);
});

// ---------------------------------------------------------------- contrato estático (migración, API, pantallas)

const sql = read("supabase/migrations/20261113210000_offboarding_checklists.sql");
const server = read("lib/offboarding/server.ts");

test("migración: RLS y sin acceso a anon/authenticated en las tres tablas", () => {
  for (const t of ["hr_offboarding_runs", "hr_offboarding_tasks", "hr_offboarding_events"]) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
    assert.match(sql, new RegExp(`revoke all on public\\.${t} from anon, authenticated`));
  }
});

test("migración: una sola salida abierta por persona, bitácora inmutable y cierre protegido en BD", () => {
  assert.match(sql, /hr_offboarding_one_open[\s\S]*where status = 'OPEN'/);
  assert.match(sql, /hr_offboarding_events_immutable[\s\S]*before update or delete/);
  assert.match(sql, /hr_offboarding_events_no_truncate[\s\S]*before truncate/);
  assert.match(sql, /HR_OFFBOARDING_REQUIRED_PENDING/);
  assert.match(sql, /HR_OFFBOARDING_RUN_FINAL/);
  assert.match(sql, /HR_OFFBOARDING_RUN_CLOSED/);
  assert.match(sql, /status <> 'SKIPPED' or \(note is not null/);
});

test("migración: no crea onboarding (ya existe en Operaciones) y explica por qué", () => {
  assert.doesNotMatch(sql, /create table[^;]*onboarding_(runs|tasks|templates)/i);
  assert.match(sql, /business_ops_onboardings/);
});

test("servidor: reutiliza company_can_offboard, nadie gestiona su propia salida y 404 indistinguible", () => {
  assert.match(server, /company_can_offboard/);
  assert.match(server, /subjectId === actor\.userId\) return false/);
  assert.match(server, /input\.userId === actor\.userId\) return fail\("CANNOT_SELF"/);
  assert.match(server, /run\.subject_user_id === actor\.userId && run\.subject_visible/);
  assert.match(server, /if \(!access \|\| access\.mode !== "MANAGE"\) return fail\("NOT_FOUND", 404\)/);
});

test("API: mutaciones con origen de confianza y límite de tasa; acciones esperadas", () => {
  const root = read("app/api/v1/offboarding/route.ts"), item = read("app/api/v1/offboarding/[id]/route.ts");
  for (const src of [root, item]) { assert.match(src, /mutating: true/); assert.match(src, /force-dynamic/); }
  for (const action of ["resolve_task", "add_task", "share", "complete", "cancel"]) assert.match(item, new RegExp(`case "${action}"`));
});

test("pantallas y navegación", () => {
  assert.match(read("app/offboarding/page.tsx"), /listRuns/);
  assert.match(read("app/offboarding/[runId]/page.tsx"), /loadRun/);
  assert.match(read("lib/navigation-workspaces.ts"), /\/offboarding\?empresa=/);
  assert.match(read("lib/suite-navigation.ts"), /\/offboarding/);
});
