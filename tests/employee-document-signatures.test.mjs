import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  CONSENT_VERSION, canRequestSignature, canSignRequest, canCancelRequest, consentText, sanitizeTypedName, sanitizeTitle, sanitizeMessage,
  parseDueOn, isOverdue, clientIp, clientAgent, isSignatureKind,
} from "../lib/employee-documents/signatures-policy.ts";

const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("pedir firma: solo gestión y nunca sobre uno mismo", () => {
  assert.equal(canRequestSignature("MANAGER", "l0", "m0"), true);
  assert.equal(canRequestSignature("ADMIN", "a0", "m0"), true);
  assert.equal(canRequestSignature("SELF", "m0", "m0"), false);
  assert.equal(canRequestSignature("NONE", "x0", "m0"), false);
  assert.equal(canRequestSignature("ADMIN", "a0", "a0"), false);
});

test("firmar: solo la propia persona; un admin firma lo suyo pero jamás lo de otro", () => {
  assert.equal(canSignRequest("SELF", "m0", "m0"), true);
  assert.equal(canSignRequest("ADMIN", "a0", "a0"), true);
  assert.equal(canSignRequest("ADMIN", "a0", "m0"), false);
  assert.equal(canSignRequest("MANAGER", "l0", "m0"), false);
  assert.equal(canSignRequest("NONE", "m0", "m0"), false);
});

test("cancelar: gestión y solo mientras esté pendiente", () => {
  for (const scope of ["MANAGER", "ADMIN"]) {
    assert.equal(canCancelRequest(scope, "PENDING"), true);
    assert.equal(canCancelRequest(scope, "COMPLETED"), false);
    assert.equal(canCancelRequest(scope, "CANCELLED"), false);
  }
  assert.equal(canCancelRequest("SELF", "PENDING"), false);
});

test("nombre escrito: 2 a 120 caracteres, con al menos una letra, sin saltos de línea", () => {
  assert.equal(sanitizeTypedName("Isaac López García"), "Isaac López García");
  assert.equal(sanitizeTypedName("  Ana   María  "), "Ana María");
  assert.equal(sanitizeTypedName("A"), null);
  assert.equal(sanitizeTypedName("..."), null);
  assert.equal(sanitizeTypedName("12"), null);
  assert.equal(sanitizeTypedName("x".repeat(121)), null);
  assert.equal(sanitizeTypedName(42), null);
  assert.equal(sanitizeTypedName("Ana\nMaría"), "AnaMaría"); // los saltos de línea se eliminan
});

test("título y mensaje: se limpian y se acotan", () => {
  assert.equal(sanitizeTitle("  Reglamento   2027 ", "x.pdf"), "Reglamento 2027");
  assert.equal(sanitizeTitle("", "reglamento.pdf"), "reglamento.pdf");
  assert.equal(sanitizeTitle(undefined, "reglamento.pdf"), "reglamento.pdf");
  assert.equal(sanitizeTitle("t".repeat(300), "x").length, 160);
  assert.equal(sanitizeMessage("   "), null);
  assert.equal(sanitizeMessage("a".repeat(900)).length, 500);
});

test("fecha límite: vacía es válida; hoy a un año; formato y calendario estrictos", () => {
  const today = "2026-11-13";
  assert.deepEqual(parseDueOn(undefined, today), {ok: true, value: null});
  assert.deepEqual(parseDueOn("", today), {ok: true, value: null});
  assert.deepEqual(parseDueOn("2026-11-13", today), {ok: true, value: "2026-11-13"});
  assert.deepEqual(parseDueOn("2027-11-13", today), {ok: true, value: "2027-11-13"});
  assert.equal(parseDueOn("2026-11-12", today).ok, false);
  assert.equal(parseDueOn("2027-11-14", today).ok, false);
  assert.equal(parseDueOn("2026-02-30", today).ok, false);
  assert.equal(parseDueOn("13/11/2026", today).ok, false);
  assert.equal(parseDueOn(20261113, today).ok, false);
});

test("vencida: solo pendientes con fecha anterior a hoy", () => {
  assert.equal(isOverdue("PENDING", "2026-11-12", "2026-11-13"), true);
  assert.equal(isOverdue("PENDING", "2026-11-13", "2026-11-13"), false);
  assert.equal(isOverdue("PENDING", null, "2026-11-13"), false);
  assert.equal(isOverdue("COMPLETED", "2020-01-01", "2026-11-13"), false);
});

test("consentimiento: distinto por tipo, nombra el documento y no promete validez legal", () => {
  const ack = consentText("ACKNOWLEDGE", "Reglamento.pdf"), sig = consentText("SIGN", "Reglamento.pdf");
  assert.notEqual(ack, sig);
  assert.match(ack, /Reglamento\.pdf/);
  assert.match(sig, /firma electrónica simple/);
  for (const text of [ack, sig]) assert.doesNotMatch(text, /e\.firma|NOM-151|validez legal/i);
  assert.equal(consentText("SIGN", "a«b»\nc.pdf").includes("\n"), false);
  assert.ok(CONSENT_VERSION.length > 0);
  assert.equal(isSignatureKind("SIGN"), true);
  assert.equal(isSignatureKind("OTHER"), false);
});

