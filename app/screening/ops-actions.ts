"use server";
/**
 * Background Screening 360 · server actions. Each action validates shape, then calls a SECURITY DEFINER
 * RPC with the user's own session (roles, licensing, tenant/client isolation, consent and legal gates are
 * enforced in 20261215090000_screening_360_platform.sql).
 */
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createServerSupabase } from "../../lib/supabase-server";
import { screeningEnabled, SCREENING_CHECK_TYPES, UUID_RE } from "../../lib/screening/feature";
import { screeningError, SCREENING_MESSAGES } from "../../lib/screening/errors";
import { DECLARATION_FIELDS, ASSIGNABLE_ROLES, PERMISSIONS } from "../../lib/screening/model";
import { maskDocumentNumber, validateIdentity, type IdentityDocType, IDENTITY_DOC_TYPES } from "../../lib/screening/identity";
import { parseImportFile, validateImport, csvSafe } from "../../lib/screening/import";
import { adapterByKey, testAdapterConnection } from "../../lib/screening/adapters";
import type { FormResult } from "./ui";

const v = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const uuid = (fd: FormData, k: string) => { const x = v(fd, k); return UUID_RE.test(x) ? x : null; };
const optUuid = (fd: FormData, k: string) => uuid(fd, k);
const int = (fd: FormData, k: string) => { const x = v(fd, k); if (x === "") return null; const n = Number(x); return Number.isFinite(n) ? Math.round(n) : null; };
const cents = (fd: FormData, k: string) => { const x = v(fd, k); if (x === "") return null; const n = Number(x.replace(",", ".")); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null; };
const bool = (fd: FormData, k: string) => fd.get(k) === "1" || fd.get(k) === "on";
const iso = (fd: FormData, k: string) => { const x = v(fd, k); if (!x) return null; const d = new Date(x); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };
const ok = (message?: string, extra: Partial<FormResult> = {}): FormResult => ({ ok: true, message, ...extra });
const bad = (e: unknown): FormResult => ({ ok: false, error: typeof e === "string" ? (SCREENING_MESSAGES[e] ?? e) : screeningError(e) });

async function origin() {
  const env = process.env.NEXT_PUBLIC_APP_URL;
  if (env && /^https:\/\/[^/]+\/?$/.test(env)) return env.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function rpc<T = unknown>(fn: string, params: Record<string, unknown>, paths: string[] = []): Promise<{ data: T | null; error: unknown }> {
  if (!screeningEnabled()) return { data: null, error: "SCREENING_DISABLED" };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc(fn, params);
  if (!error) for (const p of paths) revalidatePath(p);
  return { data: (data as T) ?? null, error };
}
const casePath = (id: string | null) => (id ? [`/screening/${id}`, "/screening", "/screening/operaciones"] : ["/screening"]);

// ───────────── Cases ─────────────
export async function createCaseAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId");
  if (!org) return bad("SCREENING_FORBIDDEN");
  const checks = fd.getAll("checks").map(String).filter(c => (SCREENING_CHECK_TYPES as readonly string[]).includes(c));
  const p = {
    name: v(fd, "name"), email: v(fd, "email"), role: v(fd, "role"), country: v(fd, "country").toUpperCase() || "MX",
    client_id: optUuid(fd, "clientId") ?? "", package_id: optUuid(fd, "packageId") ?? "", checks, priority: v(fd, "priority") || "normal",
    due_at: iso(fd, "dueAt") ?? "", external_ref: v(fd, "externalRef"), justification: v(fd, "justification"),
  };
  if (!p.package_id && !checks.length) return bad("SCREENING_INVALID_CANDIDATE");
  const { data, error } = await rpc<{ caseId: string; consentToken: string }>("screening_case_create_v2", { p_org: org, p }, ["/screening", "/screening/operaciones"]);
  if (error || !data?.consentToken) return bad(error ?? "SCREENING_INVALID_CANDIDATE");
  return ok("Expediente creado. Envía este enlace de consentimiento (válido 14 días) a la persona candidata; no se vuelve a mostrar.", { link: `${await origin()}/consentimiento/${data.consentToken}` });
}

