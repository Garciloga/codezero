import "server-only";
/**
 * Capa de servidor del Archivero de documentos.
 *
 * - Incluido en todos los planes: autoriza por membresía activa de la empresa, NO por un derecho comercial.
 * - Las tablas no tienen acceso para anon/authenticated: todo pasa por aquí con service role DESPUÉS de comprobar
 *   sesión, empresa, rol, equipo directo (organization_memberships.reports_to) y visibilidad, en cada llamada.
 * - "No existe" y "sin acceso" responden igual (404) para no revelar la existencia de archiveros ajenos.
 * - Subida en dos pasos (URL firmada + verificación): el archivo grande nunca pasa por el cuerpo de la función,
 *   y antes de aceptarlo se verifica tamaño por rol, firma de bytes, extensión y SHA-256 en servidor.
 */
import {createHash, randomUUID} from "node:crypto";
import {createAdminSupabase} from "../admin";
import {companyContext} from "../company-server";
import {consumeRateLimit} from "../rate-limit";
import {isTrustedBrowserRequest} from "../security";
import {isUuid} from "../workspace-sandbox";
import {
  ALLOWED, ALLOWED_MIME_TYPES, MAX_FOLDER_DEPTH, SIGNED_DOWNLOAD_SECONDS, canDeleteFile, canLock, canManageFolders,
  canMoveFile, canOpenArchive, canRenameFile, canSeeFile, canSetVisibility, canUpload, extensionMatches, initialVisibility,
  maxUploadBytes, objectPathFor, sanitizeFilename, sanitizeFolderName, sanitizeNote, scopeOf, sniffKind,
  uploaderRole, type Actor, type MemberRole, type Scope, type Visibility,
} from "./policy.ts";

