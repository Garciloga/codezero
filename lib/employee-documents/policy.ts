/**
 * Política de permisos del Archivero de documentos. Módulo PURO (sin servidor, sin BD) para poder probarlo.
 *
 * Reglas (decididas por el propietario, 13 nov 2026):
 *  - La persona ve su archivero: lo que ella subió y lo que gestión publicó (EMPLOYEE_VISIBLE).
 *  - Team leader (manager/supervisor) ve y gestiona SOLO a su equipo directo (reports_to = su user_id).
 *  - Admin (owner/admin) ve y gestiona a cualquiera de su empresa.
 *  - Team leader y admin ven todo el archivero de la persona. No existe "solo yo".
 *  - Solo team leader y admin crean/renombran/archivan carpetas y eligen la visibilidad de un documento.
 *  - Todos (persona, team leader, admin) pueden subir. Tope por rol de quien sube: persona 10 MB; team leader y admin 50 MB.
 */

export type MemberRole = "owner" | "admin" | "manager" | "supervisor" | "learner";
export type Visibility = "EMPLOYEE_VISIBLE" | "MANAGEMENT_ONLY";
export type UploaderRole = "EMPLOYEE" | "MANAGER" | "ADMIN";
/** Relación del actor con el dueño del archivero. */
export type Scope = "SELF" | "MANAGER" | "ADMIN" | "NONE";

export const MB = 1024 * 1024;
export const EMPLOYEE_MAX_BYTES = 10 * MB;
export const MANAGEMENT_MAX_BYTES = 50 * MB;
export const MAX_FOLDER_DEPTH = 3;
export const SIGNED_DOWNLOAD_SECONDS = 60;

export type Actor = { userId: string; role: MemberRole };
export type Target = { userId: string; reportsTo: string | null; active: boolean };
export type FileFacts = { uploadedBy: string; visibility: Visibility; locked: boolean };

const isAdminRole = (r: MemberRole) => r === "owner" || r === "admin";
const isLeaderRole = (r: MemberRole) => r === "manager" || r === "supervisor";

export function uploaderRole(role: MemberRole): UploaderRole {
  if (isAdminRole(role)) return "ADMIN";
  if (isLeaderRole(role)) return "MANAGER";
  return "EMPLOYEE";
}

/** Alcance del actor sobre el archivero de `target`. Falla cerrado. */
export function scopeOf(actor: Actor, target: Target): Scope {
  // El admin gestiona a todos, incluso a ex-miembros (para conservar el expediente), nunca de otra empresa
  // (la empresa se verifica antes, al resolver la membresía del actor y del dueño).
  if (isAdminRole(actor.role)) return "ADMIN";
  if (actor.userId === target.userId) return target.active ? "SELF" : "NONE";
  if (isLeaderRole(actor.role) && target.active && target.reportsTo === actor.userId) return "MANAGER";
  return "NONE";
}

export const canOpenArchive = (scope: Scope) => scope !== "NONE";
export const isManagement = (scope: Scope) => scope === "ADMIN" || scope === "MANAGER";

/** ¿Puede ver este documento? Gestión ve todo; la persona ve lo publicado y lo que ella misma subió. */
export function canSeeFile(scope: Scope, actor: Actor, file: FileFacts): boolean {
  if (isManagement(scope)) return true;
  if (scope === "SELF") return file.visibility === "EMPLOYEE_VISIBLE" || file.uploadedBy === actor.userId;
  return false;
}

export const canUpload = (scope: Scope) => scope !== "NONE";
/** Solo gestión crea, renombra o archiva carpetas. */
export const canManageFolders = (scope: Scope) => isManagement(scope);
export const canSetVisibility = (scope: Scope) => isManagement(scope);
export const canLock = (scope: Scope) => isManagement(scope);
export const canMoveFile = (scope: Scope) => isManagement(scope);
export const canRenameFile = (scope: Scope) => isManagement(scope);

/** Gestión borra siempre; la persona solo lo que subió y que no esté bloqueado. */
export function canDeleteFile(scope: Scope, actor: Actor, file: FileFacts): boolean {
  if (isManagement(scope)) return true;
  return scope === "SELF" && file.uploadedBy === actor.userId && !file.locked;
}