export async function importCasesAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId"), file = fd.get("file");
  if (!org || !(file instanceof File) || file.size < 1 || file.size > 5 * 1024 * 1024) return bad("SCREENING_INVALID_IMPORT");
  const checks = fd.getAll("checks").map(String).filter(c => (SCREENING_CHECK_TYPES as readonly string[]).includes(c));
  if (!checks.length) return bad("SCREENING_INVALID_IMPORT");
  let matrix: string[][];
  try { matrix = await parseImportFile(file); } catch (e) { return bad(e); }
  const preview = validateImport(matrix, v(fd, "country") || "MX");
  if (!preview.rows.length) return { ok: false, error: SCREENING_MESSAGES.SCREENING_INVALID_IMPORT };
  if (fd.get("dryRun") === "1") {
    const issues = preview.issues.slice(0, 12).map(i => `fila ${i.row}: ${i.field} (${i.code})`).join("; ");
    return ok(`Vista previa: ${preview.rows.length} de ${preview.total} filas válidas.${issues ? " Observaciones: " + issues : ""}`);
  }
  const { data, error } = await rpc<{ email: string; status: string; consentToken?: string; error?: string }[]>("screening_case_bulk_create",
    { p_org: org, p_rows: preview.rows, p_checks: checks, p_client: optUuid(fd, "clientId") }, ["/screening", "/screening/operaciones"]);
  if (error || !data) return bad(error);
  const base = await origin();
  const csv = ["email,estado,enlace_consentimiento", ...data.map(r => [csvSafe(r.email), r.status, r.consentToken ? `${base}/consentimiento/${r.consentToken}` : ""].join(","))].join("\n");
  const created = data.filter(r => r.status === "created").length, dup = data.filter(r => r.status === "duplicate").length;
  return ok(`Importación: ${created} creados, ${dup} duplicados omitidos, ${data.length - created - dup} con error, ${preview.issues.length} observaciones de validación. Se descargó el archivo con los enlaces de consentimiento.`,
    { download: { name: "enlaces-consentimiento.csv", content: "﻿" + csv, type: "text/csv;charset=utf-8" } });
}

export async function updateCaseAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const p: Record<string, unknown> = {};
  if (v(fd, "priority")) p.priority = v(fd, "priority");
  if (iso(fd, "dueAt")) p.due_at = iso(fd, "dueAt");
  if (fd.has("externalRef")) p.external_ref = v(fd, "externalRef");
  if (fd.has("clientVisibleField")) p.client_visible = bool(fd, "clientVisible");
  const { error } = await rpc("screening_case_update", { p_case: id, p }, casePath(id));
  return error ? bad(error) : ok("Expediente actualizado.");
}
export async function assignCaseAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_case_assign", { p_case: id, p_user: optUuid(fd, "userId") }, casePath(id));
  return error ? bad(error) : ok("Asignación actualizada.");
}
export async function autoAssignAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { data, error } = await rpc<string | null>("screening_case_auto_assign", { p_case: id }, casePath(id));
  return error ? bad(error) : ok(data ? "Asignado automáticamente según disponibilidad y carga." : "No hay investigadores disponibles con capacidad.");
}
export async function setWorkflowAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_case_set_workflow", { p_case: id, p_status: v(fd, "status"), p_note: v(fd, "note") }, casePath(id));
  return error ? bad(error) : ok("Estado actualizado.");
}
export async function addCheckAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_check_add", { p_case: id, p_check: v(fd, "checkType"), p_justification: v(fd, "justification") }, casePath(id));
  return error ? bad(error) : ok("Verificación agregada.");
}
export async function recordCheckAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const p = { state: v(fd, "state"), source: v(fd, "source"), summary: v(fd, "summary"), source_name: v(fd, "sourceName"),
    consulted_at: iso(fd, "consultedAt") ?? "", valid_until: v(fd, "validUntil"), discrepancy: v(fd, "discrepancy") };
  const { error } = await rpc("screening_check_record", { p_case: id, p_type: v(fd, "checkType"), p }, casePath(id));
  return error ? bad(error) : ok("Verificación registrada.");
}
export async function assignCheckAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_check_assign", { p_case: id, p_type: v(fd, "checkType"), p_user: optUuid(fd, "userId"), p_due: iso(fd, "dueAt") }, casePath(id));
  return error ? bad(error) : ok("Responsable actualizado.");
}
export async function submitQaAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_case_submit_qa", { p_case: id }, casePath(id));
  return error ? bad(error) : ok("Enviado a revisión de calidad.");
}
export async function qaDecideAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_case_qa_decide", { p_case: id, p_approve: v(fd, "decision") === "approve", p_note: v(fd, "note") }, casePath(id));
  return error ? bad(error) : ok("Decisión de calidad registrada.");
}

