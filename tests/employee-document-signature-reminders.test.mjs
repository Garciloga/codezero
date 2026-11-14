import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  remindersFor, newRequestReminder, doneReminder, weekStart, daysBetween, noticeTitle, INBOX_CATEGORY, DUE_SOON_DAYS, NUDGE_MAX,
} from "../lib/employee-documents/signature-reminders.ts";

const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const ORG = "99999999-9999-4999-8999-999999999999";
const base = {id: "51000000-0000-4000-8000-000000000001", organizationId: ORG, signerId: "s", requesterId: "r", kind: "SIGN", title: "Reglamento 2027",
  status: "PENDING", requestedDay: "2026-11-01", dueOn: null};
const kinds = list => list.map(x => x.kind);

test("días y semanas: diferencia exacta y lunes como inicio de semana", () => {
  assert.equal(daysBetween("2026-11-13", "2026-11-16"), 3);
  assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1);
  assert.equal(daysBetween("2026-11-13", "2026-11-12"), -1);
  assert.equal(weekStart("2026-11-13"), "2026-11-09"); // viernes -> lunes
  assert.equal(weekStart("2026-11-09"), "2026-11-09"); // lunes
  assert.equal(weekStart("2026-11-15"), "2026-11-09"); // domingo
  assert.equal(weekStart("2026-11-16"), "2026-11-16");
});

test("con fecha límite: sin aviso lejos, aviso de 2 días antes hasta el día, y vencida después", () => {
  const due = "2026-11-20";
  assert.deepEqual(remindersFor({...base, dueOn: due}, "2026-11-10"), []);
  assert.deepEqual(remindersFor({...base, dueOn: due}, "2026-11-17"), []);
  for (const today of ["2026-11-18", "2026-11-19", "2026-11-20"]) assert.deepEqual(kinds(remindersFor({...base, dueOn: due}, today)), ["DUE_SOON"], today);
  assert.deepEqual(kinds(remindersFor({...base, dueOn: due}, "2026-11-21")), ["OVERDUE", "OVERDUE_REQUESTER"]);
  assert.equal(DUE_SOON_DAYS, 2);
});

test("'vence hoy' se distingue de 'vence pronto' y la clave 'pronto' es la misma los 3 días (una sola vez)", () => {
  const a = remindersFor({...base, dueOn: "2026-11-20"}, "2026-11-18")[0], c = remindersFor({...base, dueOn: "2026-11-20"}, "2026-11-20")[0];
  assert.match(a.title, /Vence pronto/);
  assert.match(c.title, /Vence hoy/);
  assert.equal(a.dedupeKey, c.dedupeKey);
});

test("vencida: la persona recibe uno por semana; quien la pidió, uno solo en toda la vida de la solicitud", () => {
  const r = {...base, dueOn: "2026-11-10"};
  const mon = remindersFor(r, "2026-11-16"), tue = remindersFor(r, "2026-11-17"), nextMon = remindersFor(r, "2026-11-23");
  const signer = list => list.find(x => x.recipient === "SIGNER").dedupeKey, requester = list => list.find(x => x.recipient === "REQUESTER").dedupeKey;
  assert.equal(signer(mon), signer(tue));          // misma semana: mismo aviso
  assert.notEqual(signer(mon), signer(nextMon));   // semana siguiente: aviso nuevo
  assert.equal(requester(mon), requester(nextMon)); // al solicitante, una sola vez
});

test("sin fecha límite: avisos a los 7, 14 y 21 días y nunca más de tres", () => {
  const at = day => kinds(remindersFor(base, day));        // pedida el 2026-11-01
  assert.deepEqual(at("2026-11-07"), []);                  // 6 días
  assert.deepEqual(at("2026-11-08"), ["NUDGE"]);           // 7
  assert.deepEqual(at("2026-11-14"), ["NUDGE"]);           // 13 (aún el primero)
  assert.deepEqual(at("2026-11-15"), ["NUDGE"]);           // 14
  assert.deepEqual(at("2026-11-22"), ["NUDGE"]);           // 21
  assert.deepEqual(at("2026-11-29"), []);                  // 28: ya se mandaron los tres
  const keys = new Set(["2026-11-08", "2026-11-14", "2026-11-15", "2026-11-22"].map(d => remindersFor(base, d)[0].dedupeKey));
  assert.equal(keys.size, 3);
  assert.equal(NUDGE_MAX, 3);
});

