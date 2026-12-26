import "server-only";
/**
 * Acuses de recibo y firmas simples sobre documentos del archivero.
 * Misma regla que el archivero: se autoriza por membresía activa, rol y equipo directo en CADA llamada, y "no existe"
 * y "sin acceso" responden igual. Las tablas no tienen acceso para anon/authenticated.
 */
import {fail, loadFile, logActivity, resolveAccess, type Access, type DocActor, type Failure} from "./server.ts";
import {
  CONSENT_VERSION, canCancelRequest, canDeclineRequest, canRequestSignature, canSignRequest, consentText, isOverdue, isSignatureKind,
  parseDueOn, sanitizeDeclineReason, sanitizeMessage, sanitizeTitle, sanitizeTypedName, type SignatureKind, type SignatureStatus,
} from "./signatures-policy.ts";
import {isUuid} from "../workspace-sandbox";
import {declinedReminder, doneReminder, newRequestReminder, type ReminderRequest} from "./signature-reminders.ts";
import {sendReminders} from "./signature-reminders-server.ts";

/** Fecha de hoy en la zona horaria de la empresa (México), formato YYYY-MM-DD. */
export const todayMx = () => new Date().toLocaleDateString("en-CA", {timeZone: "America/Mexico_City"});

export type SignatureRow = {
  id: string; fileId: string; fileName: string; kind: SignatureKind; title: string; message: string | null; status: SignatureStatus;
  requestedAt: string; requestedByName: string; dueOn: string | null; overdue: boolean;
  completedAt: string | null; typedName: string | null; cancelledAt: string | null; declinedAt: string | null; declineReason: string | null; signerId: string; signerName: string;
};

const REQUEST_COLUMNS = "id,signer_user_id,file_id,kind,title,message,file_name,requested_by,requested_at,due_on,status,completed_at,cancelled_at,declined_at,decline_reason";
type RequestDb = {
  id: string; signer_user_id: string; file_id: string; kind: SignatureKind; title: string; message: string | null; file_name: string;
  requested_by: string; requested_at: string; due_on: string | null; status: SignatureStatus; completed_at: string | null; cancelled_at: string | null; declined_at: string | null; decline_reason: string | null;
};

async function namesOf(admin: DocActor["admin"], org: string, ids: string[]): Promise<Map<string, string> | null> {
  const names = new Map<string, string>();
  const unique = [...new Set(ids)];
  if (!unique.length) return names;
  const {data, error} = await admin.from("organization_memberships").select("user_id,display_name").eq("organization_id", org).in("user_id", unique);
  if (error) return null;
  for (const p of data ?? []) names.set(String(p.user_id), String(p.display_name ?? ""));
  return names;
}

async function hydrate(admin: DocActor["admin"], org: string, rows: RequestDb[]): Promise<SignatureRow[] | null> {
  const names = await namesOf(admin, org, rows.flatMap(r => [r.requested_by, r.signer_user_id]));
  if (!names) return null;
  const ids = rows.filter(r => r.status === "COMPLETED").map(r => r.id);
  const typed = new Map<string, string | null>();
  if (ids.length) {
    const {data, error} = await admin.from("emp_doc_signatures").select("request_id,typed_name").eq("organization_id", org).in("request_id", ids);
    if (error) return null;
    for (const s of data ?? []) typed.set(String(s.request_id), (s.typed_name as string | null) ?? null);
  }
  const today = todayMx();
  return rows.map(r => ({
    id: r.id, fileId: r.file_id, fileName: r.file_name, kind: r.kind, title: r.title, message: r.message, status: r.status,
    requestedAt: r.requested_at, requestedByName: names.get(r.requested_by) ?? "—", dueOn: r.due_on, overdue: isOverdue(r.status, r.due_on, today),
    completedAt: r.completed_at, typedName: typed.get(r.id) ?? null, cancelledAt: r.cancelled_at, declinedAt: r.declined_at, declineReason: r.decline_reason,
    signerId: r.signer_user_id, signerName: names.get(r.signer_user_id) ?? "—",
  }));
}