/** Visibilidad inicial. La persona sube "visible para ella"; gestión elige (por defecto "solo gestión"). */
export function initialVisibility(scope: Scope, requested?: Visibility | null): Visibility {
  if (scope === "SELF") return "EMPLOYEE_VISIBLE";
  return requested === "EMPLOYEE_VISIBLE" ? "EMPLOYEE_VISIBLE" : "MANAGEMENT_ONLY";
}

/** Tope por archivo según el ROL de quien sube (no según el archivero donde sube). */
export function maxUploadBytes(role: MemberRole): number {
  return uploaderRole(role) === "EMPLOYEE" ? EMPLOYEE_MAX_BYTES : MANAGEMENT_MAX_BYTES;
}

// ---------------------------------------------------------------- Archivos permitidos

export const ALLOWED = {
  pdf: { mime: "application/pdf", ext: ["pdf"] },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ext: ["docx"] },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ext: ["xlsx"] },
  jpeg: { mime: "image/jpeg", ext: ["jpg", "jpeg"] },
  png: { mime: "image/png", ext: ["png"] },
  heic: { mime: "image/heic", ext: ["heic", "heif"] },
} as const;
export type AllowedKind = keyof typeof ALLOWED;
export const ALLOWED_MIME_TYPES: string[] = Object.values(ALLOWED).map(a => a.mime);

export function extensionOf(filename: string): string {
  const i = filename.lastIndexOf(".");
  return i < 0 ? "" : filename.slice(i + 1).toLowerCase();
}

/** Firma de bytes: no se confía en el MIME ni en la extensión que declara el navegador. */
export function sniffKind(bytes: Uint8Array, filename: string): AllowedKind | null {
  const b = (i: number) => bytes[i] ?? -1;
  if (bytes.length >= 5 && b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46 && b(4) === 0x2d) return "pdf";
  if (bytes.length >= 3 && b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "jpeg";
  if (bytes.length >= 8 && b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47 && b(4) === 0x0d && b(5) === 0x0a && b(6) === 0x1a && b(7) === 0x0a) return "png";
  if (bytes.length >= 12 && b(4) === 0x66 && b(5) === 0x74 && b(6) === 0x79 && b(7) === 0x70) {
    const brand = String.fromCharCode(b(8), b(9), b(10), b(11));
    if (["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(brand)) return "heic";
  }
  // DOCX y XLSX son ZIP (PK\x03\x04). La extensión decide cuál, y solo entre esos dos.
  if (bytes.length >= 4 && b(0) === 0x50 && b(1) === 0x4b && b(2) === 0x03 && b(3) === 0x04) {
    const ext = extensionOf(filename);
    if (ALLOWED.docx.ext.some(e => e === ext)) return "docx";
    if (ALLOWED.xlsx.ext.some(e => e === ext)) return "xlsx";
  }
  return null;
}

/** La extensión debe coincidir con el tipo detectado (evita un .pdf que en realidad es una imagen, etc.). */
export function extensionMatches(kind: AllowedKind, filename: string): boolean {
  const ext = extensionOf(filename);
  return (ALLOWED[kind].ext as readonly string[]).includes(ext);
}

/** Nombre seguro para mostrar y para el encabezado de descarga. Nunca se usa para la ruta en storage. */
export function sanitizeFilename(raw: string): string | null {
  const base = raw.split(/[\\/]/).pop() ?? "";
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f"<>:|?*]/g, "").replace(/\s+/g, " ").trim().replace(/^\.+/, "");
  if (!clean) return null;
  if (clean.length <= 200) return clean;
  const ext = extensionOf(clean);
  const stem = clean.slice(0, clean.length - (ext ? ext.length + 1 : 0));
  const keep = 200 - (ext ? ext.length + 1 : 0);
  return stem.slice(0, keep) + (ext ? "." + ext : "");
}

export function sanitizeFolderName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  if (clean.length < 1 || clean.length > 80 || /[\\/]/.test(clean)) return null;
  return clean;
}

export function sanitizeNote(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  return clean ? clean.slice(0, 500) : null;
}

/** Ruta en storage: nunca contiene el nombre original ni datos de la persona. */
export function objectPathFor(org: string, ownerUserId: string, id: string): string {
  return `${org}/${ownerUserId}/${id}`;
}

/** Sugerencia inicial de cajones (editables). */
export const SUGGESTED_FOLDERS = ["Personales", "Contratos y laboral", "Nómina", "Incapacidades y permisos", "Capacitación"] as const;