// ───────────── Dossier ─────────────
export async function saveDeclarationAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"), kind = v(fd, "kind");
  if (!id || !DECLARATION_FIELDS[kind]) return bad("SCREENING_INVALID_DECLARATION");
  const data: Record<string, string> = {};
  for (const f of DECLARATION_FIELDS[kind]) { const x = v(fd, f.key); if (x) data[f.key] = x.slice(0, 600); }
  if (!Object.keys(data).length) return bad("SCREENING_INVALID_DECLARATION");
  const { error } = await rpc("screening_declaration_save", { p_case: id, p_id: optUuid(fd, "declarationId"), p_kind: kind, p: data }, casePath(id));
  return error ? bad(error) : ok("Información guardada en el expediente.");
}
export async function declarationStatusAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "declarationId"); if (!id) return bad("SCREENING_INVALID_DECLARATION");
  const { error } = await rpc("screening_declaration_status", { p_id: id, p_status: v(fd, "status") }, casePath(uuid(fd, "caseId")));
  return error ? bad(error) : ok("Estado actualizado.");
}
/** Structural identity check: stores only a masked number and a salted hash (data minimization). */
export async function identityCheckAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"), docType = v(fd, "docType") as IdentityDocType, number = v(fd, "number");
  if (!id || !IDENTITY_DOC_TYPES.some(d => d.id === docType) || !number || number.length > 60) return bad("SCREENING_INVALID_DECLARATION");
  const res = validateIdentity(docType, number);
  const data: Record<string, string> = {
    document_type: docType, document_country: v(fd, "country").toUpperCase() || "",
    document_number_masked: maskDocumentNumber(number),
    document_hash: createHash("sha256").update(id + ":" + number.toUpperCase().replace(/[\s-]/g, "")).digest("hex").slice(0, 32),
  };
  if (v(fd, "fullName")) data.full_name = v(fd, "fullName").slice(0, 160);
  if (res.derived.birth_date) data.birth_date = res.derived.birth_date;
  if (res.derived.expires_on) data.expires_on = res.derived.expires_on;
  if (res.derived.nationality) data.nationality = res.derived.nationality;
  for (const k of Object.keys(data)) if (!data[k]) delete data[k];
  const { error } = await rpc("screening_declaration_save", { p_case: id, p_id: null, p_kind: "identity", p: data }, casePath(id));
  if (error) return bad(error);
  return ok(res.valid
    ? "Estructura válida (formato y dígito verificador). Esto NO es una autenticación oficial: confirma con el documento o un servicio autorizado."
    : `Estructura con observaciones: ${res.issues.join(", ")}. Revisa el documento con la persona candidata.`);
}
export async function addCommentAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_comment_add", { p_case: id, p_body: v(fd, "body") }, casePath(id));
  return error ? bad(error) : ok("Comentario interno agregado.");
}
export async function requestClarificationAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_clarification_request", { p_case: id, p_check: v(fd, "checkType"), p_to: v(fd, "to") || "candidate", p_question: v(fd, "question"), p_due: iso(fd, "dueAt") }, casePath(id));
  return error ? bad(error) : ok("Solicitud de aclaración enviada al portal correspondiente.");
}
export async function closeClarificationAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "clarificationId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_clarification_close", { p_id: id }, casePath(uuid(fd, "caseId")));
  return error ? bad(error) : ok("Aclaración cerrada.");
}
export async function resolvePrivacyAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "requestId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_privacy_resolve", { p_id: id, p_status: v(fd, "status"), p_resolution: v(fd, "resolution") }, casePath(uuid(fd, "caseId")));
  return error ? bad(error) : ok("Solicitud de privacidad actualizada.");
}