test("solo las pendientes recuerdan; firmadas y canceladas no", () => {
  for (const status of ["COMPLETED", "CANCELLED"]) {
    assert.deepEqual(remindersFor({...base, status, dueOn: "2020-01-01"}, "2026-11-13"), []);
    assert.deepEqual(remindersFor({...base, status}, "2026-11-30"), []);
  }
});

test("destinatarios y enlaces: la persona va a su archivero; quien pidió, al resumen de firmas", () => {
  const overdue = remindersFor({...base, dueOn: "2026-11-01"}, "2026-11-13");
  assert.equal(overdue.find(x => x.recipient === "SIGNER").href, `/documentos?empresa=${ORG}`);
  assert.equal(overdue.find(x => x.recipient === "REQUESTER").href, `/documentos/firmas?empresa=${ORG}`);
  const fresh = newRequestReminder(base), done = doneReminder(base);
  assert.equal(fresh.recipient, "SIGNER"); assert.equal(done.recipient, "REQUESTER");
  assert.notEqual(fresh.dedupeKey, done.dedupeKey);
  assert.match(newRequestReminder({...base, kind: "ACKNOWLEDGE"}).title, /confirmar un documento/);
  assert.match(doneReminder({...base, kind: "ACKNOWLEDGE"}).title, /Recibo confirmado/);
});

test("claves únicas por solicitud y tipo; todos los enlaces cumplen el patrón de la bandeja", () => {
  const all = [newRequestReminder(base), doneReminder(base), ...remindersFor({...base, dueOn: "2026-11-01"}, "2026-11-13"),
    ...remindersFor({...base, dueOn: "2026-11-14"}, "2026-11-13"), ...remindersFor(base, "2026-11-08")];
  assert.equal(new Set(all.map(x => x.dedupeKey)).size, all.length);
  for (const x of all) {
    assert.match(x.href, /^\/[A-Za-z0-9/_?=&.%-]*$/);          // mismo patrón que user_inbox_notifications.href
    assert.ok(x.href.length <= 300 && x.dedupeKey.length >= 3 && x.dedupeKey.length <= 200);
    assert.ok(x.title.length >= 3 && x.title.length <= 200);
  }
});

test("títulos: se acotan a 200, sin saltos de línea ni comillas angulares", () => {
  const long = noticeTitle("Aviso", "x".repeat(500));
  assert.equal(long.length <= 200, true);
  assert.match(long, /…$/);
  assert.equal(noticeTitle("Aviso", "a«b»\nc").includes("\n"), false);
  assert.doesNotMatch(noticeTitle("Aviso", "a«b»"), /[«»]/);
  assert.equal(INBOX_CATEGORY, "operations");
});

// ---------------------------------------------------------------- contrato estático

test("proceso diario: autenticado, programado y sin escribir fuera de la bandeja", () => {
  const route = read("app/api/cron/document-signature-reminders/route.ts"), server = read("lib/employee-documents/signature-reminders-server.ts");
  assert.match(route, /workerAuthorized\(req\)/);
  assert.match(route, /status: 401|status:401/);
  assert.match(server, /rpc\("notify_in_app"/);
  assert.doesNotMatch(server, /notify_email|notification_outbox|\.from\("user_inbox_notifications"\)\.insert/);
  assert.match(read("vercel.json"), /\/api\/cron\/document-signature-reminders/);
});

test("al pedir y al firmar se avisa sin bloquear la operación", () => {
  const server = read("lib/employee-documents/signatures-server.ts");
  assert.match(server, /newRequestReminder\(/);
  assert.match(server, /doneReminder\(/);
  assert.match(server, /sendReminders\(/);
});

test("la bandeja ya acepta la categoría usada", () => {
  const sql = read("supabase/migrations/20261025100000_workshop_reminders.sql");
  assert.match(sql, /user_inbox_notifications_category_check[\s\S]*'operations'/);
});