export const BUCKET = "employee-documents";
type Admin = ReturnType<typeof createAdminSupabase>;
export const json = (body: unknown, status = 200) =>
  Response.json(body, {status, headers: {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"}});
export {isUuid};

export type DocActor = {admin: Admin; userId: string; org: string; role: MemberRole; displayName: string};
export type Access = {actor: DocActor; policyActor: Actor; scope: Scope; target: {userId: string; displayName: string; reportsTo: string | null; active: boolean}};

const ROLES: MemberRole[] = ["owner", "admin", "manager", "supervisor", "learner"];

/** Sesión + membresía activa. `rate` limita por usuario; las mutaciones exigen Origin de confianza. */
export async function documentsActor(req: Request | null, org: unknown, opts: {mutating: boolean; rate?: [string, number]}): Promise<{error: Response} | DocActor> {
  if (opts.mutating && req && !isTrustedBrowserRequest(req)) return {error: json({error: "INVALID_ORIGIN"}, 403)};
  if (!isUuid(org)) return {error: json({error: "NOT_FOUND"}, 404)};
  const ctx = await companyContext(org);
  if (!ctx) return {error: json({error: "NOT_FOUND"}, 404)};
  const role = ctx.membership.role as MemberRole;
  if (!ROLES.includes(role)) return {error: json({error: "NOT_FOUND"}, 404)};
  if (opts.rate) {
    const r = await consumeRateLimit(`${opts.rate[0]}:${ctx.user.id}`, opts.rate[1], 600);
    if (!r.allowed) return {error: json({error: "RATE_LIMITED"}, 429)};
  }
  const admin = createAdminSupabase();
  const {data: me} = await admin.from("organization_memberships").select("display_name")
    .eq("organization_id", org).eq("user_id", ctx.user.id).eq("active", true).maybeSingle();
  if (!me) return {error: json({error: "NOT_FOUND"}, 404)};
  return {admin, userId: ctx.user.id, org, role, displayName: String(me.display_name ?? "")};
}

/** Alcance del actor sobre el archivero de `targetUserId`. null = sin acceso (indistinguible de "no existe"). */
export async function resolveAccess(actor: DocActor, targetUserId: unknown): Promise<Access | null> {
  if (!isUuid(targetUserId)) return null;
  const {data: t, error} = await actor.admin.from("organization_memberships")
    .select("user_id,display_name,reports_to,active").eq("organization_id", actor.org).eq("user_id", targetUserId).maybeSingle();
  if (error || !t) return null;
  const target = {userId: String(t.user_id), displayName: String(t.display_name ?? ""), reportsTo: (t.reports_to as string | null) ?? null, active: t.active === true};
  const policyActor: Actor = {userId: actor.userId, role: actor.role};
  const scope = scopeOf(policyActor, target);
  if (!canOpenArchive(scope)) return null;
  return {actor, policyActor, scope, target};
}

export type FolderRow = {id: string; parent_id: string | null; name: string; sort_order: number; created_at: string};
export type FileRow = {
  id: string; folder_id: string | null; filename: string; mime_type: string; byte_size: number; uploaded_by: string;
  uploaded_by_role: "EMPLOYEE" | "MANAGER" | "ADMIN"; visibility: Visibility; locked: boolean; note: string | null;
  expires_on: string | null; created_at: string;
};
/** Contrato de RR. HH. mostrado en solo lectura; el archivo vive en su bucket y se descarga por su propia ruta. */
export type ContractDoc = {id: string; filename: string; byte_size: number; created_at: string};
export type ArchiveView = {
  owner: {userId: string; displayName: string}; scope: Scope; folders: FolderRow[]; contracts: ContractDoc[];
  files: (FileRow & {uploadedByName: string; canDelete: boolean})[];
  can: {upload: boolean; manageFolders: boolean; setVisibility: boolean; lock: boolean; maxUploadBytes: number};
};

const FILE_COLUMNS = "id,folder_id,filename,mime_type,byte_size,uploaded_by,uploaded_by_role,visibility,locked,note,expires_on,created_at";
const LIST_LIMIT = 2000;

/**
 * Contratos de RR. HH. de la persona, solo lectura y sin duplicar archivos. Mismo criterio que
 * /api/hr/employee-contracts/document: solo la propia persona y la administración (owner/admin).
 * El team leader NO los ve aquí, igual que no los ve en RR. HH. Falla cerrado (error => lista vacía y se avisa).
 */
async function loadContractDocs(a: Access): Promise<ContractDoc[] | null> {
  const isAdmin = a.actor.role === "owner" || a.actor.role === "admin";
  if (!(a.scope === "SELF" || (a.scope === "ADMIN" && isAdmin))) return [];
  const {data: contracts, error} = await a.actor.admin.from("hr_employee_contracts").select("id")
    .eq("organization_id", a.actor.org).eq("user_id", a.target.userId).limit(200);
  if (error) return null;
  if (!contracts?.length) return [];
  const {data: docs, error: docsError} = await a.actor.admin.from("hr_employee_contract_documents").select("id,filename,byte_size,created_at")
    .eq("organization_id", a.actor.org).in("contract_id", contracts.map(c => c.id)).order("created_at", {ascending: false}).limit(500);
  if (docsError) return null;
  return (docs ?? []).map(d => ({id: String(d.id), filename: String(d.filename), byte_size: Number(d.byte_size), created_at: String(d.created_at)}));
}

/** Archivero de una persona, ya filtrado por lo que este actor puede ver. Falla cerrado ante error o truncado. */
export async function loadArchive(access: Access): Promise<ArchiveView | {error: string}> {
  const {actor, scope, target, policyActor} = access;
  const [folders, files, contracts] = await Promise.all([
    actor.admin.from("emp_doc_folders").select("id,parent_id,name,sort_order,created_at").eq("organization_id", actor.org)
      .eq("owner_user_id", target.userId).is("archived_at", null).order("sort_order").order("name").limit(LIST_LIMIT),
    actor.admin.from("emp_doc_files").select(FILE_COLUMNS).eq("organization_id", actor.org)
      .eq("owner_user_id", target.userId).is("deleted_at", null).order("created_at", {ascending: false}).limit(LIST_LIMIT),
    loadContractDocs(access),
  ]);
  if (folders.error || files.error || contracts === null) return {error: "ARCHIVE_UNAVAILABLE"};
  if ((folders.data?.length ?? 0) >= LIST_LIMIT || (files.data?.length ?? 0) >= LIST_LIMIT) return {error: "ARCHIVE_TOO_LARGE"};
  const visible = ((files.data ?? []) as FileRow[]).filter(f =>
    canSeeFile(scope, policyActor, {uploadedBy: f.uploaded_by, visibility: f.visibility, locked: f.locked}));
  const ids = [...new Set(visible.map(f => f.uploaded_by))];
  const names = new Map<string, string>();
  if (ids.length) {
    const {data: people, error} = await actor.admin.from("organization_memberships").select("user_id,display_name")
      .eq("organization_id", actor.org).in("user_id", ids);
    if (error) return {error: "ARCHIVE_UNAVAILABLE"};
    for (const p of people ?? []) names.set(String(p.user_id), String(p.display_name ?? ""));
  }
  return {
    owner: {userId: target.userId, displayName: target.displayName}, scope,
    folders: (folders.data ?? []) as FolderRow[], contracts,
    files: visible.map(f => ({
      ...f, uploadedByName: names.get(f.uploaded_by) ?? "—",
      canDelete: canDeleteFile(scope, policyActor, {uploadedBy: f.uploaded_by, visibility: f.visibility, locked: f.locked}),
    })),
    can: {
      upload: canUpload(scope), manageFolders: canManageFolders(scope), setVisibility: canSetVisibility(scope),
      lock: canLock(scope), maxUploadBytes: maxUploadBytes(actor.role),
    },
  };
}

export type ActionName = "UPLOADED" | "DOWNLOADED" | "VISIBILITY_CHANGED" | "LOCKED" | "UNLOCKED" | "MOVED" | "RENAMED" | "DELETED" | "FOLDER_CREATED" | "FOLDER_RENAMED" | "FOLDER_ARCHIVED"
  | "SIGNATURE_REQUESTED" | "SIGNATURE_CANCELLED" | "SIGNED" | "ACKNOWLEDGED" | "SIGNATURE_DECLINED";
export async function logActivity(a: Access, action: ActionName, ids: {fileId?: string; folderId?: string}, detail: Record<string, unknown> = {}) {
  const {error} = await a.actor.admin.from("emp_doc_activity").insert({
    organization_id: a.actor.org, owner_user_id: a.target.userId, actor_id: a.actor.userId, actor_role: a.actor.role,
    action, file_id: ids.fileId ?? null, folder_id: ids.folderId ?? null, detail,
  });
  return !error;
}

export type Failure = {error: string; status: number};
export const fail = (error: string, status = 400): Failure => ({error, status});
export const isFailure = (v: unknown): v is Failure => !!v && typeof v === "object" && "error" in v && "status" in v;

async function folderOf(a: Access, folderId: unknown) {
  if (folderId === null || folderId === undefined || folderId === "") return {id: null as string | null, parent: null as string | null};
  if (!isUuid(folderId)) return null;
  const {data} = await a.actor.admin.from("emp_doc_folders").select("id,parent_id,archived_at").eq("organization_id", a.actor.org)
    .eq("owner_user_id", a.target.userId).eq("id", folderId).maybeSingle();
  if (!data || data.archived_at) return null;
  return {id: String(data.id), parent: (data.parent_id as string | null) ?? null};
}

async function folderDepth(a: Access, parentId: string | null): Promise<number | null> {
  let depth = 1, cursor = parentId;
  while (cursor) {
    depth++;
    if (depth > MAX_FOLDER_DEPTH + 1) return depth;
    const {data, error} = await a.actor.admin.from("emp_doc_folders").select("parent_id").eq("organization_id", a.actor.org).eq("id", cursor).maybeSingle();
    if (error || !data) return null;
    cursor = (data.parent_id as string | null) ?? null;
  }
  return depth;
}

const mapFolderError = (message: string | undefined): Failure => {
  if (message?.includes("EMP_DOC_FOLDER_TOO_DEEP")) return fail("FOLDER_TOO_DEEP", 422);
  if (message?.includes("EMP_DOC_FOLDER_CYCLE")) return fail("FOLDER_CYCLE", 422);
  if (message?.includes("emp_doc_folders_unique_name") || message?.includes("duplicate key")) return fail("FOLDER_EXISTS", 409);
  return fail("FOLDER_UNAVAILABLE", 503);
};

export async function createFolder(a: Access, input: {name: unknown; parentId?: unknown}): Promise<{id: string} | Failure> {
  if (!canManageFolders(a.scope)) return fail("FORBIDDEN", 403);
  const name = sanitizeFolderName(input.name);
  if (!name) return fail("INVALID_NAME", 422);
  const parent = await folderOf(a, input.parentId);
  if (!parent) return fail("FOLDER_NOT_FOUND", 404);
  const depth = await folderDepth(a, parent.id);
  if (depth === null) return fail("FOLDER_UNAVAILABLE", 503);
  if (depth > MAX_FOLDER_DEPTH) return fail("FOLDER_TOO_DEEP", 422);
  const {data, error} = await a.actor.admin.from("emp_doc_folders").insert({
    organization_id: a.actor.org, owner_user_id: a.target.userId, parent_id: parent.id, name, created_by: a.actor.userId,
  }).select("id").single();
  if (error || !data) return mapFolderError(error?.message);
  await logActivity(a, "FOLDER_CREATED", {folderId: String(data.id)}, {name, parentId: parent.id});
  return {id: String(data.id)};
}

export async function renameFolder(a: Access, folderId: unknown, name: unknown): Promise<{ok: true} | Failure> {
  if (!canManageFolders(a.scope)) return fail("FORBIDDEN", 403);
  const clean = sanitizeFolderName(name);
  if (!clean) return fail("INVALID_NAME", 422);
  const f = await folderOf(a, folderId);
  if (!f?.id) return fail("FOLDER_NOT_FOUND", 404);
  const {error} = await a.actor.admin.from("emp_doc_folders").update({name: clean})
    .eq("organization_id", a.actor.org).eq("owner_user_id", a.target.userId).eq("id", f.id);
  if (error) return mapFolderError(error.message);
  await logActivity(a, "FOLDER_RENAMED", {folderId: f.id}, {name: clean});
  return {ok: true};
}

/** Solo se archiva una carpeta vacía (sin documentos activos ni subcarpetas). */
export async function archiveFolder(a: Access, folderId: unknown): Promise<{ok: true} | Failure> {
  if (!canManageFolders(a.scope)) return fail("FORBIDDEN", 403);
  const f = await folderOf(a, folderId);
  if (!f?.id) return fail("FOLDER_NOT_FOUND", 404);
  const [files, subs] = await Promise.all([
    a.actor.admin.from("emp_doc_files").select("id", {count: "exact", head: true}).eq("organization_id", a.actor.org).eq("folder_id", f.id).is("deleted_at", null),
    a.actor.admin.from("emp_doc_folders").select("id", {count: "exact", head: true}).eq("organization_id", a.actor.org).eq("parent_id", f.id).is("archived_at", null),
  ]);
  if (files.error || subs.error) return fail("FOLDER_UNAVAILABLE", 503);
  if ((files.count ?? 0) > 0 || (subs.count ?? 0) > 0) return fail("FOLDER_NOT_EMPTY", 409);
  const {error} = await a.actor.admin.from("emp_doc_folders").update({archived_at: new Date().toISOString()})
    .eq("organization_id", a.actor.org).eq("owner_user_id", a.target.userId).eq("id", f.id);
  if (error) return fail("FOLDER_UNAVAILABLE", 503);
  await logActivity(a, "FOLDER_ARCHIVED", {folderId: f.id});
  return {ok: true};
}

// ------------------------------------------------------------------ Subida en dos pasos

const mimeForExtension = (filename: string): string | null => {
  const ext = filename.slice(filename.lastIndexOf(".") + 1).toLowerCase();
  for (const a of Object.values(ALLOWED)) if ((a.ext as readonly string[]).includes(ext)) return a.mime;
  return null;
};

/** Paso 1: valida y emite una URL firmada de subida (un solo uso) + registro pendiente de 30 minutos. */
export async function prepareUpload(a: Access, input: {filename: unknown; size: unknown; folderId?: unknown; visibility?: unknown; note?: unknown}): Promise<
  {pendingId: string; path: string; signedUrl: string; maxBytes: number; contentType: string} | Failure> {
  if (!canUpload(a.scope)) return fail("FORBIDDEN", 403);
  const filename = typeof input.filename === "string" ? sanitizeFilename(input.filename) : null;
  if (!filename) return fail("INVALID_FILENAME", 422);
  const declaredMime = mimeForExtension(filename);
  if (!declaredMime || !ALLOWED_MIME_TYPES.includes(declaredMime)) return fail("UNSUPPORTED_FILE", 415);
  const size = typeof input.size === "number" && Number.isFinite(input.size) ? Math.floor(input.size) : 0;
  const cap = maxUploadBytes(a.actor.role);
  if (size < 1) return fail("EMPTY_FILE", 422);
  if (size > cap) return fail("FILE_TOO_LARGE", 413);
  const folder = await folderOf(a, input.folderId);
  if (!folder) return fail("FOLDER_NOT_FOUND", 404);
  const requested = input.visibility === "EMPLOYEE_VISIBLE" || input.visibility === "MANAGEMENT_ONLY" ? (input.visibility as Visibility) : null;
  const visibility = initialVisibility(a.scope, requested);
  const note = sanitizeNote(input.note);
  const id = randomUUID();
  const path = objectPathFor(a.actor.org, a.target.userId, id);
  // Limpieza oportunista de subidas vencidas del mismo usuario (el objeto nunca se validó).
  const {data: stale} = await a.actor.admin.from("emp_doc_pending_uploads").select("id,object_path")
    .eq("organization_id", a.actor.org).eq("uploaded_by", a.actor.userId).lt("expires_at", new Date().toISOString()).limit(20);
  if (stale?.length) {
    await a.actor.admin.storage.from(BUCKET).remove(stale.map(s => String(s.object_path))).catch(() => null);
    await a.actor.admin.from("emp_doc_pending_uploads").delete().in("id", stale.map(s => s.id));
  }
  const {data: pending, error: pendingError} = await a.actor.admin.from("emp_doc_pending_uploads").insert({
    id, organization_id: a.actor.org, owner_user_id: a.target.userId, folder_id: folder.id, object_path: path, filename,
    declared_mime: declaredMime, declared_size: size, visibility, note, uploaded_by: a.actor.userId, uploaded_by_role: uploaderRole(a.actor.role),
  }).select("id").single();
  if (pendingError || !pending) return fail("UPLOAD_UNAVAILABLE", 503);
  const {data, error} = await a.actor.admin.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data?.signedUrl) {
    await a.actor.admin.from("emp_doc_pending_uploads").delete().eq("id", id);
    return fail("UPLOAD_UNAVAILABLE", 503);
  }
  return {pendingId: id, path, signedUrl: data.signedUrl, maxBytes: cap, contentType: declaredMime};
}

/** Paso 2: verifica el objeto subido (tamaño por rol, firma de bytes, extensión, SHA-256) y lo registra. */
export async function completeUpload(a: Access, pendingId: unknown): Promise<{id: string} | Failure> {
  if (!isUuid(pendingId)) return fail("NOT_FOUND", 404);
  const bucket = a.actor.admin.storage.from(BUCKET);
  const {data: p} = await a.actor.admin.from("emp_doc_pending_uploads").select("*").eq("organization_id", a.actor.org).eq("id", pendingId).maybeSingle();
  // Solo quien preparó la subida puede completarla, y solo para el archivero para el que se preparó.
  if (!p || p.uploaded_by !== a.actor.userId || p.owner_user_id !== a.target.userId) return fail("NOT_FOUND", 404);
  const discard = async () => {
    await bucket.remove([String(p.object_path)]).catch(() => null);
    await a.actor.admin.from("emp_doc_pending_uploads").delete().eq("id", p.id);
  };
  if (Date.parse(String(p.expires_at)) < Date.now()) { await discard(); return fail("UPLOAD_EXPIRED", 410); }
  if (!canUpload(a.scope)) { await discard(); return fail("FORBIDDEN", 403); }
  const folder = await folderOf(a, p.folder_id);
  if (!folder) { await discard(); return fail("FOLDER_NOT_FOUND", 404); }
  const dl = await bucket.download(String(p.object_path));
  if (dl.error || !dl.data) return fail("UPLOAD_NOT_FOUND", 404);
  const cap = maxUploadBytes(a.actor.role);
  if (dl.data.size < 1) { await discard(); return fail("EMPTY_FILE", 422); }
  if (dl.data.size > cap) { await discard(); return fail("FILE_TOO_LARGE", 413); }
  const bytes = new Uint8Array(await dl.data.arrayBuffer());
  const kind = sniffKind(bytes, String(p.filename));
  if (!kind || !extensionMatches(kind, String(p.filename)) || ALLOWED[kind].mime !== p.declared_mime) {
    await discard();
    return fail("UNSUPPORTED_FILE", 415);
  }
  const sha = createHash("sha256").update(bytes).digest("hex");
  const {data: file, error} = await a.actor.admin.from("emp_doc_files").insert({
    id: p.id, organization_id: a.actor.org, owner_user_id: a.target.userId, folder_id: folder.id, object_path: p.object_path,
    filename: p.filename, mime_type: ALLOWED[kind].mime, byte_size: bytes.length, sha256: sha, uploaded_by: a.actor.userId,
    uploaded_by_role: p.uploaded_by_role, visibility: p.visibility, note: p.note,
  }).select("id").single();
  if (error || !file) { await discard(); return fail("UPLOAD_UNAVAILABLE", 503); }
  await a.actor.admin.from("emp_doc_pending_uploads").delete().eq("id", p.id);
  await logActivity(a, "UPLOADED", {fileId: String(file.id), folderId: folder.id ?? undefined},
    {filename: p.filename, bytes: bytes.length, sha256: sha, visibility: p.visibility});
  return {id: String(file.id)};
}

// ------------------------------------------------------------------ Archivos

export async function loadFile(a: Access, fileId: unknown) {
  if (!isUuid(fileId)) return null;
  const {data} = await a.actor.admin.from("emp_doc_files").select("*").eq("organization_id", a.actor.org)
    .eq("owner_user_id", a.target.userId).eq("id", fileId).is("deleted_at", null).maybeSingle();
  if (!data) return null;
  const facts = {uploadedBy: String(data.uploaded_by), visibility: data.visibility as Visibility, locked: data.locked === true};
  // Si el actor no puede verlo, responde igual que si no existiera.
  if (!canSeeFile(a.scope, a.policyActor, facts)) return null;
  return {row: data as Record<string, unknown> & {id: string; filename: string; object_path: string; folder_id: string | null; visibility: Visibility; locked: boolean}, facts};
}

/** URL firmada de vida corta (60 s) con la descarga registrada en bitácora. */
export async function signedDownload(a: Access, fileId: unknown): Promise<{url: string} | Failure> {
  const f = await loadFile(a, fileId);
  if (!f) return fail("NOT_FOUND", 404);
  const {data, error} = await a.actor.admin.storage.from(BUCKET).createSignedUrl(f.row.object_path, SIGNED_DOWNLOAD_SECONDS, {download: f.row.filename});
  if (error || !data?.signedUrl) return fail("DOCUMENT_UNAVAILABLE", 503);
  await logActivity(a, "DOWNLOADED", {fileId: f.row.id});
  return {url: data.signedUrl};
}

export type FilePatch = {visibility?: unknown; locked?: unknown; folderId?: unknown; filename?: unknown; note?: unknown};
export async function updateFile(a: Access, fileId: unknown, patch: FilePatch): Promise<{ok: true} | Failure> {
  const f = await loadFile(a, fileId);
  if (!f) return fail("NOT_FOUND", 404);
  const update: Record<string, unknown> = {};
  const events: {action: ActionName; detail: Record<string, unknown>}[] = [];
  const now = new Date().toISOString();
  if (patch.visibility !== undefined) {
    if (!canSetVisibility(a.scope)) return fail("FORBIDDEN", 403);
    if (patch.visibility !== "EMPLOYEE_VISIBLE" && patch.visibility !== "MANAGEMENT_ONLY") return fail("INVALID_VISIBILITY", 422);
    if (patch.visibility !== f.row.visibility) {
      Object.assign(update, {visibility: patch.visibility, visibility_changed_by: a.actor.userId, visibility_changed_at: now});
      events.push({action: "VISIBILITY_CHANGED", detail: {from: f.row.visibility, to: patch.visibility}});
    }
  }
  if (patch.locked !== undefined) {
    if (!canLock(a.scope)) return fail("FORBIDDEN", 403);
    if (typeof patch.locked !== "boolean") return fail("INVALID_LOCK", 422);
    if (patch.locked !== f.row.locked) {
      Object.assign(update, {locked: patch.locked, locked_by: patch.locked ? a.actor.userId : null});
      events.push({action: patch.locked ? "LOCKED" : "UNLOCKED", detail: {}});
    }
  }
  if (patch.folderId !== undefined) {
    if (!canMoveFile(a.scope)) return fail("FORBIDDEN", 403);
    const folder = await folderOf(a, patch.folderId);
    if (!folder) return fail("FOLDER_NOT_FOUND", 404);
    if (folder.id !== f.row.folder_id) {
      update.folder_id = folder.id;
      events.push({action: "MOVED", detail: {from: f.row.folder_id, to: folder.id}});
    }
  }
  if (patch.filename !== undefined) {
    if (!canRenameFile(a.scope)) return fail("FORBIDDEN", 403);
    const name = typeof patch.filename === "string" ? sanitizeFilename(patch.filename) : null;
    if (!name) return fail("INVALID_FILENAME", 422);
    // La extensión no cambia: el tipo ya fue verificado por firma de bytes.
    const oldExt = f.row.filename.slice(f.row.filename.lastIndexOf(".") + 1).toLowerCase();
    const newExt = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
    if (oldExt !== newExt) return fail("EXTENSION_CHANGE_NOT_ALLOWED", 422);
    if (name !== f.row.filename) {
      update.filename = name;
      events.push({action: "RENAMED", detail: {from: f.row.filename, to: name}});
    }
  }
  if (patch.note !== undefined) {
    if (!canRenameFile(a.scope)) return fail("FORBIDDEN", 403);
    update.note = sanitizeNote(patch.note);
  }
  if (!Object.keys(update).length) return {ok: true};
  const {error} = await a.actor.admin.from("emp_doc_files").update(update)
    .eq("organization_id", a.actor.org).eq("owner_user_id", a.target.userId).eq("id", f.row.id).is("deleted_at", null);
  if (error) return fail("DOCUMENT_UNAVAILABLE", 503);
  for (const e of events) await logActivity(a, e.action, {fileId: f.row.id}, e.detail);
  return {ok: true};
}

/** Publicar u ocultar varios documentos de la MISMA persona. Hasta 100 por llamada. */
export async function setVisibilityBatch(a: Access, fileIds: unknown, visibility: unknown): Promise<{updated: number} | Failure> {
  if (!canSetVisibility(a.scope)) return fail("FORBIDDEN", 403);
  if (visibility !== "EMPLOYEE_VISIBLE" && visibility !== "MANAGEMENT_ONLY") return fail("INVALID_VISIBILITY", 422);
  if (!Array.isArray(fileIds) || fileIds.length < 1 || fileIds.length > 100 || !fileIds.every(isUuid)) return fail("INVALID_SELECTION", 422);
  const ids = [...new Set(fileIds as string[])];
  const {data, error} = await a.actor.admin.from("emp_doc_files").select("id,visibility").eq("organization_id", a.actor.org)
    .eq("owner_user_id", a.target.userId).in("id", ids).is("deleted_at", null);
  if (error) return fail("DOCUMENT_UNAVAILABLE", 503);
  // Todos los ids deben existir en este archivero; si no, no se cambia nada.
  if ((data?.length ?? 0) !== ids.length) return fail("NOT_FOUND", 404);
  const changing = (data ?? []).filter(r => r.visibility !== visibility).map(r => String(r.id));
  if (!changing.length) return {updated: 0};
  const {error: upError} = await a.actor.admin.from("emp_doc_files").update({
    visibility, visibility_changed_by: a.actor.userId, visibility_changed_at: new Date().toISOString(),
  }).eq("organization_id", a.actor.org).eq("owner_user_id", a.target.userId).in("id", changing).is("deleted_at", null);
  if (upError) return fail("DOCUMENT_UNAVAILABLE", 503);
  for (const id of changing) await logActivity(a, "VISIBILITY_CHANGED", {fileId: id}, {to: visibility, batch: true});
  return {updated: changing.length};
}

/** Borrado lógico. El objeto físico se conserva según la política de retención (1 año tras la baja de la cuenta). */
export async function deleteFile(a: Access, fileId: unknown): Promise<{ok: true} | Failure> {
  const f = await loadFile(a, fileId);
  if (!f) return fail("NOT_FOUND", 404);
  if (!canDeleteFile(a.scope, a.policyActor, f.facts)) return fail(f.facts.locked ? "DOCUMENT_LOCKED" : "FORBIDDEN", 403);
  // Un documento con solicitud de firma (pendiente o resuelta) es evidencia: no se elimina, ni siquiera por gestión.
  const {count, error: sigError} = await a.actor.admin.from("emp_doc_signature_requests").select("id", {count: "exact", head: true})
    .eq("organization_id", a.actor.org).eq("file_id", f.row.id).in("status", ["PENDING", "COMPLETED", "DECLINED"]);
  if (sigError) return fail("DOCUMENT_UNAVAILABLE", 503);
  if ((count ?? 0) > 0) return fail("DOCUMENT_HAS_SIGNATURES", 409);
  const {error} = await a.actor.admin.from("emp_doc_files").update({deleted_at: new Date().toISOString(), deleted_by: a.actor.userId})
    .eq("organization_id", a.actor.org).eq("owner_user_id", a.target.userId).eq("id", f.row.id).is("deleted_at", null);
  if (error) return fail("DOCUMENT_UNAVAILABLE", 503);
  await logActivity(a, "DELETED", {fileId: f.row.id}, {filename: f.row.filename});
  return {ok: true};
}

// ------------------------------------------------------------------ Vistas de equipo y bitácora

export type TeamEntry = {userId: string; displayName: string; role: string; total: number; managementOnly: number; expiring: number};

/** Personas cuyo archivero puede abrir el actor: admin = toda la empresa activa; team leader = equipo directo. */
export async function listTeamArchives(actor: DocActor): Promise<TeamEntry[] | {error: string}> {
  const isAdmin = actor.role === "owner" || actor.role === "admin", isLeader = actor.role === "manager" || actor.role === "supervisor";
  if (!isAdmin && !isLeader) return [];
  let q = actor.admin.from("organization_memberships").select("user_id,display_name,role").eq("organization_id", actor.org).eq("active", true).neq("user_id", actor.userId);
  if (!isAdmin) q = q.eq("reports_to", actor.userId);
  const {data: people, error} = await q.order("display_name").limit(1000);
  if (error) return {error: "TEAM_UNAVAILABLE"};
  if (!people?.length) return [];
  const ids = people.map(p => String(p.user_id));
  const {data: files, error: filesError} = await actor.admin.from("emp_doc_files").select("owner_user_id,visibility,expires_on")
    .eq("organization_id", actor.org).in("owner_user_id", ids).is("deleted_at", null).limit(20000);
  if (filesError) return {error: "TEAM_UNAVAILABLE"};
  if ((files?.length ?? 0) >= 20000) return {error: "TEAM_TOO_LARGE"};
  const soon = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const stats = new Map<string, {total: number; managementOnly: number; expiring: number}>();
  for (const f of files ?? []) {
    const s = stats.get(String(f.owner_user_id)) ?? {total: 0, managementOnly: 0, expiring: 0};
    s.total++;
    if (f.visibility === "MANAGEMENT_ONLY") s.managementOnly++;
    if (f.expires_on && String(f.expires_on) <= soon) s.expiring++;
    stats.set(String(f.owner_user_id), s);
  }
  return people.map(p => ({userId: String(p.user_id), displayName: String(p.display_name ?? ""), role: String(p.role),
    ...(stats.get(String(p.user_id)) ?? {total: 0, managementOnly: 0, expiring: 0})}));
}

export type ActivityRow = {id: string; action: string; actor_role: string; actorName: string; file_id: string | null; detail: Record<string, unknown>; created_at: string};
/** Bitácora de la persona: solo administración. Falla cerrado. */
export async function loadActivity(a: Access, limit = 50): Promise<ActivityRow[] | {error: string}> {
  if (a.actor.role !== "owner" && a.actor.role !== "admin") return {error: "FORBIDDEN"};
  const {data, error} = await a.actor.admin.from("emp_doc_activity").select("id,action,actor_id,actor_role,file_id,detail,created_at")
    .eq("organization_id", a.actor.org).eq("owner_user_id", a.target.userId).order("created_at", {ascending: false}).limit(Math.min(limit, 200));
  if (error) return {error: "ACTIVITY_UNAVAILABLE"};
  const ids = [...new Set((data ?? []).map(r => String(r.actor_id)))];
  const names = new Map<string, string>();
  if (ids.length) {
    const {data: people} = await a.actor.admin.from("organization_memberships").select("user_id,display_name").eq("organization_id", a.actor.org).in("user_id", ids);
    for (const p of people ?? []) names.set(String(p.user_id), String(p.display_name ?? ""));
  }
  return (data ?? []).map(r => ({id: String(r.id), action: String(r.action), actor_role: String(r.actor_role), actorName: names.get(String(r.actor_id)) ?? "—",
    file_id: (r.file_id as string | null) ?? null, detail: (r.detail as Record<string, unknown>) ?? {}, created_at: String(r.created_at)}));
}

// ------------------------------------------------------------------ Ayudantes para rutas

/** Cuerpo JSON acotado (las rutas de documentos solo reciben metadatos, nunca el archivo). */
export async function readBody(req: Request, maxBytes = 16_384): Promise<Record<string, unknown> | null> {
  const text = await req.text();
  if (text.length > maxBytes) return null;
  try { const v = text ? JSON.parse(text) : {}; return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null; } catch { return null; }
}

/** Sesión + alcance sobre el archivero de `userId` en una sola llamada; respuesta idéntica para "no existe" y "sin acceso". */
export async function routeAccess(req: Request, org: unknown, userId: unknown, opts: {mutating: boolean; rate: [string, number]}): Promise<{error: Response} | Access> {
  const actor = await documentsActor(req, org, opts);
  if ("error" in actor) return actor;
  const access = await resolveAccess(actor, userId);
  if (!access) return {error: json({error: "NOT_FOUND"}, 404)};
  return access;
}

export const failureResponse = (f: Failure) => json({error: f.error}, f.status);