// ───────────── References ─────────────
export async function createReferenceAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { data, error } = await rpc<{ referenceId: string; token: string }>("screening_reference_create", {
    p_case: id, p_declaration: optUuid(fd, "declarationId"), p_name: v(fd, "name"), p_email: v(fd, "email"), p_phone: v(fd, "phone"), p_company: v(fd, "company"),
  }, casePath(id));
  if (error || !data) return bad(error);
  const link = `${await origin()}/referencia/${data.token}`;
  let sent = false;
  if (bool(fd, "sendEmail") && v(fd, "email")) {
    try {
      const { sendNotificationEmail } = await import("../../lib/notification-email-adapters.mjs");
      const r = await sendNotificationEmail({ id: data.referenceId, recipient: v(fd, "email"), subject: "Solicitud de referencia laboral",
        text: `Hola. Una empresa investigadora solicita confirmar información laboral declarada por una persona candidata que te indicó como referencia, con su consentimiento.\n\nResponde en este enlace seguro (vence en 10 días):\n${link}\n\nSi no deseas responder, puedes ignorar este mensaje.` });
      sent = (r as { status?: string })?.status === "accepted";
    } catch { sent = false; }
    if (sent) await rpc("screening_reference_mark_sent", { p_ref: data.referenceId, p_reminder: false }, casePath(id));
  }
  return ok(sent ? "Solicitud creada y enviada por correo." : "Solicitud creada. El correo automático no está habilitado o no se pudo enviar: copia el enlace y envíalo tú; luego marca la solicitud como enviada.", { link });
}
export async function markReferenceSentAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "referenceId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_reference_mark_sent", { p_ref: id, p_reminder: bool(fd, "reminder") }, casePath(uuid(fd, "caseId")));
  return error ? bad(error) : ok("Envío registrado.");
}
export async function verifyReferenceAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "referenceId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_reference_verify", { p_ref: id, p_verified: v(fd, "verified") === "1", p_discrepancy: v(fd, "discrepancy") }, casePath(uuid(fd, "caseId")));
  return error ? bad(error) : ok("Validación humana registrada.");
}
export async function contactAttemptAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_contact_attempt_add", { p_case: id, p_ref: optUuid(fd, "referenceId"), p_channel: v(fd, "channel"), p_outcome: v(fd, "outcome"), p_notes: v(fd, "notes") }, casePath(id));
  return error ? bad(error) : ok("Intento de contacto registrado.");
}