/**
 * Pide un acuse o una firma sobre un documento del archivero de la persona. El documento queda visible para ella y
 * bloqueado (no se puede borrar ni mover como evidencia). Lo que se firma es la versión exacta (SHA-256) de hoy.
 */
export async function requestSignature(a: Access, input: {fileId: unknown; kind: unknown; title?: unknown; message?: unknown; dueOn?: unknown}): Promise<{id: string} | Failure> {
  if (!canRequestSignature(a.scope, a.actor.userId, a.target.userId)) return fail(a.target.userId === a.actor.userId ? "CANNOT_REQUEST_SELF" : "FORBIDDEN", 403);
  if (!a.target.active) return fail("NOT_FOUND", 404);
  if (!isSignatureKind(input.kind)) return fail("INVALID_KIND", 422);
  const due = parseDueOn(input.dueOn, todayMx());
  if (!due.ok) return fail("INVALID_DUE_DATE", 422);
  const f = await loadFile(a, input.fileId);
  if (!f) return fail("NOT_FOUND", 404);
  const {data: full, error: fileError} = await a.actor.admin.from("emp_doc_files").select("id,filename,sha256,visibility,locked")
    .eq("organization_id", a.actor.org).eq("owner_user_id", a.target.userId).eq("id", f.row.id).is("deleted_at", null).maybeSingle();
  if (fileError || !full) return fail("DOCUMENT_UNAVAILABLE", 503);
  const title = sanitizeTitle(input.title, String(full.filename));
  const {data: req, error} = await a.actor.admin.from("emp_doc_signature_requests").insert({
    organization_id: a.actor.org, signer_user_id: a.target.userId, file_id: String(full.id), kind: input.kind, title,
    message: sanitizeMessage(input.message), file_name: String(full.filename), file_sha256: String(full.sha256),
    requested_by: a.actor.userId, requested_by_role: a.scope === "ADMIN" ? "ADMIN" : "MANAGER", due_on: due.value,
  }).select("id").single();
  if (error || !req) return error?.message?.includes("emp_doc_sigreq_one_pending") || error?.code === "23505" ? fail("SIGNATURE_ALREADY_PENDING", 409) : fail("SIGNATURE_UNAVAILABLE", 503);
  // La persona debe poder ver el documento y nadie debe poder borrarlo mientras exista la solicitud.
  const {error: lockError} = await a.actor.admin.from("emp_doc_files").update({
    visibility: "EMPLOYEE_VISIBLE", locked: true, locked_by: a.actor.userId,
    ...(full.visibility === "EMPLOYEE_VISIBLE" ? {} : {visibility_changed_by: a.actor.userId, visibility_changed_at: new Date().toISOString()}),
  }).eq("organization_id", a.actor.org).eq("owner_user_id", a.target.userId).eq("id", String(full.id)).is("deleted_at", null);
  if (lockError) {
    await a.actor.admin.from("emp_doc_signature_requests").update({status: "CANCELLED", cancelled_by: a.actor.userId, cancelled_at: new Date().toISOString()}).eq("id", req.id);
    return fail("SIGNATURE_UNAVAILABLE", 503);
  }
  await logActivity(a, "SIGNATURE_REQUESTED", {fileId: String(full.id)}, {requestId: String(req.id), kind: input.kind, dueOn: due.value, madeVisible: full.visibility !== "EMPLOYEE_VISIBLE"});
  const notice: ReminderRequest = {id: String(req.id), organizationId: a.actor.org, signerId: a.target.userId, requesterId: a.actor.userId,
    kind: input.kind, title, status: "PENDING", requestedDay: todayMx(), dueOn: due.value};
  await sendReminders(a.actor.admin, notice, [newRequestReminder(notice)]); // best-effort: nunca bloquea la solicitud
  return {id: String(req.id)};
}