test("IP y agente: se toma el primer valor, solo caracteres de IP, y se acota", () => {
  assert.equal(clientIp("203.0.113.9, 10.0.0.1", null), "203.0.113.9");
  assert.equal(clientIp(null, "2001:db8::1"), "2001:db8::1");
  assert.equal(clientIp("<script>", null), null);
  assert.equal(clientIp(null, null), null);
  assert.equal(clientAgent("Mozilla/5.0\n(X)"), "Mozilla/5.0(X)");
  assert.equal(clientAgent("a".repeat(500)).length, 300);
  assert.equal(clientAgent(null), null);
});

// ---------------------------------------------------------------- contrato estático (migración, API, pantallas)

const sql = read("supabase/migrations/20261113200000_employee_document_signatures.sql");

test("migración: RLS, sin acceso a anon/authenticated, evidencia inmutable, una pendiente por documento", () => {
  for (const t of ["emp_doc_signature_requests", "emp_doc_signatures"]) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
    assert.match(sql, new RegExp(`revoke all on public\\.${t} from anon, authenticated`));
  }
  assert.match(sql, /emp_doc_signatures_immutable[\s\S]*before update or delete/);
  assert.match(sql, /emp_doc_signatures_no_truncate[\s\S]*before truncate/);
  assert.match(sql, /emp_doc_sigreq_one_pending[\s\S]*where status = 'PENDING'/);
  assert.match(sql, /request_id uuid not null unique/);
  assert.match(sql, /file_sha256 text not null check \(file_sha256 ~ '\^\[a-f0-9\]\{64\}\$'\)/);
});

test("migración: firmar es atómico (bloquea, compara SHA-256, guarda evidencia y bitácora) y no es llamable por navegadores", () => {
  assert.match(sql, /create or replace function public\.emp_doc_complete_signature/);
  assert.match(sql, /for update/);
  assert.match(sql, /f\.sha256 <> r\.file_sha256/);
  assert.match(sql, /insert into public\.emp_doc_signatures/);
  assert.match(sql, /insert into public\.emp_doc_activity/);
  assert.match(sql, /revoke all on function public\.emp_doc_complete_signature\([^)]*\)\s+from public, anon, authenticated/);
  assert.match(sql, /'SIGNED'/);
  assert.match(sql, /'ACKNOWLEDGED'/);
});

test("migración: la solicitud no cambia de identidad ni se reabre; el método deja espacio para NOM-151", () => {
  assert.match(sql, /EMP_DOC_SIGREQ_IDENTITY_IMMUTABLE/);
  assert.match(sql, /EMP_DOC_SIGREQ_FINAL/);
  assert.match(sql, /method text not null check \(method in \('SESSION_CONFIRMATION'\)\)/);
  assert.match(sql, /no es firma electrónica avanzada|NO es firma electrónica avanzada/i);
});

test("API: las mutaciones exigen origen de confianza vía routeAccess y reciben solo metadatos", () => {
  const root = read("app/api/v1/documents/signatures/route.ts"), item = read("app/api/v1/documents/signatures/[id]/route.ts");
  for (const src of [root, item]) {
    assert.match(src, /routeAccess\(req, body\.organizationId, body\.userId, \{mutating: true/);
    assert.match(src, /force-dynamic/);
  }
  assert.match(item, /action === "sign"/);
  assert.match(item, /action === "cancel"/);
  assert.match(item, /clientIp\(/);
});

test("servidor: firmar exige consentimiento y la propia persona; pedir firma bloquea el documento; borrar documentos firmados se rechaza", () => {
  const server = read("lib/employee-documents/signatures-server.ts"), docs = read("lib/employee-documents/server.ts");
  assert.match(server, /canSignRequest\(a\.scope, a\.actor\.userId, a\.target\.userId\)/);
  assert.match(server, /input\.consent !== true/);
  assert.match(server, /locked: true/);
  assert.match(server, /visibility: "EMPLOYEE_VISIBLE"/);
  assert.match(server, /emp_doc_complete_signature/);
  assert.match(docs, /DOCUMENT_HAS_SIGNATURES/);
  assert.match(docs, /"SIGNATURE_REQUESTED" \| "SIGNATURE_CANCELLED" \| "SIGNED" \| "ACKNOWLEDGED"/);
});

test("comprobante: no muestra IP ni agente de usuario", () => {
  const page = read("app/documentos/comprobante/[id]/page.tsx"), server = read("lib/employee-documents/signatures-server.ts");
  assert.doesNotMatch(page, /\.ip\b|user_agent|userAgent/);
  assert.doesNotMatch(server.slice(server.indexOf("export async function getReceipt")), /\bip\b|user_agent/);
  assert.match(page, /NOM-151/);
});

test("pantallas: panel en archivero propio y de persona, y vista de firmas", () => {
  assert.match(read("app/documentos/page.tsx"), /SignaturesPanel/);
  assert.match(read("app/documentos/persona/[userId]/page.tsx"), /SignaturesPanel/);
  assert.match(read("app/documentos/firmas/page.tsx"), /signaturesOverview/);
});