// ───────────── Documents & reports ─────────────
export async function reviewDocumentAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "fileId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const fields: Record<string, string> = {};
  for (const k of ["full_name", "document_number_masked", "issued_on", "expires_on", "issuer"]) { const x = v(fd, "f_" + k); if (x) fields[k] = x.slice(0, 200); }
  const { error } = await rpc("screening_document_review", { p_file: id, p_status: v(fd, "status"), p_note: v(fd, "note"), p_doc_type: v(fd, "docType"),
    p_expires: v(fd, "expiresOn") || null, p_fields: Object.keys(fields).length ? fields : null }, casePath(uuid(fd, "caseId")));
  return error ? bad(error) : ok("Revisión documental registrada.");
}
export async function issueReportAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { data, error } = await rpc<{ code: string; version: number }>("screening_report_issue", { p_case: id, p_scope: v(fd, "scope"), p_limitations: v(fd, "limitations"), p_template: v(fd, "template") || "standard" }, casePath(id));
  return error || !data ? bad(error) : ok(`Informe v${data.version} emitido. Código de autenticidad: ${data.code}`);
}
export async function revokeReportAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "reportId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_report_revoke", { p_report: id }, casePath(uuid(fd, "caseId")));
  return error ? bad(error) : ok("Informe revocado.");
}
export async function refundCaseAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "caseId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { data, error } = await rpc<number>("screening_case_refund", { p_case: id, p_reason: v(fd, "reason") }, [...casePath(id), "/screening/facturacion"]);
  return error ? bad(error) : ok(`${data ?? 0} movimientos revertidos (una sola vez por movimiento).`);
}