/** Firma o acusa recibo. Solo la propia persona; el SQL comprueba estado, versión del documento y nombre. */
export async function completeSignature(a: Access, requestId: unknown, input: {typedName?: unknown; consent: unknown; ip: string | null; userAgent: string | null}): Promise<{id: string} | Failure> {
  if (!isUuid(requestId)) return fail("NOT_FOUND", 404);
  if (!canSignRequest(a.scope, a.actor.userId, a.target.userId)) return fail("NOT_FOUND", 404);
  if (input.consent !== true) return fail("CONSENT_REQUIRED", 422);
  const {data: r, error: readError} = await a.actor.admin.from("emp_doc_signature_requests").select("id,kind,file_name,status")
    .eq("organization_id", a.actor.org).eq("signer_user_id", a.target.userId).eq("id", requestId).maybeSingle();
  if (readError) return fail("SIGNATURE_UNAVAILABLE", 503);
  if (!r) return fail("SIGNATURE_NOT_FOUND", 404);
  if (r.status !== "PENDING") return fail("SIGNATURE_NOT_PENDING", 409);
  const typed = r.kind === "SIGN" ? sanitizeTypedName(input.typedName) : null;
  if (r.kind === "SIGN" && !typed) return fail("SIGNATURE_NAME_REQUIRED", 422);
  const {data, error} = await a.actor.admin.rpc("emp_doc_complete_signature", {
    p_org: a.actor.org, p_request: String(r.id), p_signer: a.target.userId, p_signer_name: a.actor.displayName, p_typed_name: typed,
    p_consent_version: CONSENT_VERSION, p_consent_text: consentText(r.kind as SignatureKind, String(r.file_name)),
    p_ip: input.ip, p_user_agent: input.userAgent, p_actor_role: a.actor.role,
  });
  if (error) {
    const m = error.message ?? "";
    if (m.includes("EMP_DOC_SIGNATURE_NOT_PENDING")) return fail("SIGNATURE_NOT_PENDING", 409);
    if (m.includes("EMP_DOC_SIGNATURE_FILE_CHANGED")) return fail("SIGNATURE_FILE_CHANGED", 409);
    if (m.includes("EMP_DOC_SIGNATURE_NAME_REQUIRED")) return fail("SIGNATURE_NAME_REQUIRED", 422);
    if (m.includes("EMP_DOC_SIGNATURE_NOT_FOUND")) return fail("SIGNATURE_NOT_FOUND", 404);
    return fail("SIGNATURE_UNAVAILABLE", 503);
  }
  const {data: who} = await a.actor.admin.from("emp_doc_signature_requests").select("requested_by,title").eq("organization_id", a.actor.org).eq("id", requestId).maybeSingle();
  if (who?.requested_by && who.requested_by !== a.actor.userId) {
    const notice: ReminderRequest = {id: requestId, organizationId: a.actor.org, signerId: a.target.userId, requesterId: String(who.requested_by),
      kind: r.kind as SignatureKind, title: String(who.title), status: "COMPLETED", requestedDay: todayMx(), dueOn: null};
    await sendReminders(a.actor.admin, notice, [doneReminder(notice)]); // best-effort
  }
  return {id: String(data)};
}