// ───────────── Configuration ─────────────
export async function saveSettingsAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId"); if (!org) return bad("SCREENING_FORBIDDEN");
  const p: Record<string, unknown> = {};
  for (const k of ["default_country", "currency", "locale", "timezone", "brand_name", "brand_logo_url", "report_footer", "billing_mode"]) if (fd.has(k)) p[k] = v(fd, k);
  if (fd.has("brand_primary_color")) p.brand_primary_color = v(fd, "brand_primary_color");
  for (const k of ["white_label", "require_qa", "auto_assign"]) if (fd.has(k + "_field")) p[k] = bool(fd, k);
  for (const k of ["sla_default_days", "retention_days", "tax_rate_bp"]) { const n = int(fd, k); if (n !== null) p[k] = n; }
  if (fd.has("monthly_case_limit")) p.monthly_case_limit = v(fd, "monthly_case_limit");
  const { error } = await rpc("screening_settings_save", { p_org: org, p }, ["/screening/configuracion", "/screening"]);
  return error ? bad(error) : ok("Configuración guardada.");
}
export async function saveOperatorAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId"), user = uuid(fd, "userId"), role = v(fd, "role");
  if (!org || !user || !(ASSIGNABLE_ROLES as readonly string[]).includes(role)) return bad("SCREENING_INVALID_OPERATOR");
  const perms = (k: string) => fd.getAll(k).map(String).filter(p => (PERMISSIONS as readonly string[]).includes(p));
  const { error } = await rpc("screening_operator_save", { p_org: org, p_user: user, p_role: role, p_active: !fd.has("inactive"),
    p_max: int(fd, "maxOpen") ?? 25, p_extra: perms("extra"), p_revoked: perms("revoked") }, ["/screening/configuracion"]);
  return error ? bad(error) : ok("Operador guardado. Recuerda que necesita un asiento del módulo para operar.");
}
export async function savePolicyAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId"); if (!org) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_policy_save", { p_org: org, p_country: v(fd, "country"), p_check: v(fd, "checkType"), p_allowed: bool(fd, "allowed"),
    p_legal_basis: v(fd, "legalBasis"), p_reviewed_by: v(fd, "reviewedBy"), p_retention: int(fd, "retention"), p_consent_clause: v(fd, "consentClause"), p_transfer: bool(fd, "transfer") }, ["/screening/configuracion"]);
  return error ? bad(error) : ok("Política jurisdiccional guardada.");
}
export async function saveServiceAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId"); if (!org) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_service_save", { p_org: org, p_code: v(fd, "code").toLowerCase(), p_name: v(fd, "name"), p_check: v(fd, "checkType"),
    p_country: v(fd, "country"), p_price: cents(fd, "price"), p_currency: v(fd, "currency") || "MXN", p_provider_cost: cents(fd, "providerCost"),
    p_credit_cost: int(fd, "creditCost") ?? 1, p_sla: int(fd, "sla") ?? 5, p_active: !fd.has("inactive") }, ["/screening/configuracion"]);
  return error ? bad(error) : ok("Servicio guardado. Sin precio, los consumos quedan como «pendiente de precio».");
}
export async function savePackageAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId"); if (!org) return bad("SCREENING_FORBIDDEN");
  const codes = fd.getAll("codes").map(String).filter(Boolean);
  const { error } = await rpc("screening_package_save", { p_org: org, p_id: optUuid(fd, "packageId"), p_name: v(fd, "name"), p_codes: codes, p_client: optUuid(fd, "clientId"), p_active: !fd.has("inactive") }, ["/screening/configuracion"]);
  return error ? bad(error) : ok("Paquete guardado.");
}
export async function saveClientAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId"); if (!org) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_client_save", { p_org: org, p_id: optUuid(fd, "clientId"), p_name: v(fd, "name"), p_tax_id: v(fd, "taxId"),
    p_country: v(fd, "country") || "MX", p_email: v(fd, "email"), p_active: !fd.has("inactive"), p_limit: int(fd, "limit") }, ["/screening/configuracion", "/screening"]);
  return error ? bad(error) : ok("Cliente guardado.");
}
export async function inviteClientUserAction(fd: FormData): Promise<FormResult> {
  const client = uuid(fd, "clientId"); if (!client) return bad("SCREENING_FORBIDDEN");
  const { data, error } = await rpc<{ token: string }>("screening_client_invite", { p_client: client, p_email: v(fd, "email") }, ["/screening/configuracion"]);
  return error || !data ? bad(error) : ok("Invitación creada (vence en 7 días). La persona debe iniciar sesión con ese mismo correo.", { link: `${await origin()}/portal-verificaciones/aceptar/${data.token}` });
}
export async function setClientUserAction(fd: FormData): Promise<FormResult> {
  const client = uuid(fd, "clientId"), user = uuid(fd, "userId"); if (!client || !user) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_client_user_set", { p_client: client, p_user: user, p_active: bool(fd, "active"), p_request: bool(fd, "request"), p_download: bool(fd, "download"), p_billing: bool(fd, "billing") }, ["/screening/configuracion"]);
  return error ? bad(error) : ok("Acceso actualizado.");
}
export async function addCreditsAction(fd: FormData): Promise<FormResult> {
  const client = uuid(fd, "clientId"), credits = int(fd, "credits"); if (!client || !credits) return bad("SCREENING_INVALID_CREDITS");
  const key = v(fd, "idempotencyKey") || createHash("sha256").update(client + ":" + credits + ":" + v(fd, "note") + ":" + new Date().toISOString().slice(0, 13)).digest("hex").slice(0, 24);
  const { data, error } = await rpc<boolean>("screening_credits_add", { p_client: client, p_credits: credits, p_key: key, p_note: v(fd, "note") }, ["/screening/facturacion"]);
  return error ? bad(error) : ok(data ? "Créditos registrados (modo manual; sin cobro real)." : "Esta operación ya se había registrado: no se aplicó dos veces.");
}
export async function createQuoteAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId"); if (!org) return bad("SCREENING_FORBIDDEN");
  const items = fd.getAll("service").map((s, i) => ({ service: String(s), quantity: Number(fd.getAll("quantity")[i] ?? 0) })).filter(i => i.service && i.quantity > 0);
  const { data, error } = await rpc<{ missingPrices: boolean }>("screening_quote_create", { p_org: org, p_client: optUuid(fd, "clientId"), p_items: items, p_valid_days: int(fd, "validDays") ?? 15 }, ["/screening/facturacion"]);
  return error || !data ? bad(error) : ok(data.missingPrices ? "Cotización creada como borrador: hay servicios sin precio aprobado, por lo que no tiene total." : "Cotización creada.");
}
export async function saveDiscountAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId"); if (!org) return bad("SCREENING_FORBIDDEN");
  const pct = Number(v(fd, "percent").replace(",", "."));
  const { error } = await rpc("screening_discount_save", { p_org: org, p_min: int(fd, "minUnits"), p_bp: Number.isFinite(pct) ? Math.round(pct * 100) : null }, ["/screening/facturacion"]);
  return error ? bad(error) : ok("Descuento por volumen guardado.");
}
export async function saveIntegrationAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId"), def = adapterByKey(v(fd, "adapterKey")); if (!org || !def) return bad("SCREENING_INVALID_INTEGRATION");
  const p = { adapter_key: def.key, name: def.name, country: def.country ?? "", verification_type: def.verificationType, provider: v(fd, "provider") || "Pendiente de contrato",
    credential_ref: v(fd, "credentialRef").toUpperCase(), legal_authorization_ref: v(fd, "legalRef"), status: bool(fd, "suspend") ? "suspended" : (v(fd, "credentialRef") ? "configured_disabled" : "pending_configuration"),
    rate_limit_per_minute: int(fd, "rateLimit") ?? 10, cost_per_query_cents: cents(fd, "cost") ?? "", max_retries: int(fd, "retries") ?? 2, alert_email: v(fd, "alertEmail") };
  const { error } = await rpc("screening_integration_save", { p_org: org, p }, ["/screening/configuracion"]);
  return error ? bad(error) : ok("Integración guardada (sin activar).");
}
export async function testIntegrationAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "integrationId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const supabase = await createServerSupabase();
  const { data: row } = await supabase.from("screening_integrations").select("adapter_key,credential_ref").eq("id", id).maybeSingle();
  if (!row) return bad("SCREENING_FORBIDDEN");
  const r = testAdapterConnection(row.adapter_key, row.credential_ref);
  const { error } = await rpc("screening_integration_log", { p_id: id, p_kind: "connection_test", p_ok: r.ok, p_detail: r.code }, ["/screening/configuracion"]);
  if (error) return bad(error);
  return r.ok ? ok("Prueba de conexión exitosa.") : { ok: false, error: r.code === "ADAPTER_PENDING_CONTRACT" ? SCREENING_MESSAGES.SCREENING_ADAPTER_PENDING : `Prueba fallida: ${r.code}` };
}
export async function activateIntegrationAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "integrationId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const on = v(fd, "active") === "1";
  if (on) {
    const supabase = await createServerSupabase();
    const { data: row } = await supabase.from("screening_integrations").select("adapter_key").eq("id", id).maybeSingle();
    if (!row || !adapterByKey(row.adapter_key)?.implemented) return bad("SCREENING_ADAPTER_PENDING");
  }
  const { error } = await rpc("screening_integration_activate", { p_id: id, p_active: on }, ["/screening/configuracion"]);
  return error ? bad(error) : ok(on ? "Integración activada." : "Integración desactivada.");
}
export async function reportIncidentAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId"); if (!org) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_incident_report", { p_org: org, p_severity: v(fd, "severity"), p_description: v(fd, "description") }, ["/screening/configuracion"]);
  return error ? bad(error) : ok("Incidente registrado.");
}
export async function updateIncidentAction(fd: FormData): Promise<FormResult> {
  const id = uuid(fd, "incidentId"); if (!id) return bad("SCREENING_FORBIDDEN");
  const { error } = await rpc("screening_incident_update", { p_id: id, p_status: v(fd, "status") }, ["/screening/configuracion"]);
  return error ? bad(error) : ok("Incidente actualizado.");
}
export async function seedDemoAction(fd: FormData): Promise<FormResult> {
  const org = uuid(fd, "organizationId"); if (!org) return bad("SCREENING_FORBIDDEN");
  const { data, error } = await rpc<number>("screening_demo_seed", { p_org: org }, ["/screening", "/screening/operaciones"]);
  return error ? bad(error) : ok(`${data ?? 0} expedientes ficticios creados en la organización demo.`);
}