/** Rechaza un acuse o una firma. Solo la propia persona y con motivo; el SQL decide si seguía pendiente. No crea evidencia de firma. */
export async function declineSignature(a: Access, requestId: unknown, input: {reason: unknown}): Promise<{id: string} | Failure> {
  if (!isUuid(requestId)) return fail("NOT_FOUND", 404);
  if (!canSignRequest(a.scope, a.actor.userId, a.target.userId)) return fail("NOT_FOUND", 404);
  const reason = sanitizeDeclineReason(input.reason);
  if (!reason) return fail("SIGNATURE_REASON_REQUIRED", 422);
  const {data: r, error: readError} = await a.actor.admin.from("emp_doc_signature_requests").select("id,kind,title,status,requested_by")
    .eq("organization_id", a.actor.org).eq("signer_user_id", a.target.userId).eq("id", requestId).maybeSingle();
  if (readError) return fail("SIGNATURE_UNAVAILABLE", 503);
  if (!r) return fail("SIGNATURE_NOT_FOUND", 404);
  if (!canDeclineRequest(a.scope, a.actor.userId, a.target.userId, r.status as SignatureStatus)) return fail("SIGNATURE_NOT_PENDING", 409);
  const {data, error} = await a.actor.admin.rpc("emp_doc_decline_signature", {
    p_org: a.actor.org, p_request: String(r.id), p_signer: a.target.userId, p_reason: reason, p_actor_role: a.actor.role,
  });
  if (error) {
    const m = error.message ?? "";
    if (m.includes("EMP_DOC_SIGNATURE_NOT_PENDING")) return fail("SIGNATURE_NOT_PENDING", 409);
    if (m.includes("EMP_DOC_SIGNATURE_REASON_REQUIRED")) return fail("SIGNATURE_REASON_REQUIRED", 422);
    if (m.includes("EMP_DOC_SIGNATURE_NOT_FOUND")) return fail("SIGNATURE_NOT_FOUND", 404);
    return fail("SIGNATURE_UNAVAILABLE", 503);
  }
  if (r.requested_by !== a.actor.userId) {
    const notice: ReminderRequest = {id: String(r.id), organizationId: a.actor.org, signerId: a.target.userId, requesterId: String(r.requested_by),
      kind: r.kind as SignatureKind, title: String(r.title), status: "DECLINED", requestedDay: todayMx(), dueOn: null};
    await sendReminders(a.actor.admin, notice, [declinedReminder(notice)]); // best-effort
  }
  return {id: String(data)};
}

/** Cancela una solicitud pendiente. El documento queda bloqueado: gestión decide si lo desbloquea. */
export async function cancelSignature(a: Access, requestId: unknown): Promise<{ok: true} | Failure> {
  if (!isUuid(requestId)) return fail("NOT_FOUND", 404);
  const {data: r, error} = await a.actor.admin.from("emp_doc_signature_requests").select("id,status,file_id")
    .eq("organization_id", a.actor.org).eq("signer_user_id", a.target.userId).eq("id", requestId).maybeSingle();
  if (error) return fail("SIGNATURE_UNAVAILABLE", 503);
  if (!r) return fail("SIGNATURE_NOT_FOUND", 404);
  if (!canCancelRequest(a.scope, r.status as SignatureStatus)) return fail(r.status === "PENDING" ? "FORBIDDEN" : "SIGNATURE_NOT_PENDING", r.status === "PENDING" ? 403 : 409);
  const {data: closed, error: upError} = await a.actor.admin.from("emp_doc_signature_requests")
    .update({status: "CANCELLED", cancelled_by: a.actor.userId, cancelled_at: new Date().toISOString()})
    .eq("organization_id", a.actor.org).eq("id", r.id).eq("status", "PENDING").select("id");
  if (upError) return fail("SIGNATURE_UNAVAILABLE", 503);
  // Si la persona firmó o rechazó en ese instante, su decisión gana: no se registra una cancelación que no ocurrió.
  if (!closed?.length) return fail("SIGNATURE_NOT_PENDING", 409);
  await logActivity(a, "SIGNATURE_CANCELLED", {fileId: String(r.file_id)}, {requestId: String(r.id)});
  return {ok: true};
}

/** Solicitudes del archivero de una persona: ella ve las suyas; gestión ve todas las de esa persona. */
export async function listSignatures(a: Access): Promise<SignatureRow[] | {error: string}> {
  const {data, error} = await a.actor.admin.from("emp_doc_signature_requests").select(REQUEST_COLUMNS)
    .eq("organization_id", a.actor.org).eq("signer_user_id", a.target.userId).order("requested_at", {ascending: false}).limit(200);
  if (error) return {error: "SIGNATURES_UNAVAILABLE"};
  const rows = await hydrate(a.actor.admin, a.actor.org, (data ?? []) as RequestDb[]);
  return rows ?? {error: "SIGNATURES_UNAVAILABLE"};
}

export type SignaturesOverview = {mine: SignatureRow[]; team: SignatureRow[]; canManage: boolean};

/**
 * Vista para /documentos/firmas: lo que tengo pendiente yo, y (si soy gestión) las pendientes de mi alcance.
 * Admin: toda la empresa; team leader: solo su equipo directo (reports_to = su user_id), sin jerarquía.
 */
export async function signaturesOverview(actor: DocActor): Promise<SignaturesOverview | {error: string}> {
  const isAdmin = actor.role === "owner" || actor.role === "admin", isLeader = actor.role === "manager" || actor.role === "supervisor";
  const {data: mineData, error: mineError} = await actor.admin.from("emp_doc_signature_requests").select(REQUEST_COLUMNS)
    .eq("organization_id", actor.org).eq("signer_user_id", actor.userId).order("requested_at", {ascending: false}).limit(100);
  if (mineError) return {error: "SIGNATURES_UNAVAILABLE"};
  let teamRows: RequestDb[] = [];
  if (isAdmin || isLeader) {
    let scopeIds: string[] | null = null;
    if (!isAdmin) {
      const {data: reports, error} = await actor.admin.from("organization_memberships").select("user_id")
        .eq("organization_id", actor.org).eq("active", true).eq("reports_to", actor.userId).neq("user_id", actor.userId).limit(1000);
      if (error) return {error: "SIGNATURES_UNAVAILABLE"};
      scopeIds = (reports ?? []).map(r => String(r.user_id));
    }
    if (!scopeIds || scopeIds.length) {
      let q = actor.admin.from("emp_doc_signature_requests").select(REQUEST_COLUMNS).eq("organization_id", actor.org).neq("signer_user_id", actor.userId)
        .order("requested_at", {ascending: false}).limit(300);
      if (scopeIds) q = q.in("signer_user_id", scopeIds);
      const {data, error} = await q;
      if (error) return {error: "SIGNATURES_UNAVAILABLE"};
      teamRows = (data ?? []) as RequestDb[];
    }
  }
  const [mine, team] = await Promise.all([hydrate(actor.admin, actor.org, (mineData ?? []) as RequestDb[]), hydrate(actor.admin, actor.org, teamRows)]);
  if (!mine || !team) return {error: "SIGNATURES_UNAVAILABLE"};
  return {mine, team, canManage: isAdmin || isLeader};
}

export type Receipt = {
  requestId: string; kind: SignatureKind; title: string; fileName: string; sha256: string; signerName: string; typedName: string | null;
  signedAt: string; consentVersion: string; consentText: string; method: string; requestedByName: string; requestedAt: string;
};

/**
 * Comprobante de una solicitud COMPLETADA. Lo ve la propia persona y quien tiene acceso a su archivero (admin, o su team
 * leader directo). No incluye IP ni agente de usuario: esa evidencia queda guardada pero no se muestra en el comprobante.
 */
export async function getReceipt(actor: DocActor, requestId: unknown): Promise<Receipt | null> {
  if (!isUuid(requestId)) return null;
  const {data: r} = await actor.admin.from("emp_doc_signature_requests").select("id,signer_user_id,title,file_name,requested_by,requested_at,status")
    .eq("organization_id", actor.org).eq("id", requestId).maybeSingle();
  if (!r || r.status !== "COMPLETED") return null;
  const access = await resolveAccess(actor, String(r.signer_user_id));
  if (!access) return null;
  const {data: sig} = await actor.admin.from("emp_doc_signatures")
    .select("kind,file_sha256,signer_display_name,typed_name,consent_version,consent_text,method,signed_at")
    .eq("organization_id", actor.org).eq("request_id", String(r.id)).maybeSingle();
  if (!sig) return null;
  const names = await namesOf(actor.admin, actor.org, [String(r.requested_by)]);
  return {
    requestId: String(r.id), kind: sig.kind as SignatureKind, title: String(r.title), fileName: String(r.file_name), sha256: String(sig.file_sha256),
    signerName: String(sig.signer_display_name), typedName: (sig.typed_name as string | null) ?? null, signedAt: String(sig.signed_at),
    consentVersion: String(sig.consent_version), consentText: String(sig.consent_text), method: String(sig.method),
    requestedByName: names?.get(String(r.requested_by)) ?? "—", requestedAt: String(r.requested_at),
  };
}
