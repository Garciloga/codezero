/**
 * Gastos: contrato puro (sin servidor ni BD). Viajes reutiliza estados, montos y archivos.
 * "Aprobado" significa autorizado; nada aquí paga, reembolsa ni toca nómina.
 */
import {ALLOWED, extensionOf, MB, sanitizeFilename, sniffKind} from "../employee-documents/policy.ts";

export const SPEND_STATUS = ["DRAFT", "SUBMITTED", "RETURNED", "APPROVED", "REJECTED", "CANCELLED"] as const;
export type SpendStatus = typeof SPEND_STATUS[number];
export const STATUS_LABEL: Record<SpendStatus, string> = {
  DRAFT: "Borrador", SUBMITTED: "Enviado", RETURNED: "Devuelto", APPROVED: "Aprobado", REJECTED: "Rechazado", CANCELLED: "Cancelado",
};
/** Lo que puede ver quien aprueba: nunca un borrador ajeno. */
export const REVIEWABLE: SpendStatus[] = ["SUBMITTED", "RETURNED", "APPROVED", "REJECTED", "CANCELLED"];
export const isStatus = (v: unknown): v is SpendStatus => (SPEND_STATUS as readonly string[]).includes(v as string);
export const isEditable = (s: SpendStatus) => s === "DRAFT" || s === "RETURNED";
export const REASON_MIN = 5, REASON_MAX = 500;

export type SpendAction = "submit" | "cancel" | "approve" | "return" | "reject";
export const SPEND_ACTIONS: readonly SpendAction[] = ["submit", "cancel", "approve", "return", "reject"];
/** Acciones que la pantalla ofrece. El servidor y la base las vuelven a comprobar. */
export function actionsFor(status: SpendStatus, who: {isOwner: boolean; canDecide: boolean}): SpendAction[] {
  if (who.isOwner) return status === "SUBMITTED" ? ["cancel"] : isEditable(status) ? ["submit"] : [];
  return who.canDecide && status === "SUBMITTED" ? ["approve", "return", "reject"] : [];
}

// ---------------------------------------------------------------- Dinero

/** Moneda → decimales (ISO 4217). Solo estas se aceptan. */
export const CURRENCIES = {MXN: 2, USD: 2, EUR: 2, CAD: 2, GBP: 2, BRL: 2, COP: 2, ARS: 2, CLP: 0, PEN: 2, UYU: 2, GTQ: 2, CRC: 2, DOP: 2, CHF: 2, JPY: 0, CNY: 2} as const;
export type Currency = keyof typeof CURRENCIES;
export const isCurrency = (v: unknown): v is Currency => typeof v === "string" && Object.hasOwn(CURRENCIES, v);
export const MAX_MINOR = 999_999_999_999;

/**
 * Texto → unidades menores enteras, sin pasar por decimales flotantes. Punto decimal y coma de miles.
 * Lo ambiguo («1.234,56», «1,5», «50.000») se rechaza en vez de adivinar.
 */
export function parseMinor(raw: unknown, currency: Currency, min = 1): number | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  const m = /^(\d{1,12}|\d{1,3}(?:,\d{3}){1,3})(?:\.(\d{1,2}))?$/.exec(text);
  if (!m) return null;
  const digits = CURRENCIES[currency], cents = m[2] ?? "";
  if (cents.length > digits) return null;
  const minor = BigInt(m[1].replaceAll(",", "") + cents.padEnd(digits, "0"));
  return minor >= BigInt(min) && minor <= BigInt(MAX_MINOR) ? Number(minor) : null;
}
/** Unidades menores → texto decimal exacto («123456» MXN → «1234.56»). Acepta totales mayores a 2^53. */
export function minorToDecimal(minor: number | string | bigint, currency: string): string {
  const digits = isCurrency(currency) ? CURRENCIES[currency] : 2, n = BigInt(minor), abs = (n < BigInt(0) ? -n : n).toString().padStart(digits + 1, "0");
  return (n < BigInt(0) ? "-" : "") + (digits ? abs.slice(0, -digits) + "." + abs.slice(-digits) : abs);
}
/** «MXN 1,234.50»: siempre con la clave de la moneda, para no confundir pesos con dólares. */
export function formatMoney(minor: number | string | bigint, currency: string, tag = "es-MX"): string {
  const digits = isCurrency(currency) ? CURRENCIES[currency] : 2;
  const amount = new Intl.NumberFormat(tag, {minimumFractionDigits: digits, maximumFractionDigits: digits}).format(minorToDecimal(minor, currency) as unknown as number);
  return currency + " " + amount;
}

// ---------------------------------------------------------------- Texto y fechas

/** Texto en un renglón dentro del rango, o null. Nunca recorta en silencio. */
export function line(raw: unknown, min: number, max: number): string | null {
  if (typeof raw !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim(), n = [...clean].length;
  return n >= min && n <= max ? clean : null;
}
/** Texto con saltos de línea. */
export function paragraph(raw: unknown, min: number, max: number): string | null {
  if (typeof raw !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim(), n = [...clean].length;
  return n >= min && n <= max ? clean : null;
}
export const reasonText = (raw: unknown) => paragraph(raw, REASON_MIN, REASON_MAX);
export function isoDate(raw: unknown): string | null {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const d = new Date(raw + "T00:00:00Z");
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw || raw < "2000-01-01" || raw > "2100-12-31" ? null : raw;
}
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export type ExpenseInput = {concept: string; category_id: string; spent_on: string; amount_minor: number; currency: Currency; merchant: string | null; note: string | null; trip_id: string | null};
/** Valida el formulario. `today` (AAAA-MM-DD) evita gastos con fecha futura; se tolera un día por zonas horarias. */
export function expenseInput(raw: Record<string, unknown>, today: string): ExpenseInput | {error: string} {
  const optional = (v: unknown, max: number, fn: typeof line) => v === undefined || v === null || (typeof v === "string" && !v.trim()) ? {ok: true, value: null} : ((t => ({ok: t !== null, value: t}))(fn(v, 1, max)));
  const concept = line(raw.concept, 3, 120), date = isoDate(raw.spentOn), merchant = optional(raw.merchant, 120, line), note = optional(raw.note, 500, paragraph);
  if (!concept) return {error: "EXPENSE_CONCEPT"};
  if (!isUuid(raw.categoryId)) return {error: "EXPENSE_CATEGORY"};
  const limit = new Date(Date.parse(today + "T00:00:00Z") + 86_400_000).toISOString().slice(0, 10);
  if (!date || date > limit) return {error: "EXPENSE_DATE"};
  if (!isCurrency(raw.currency)) return {error: "EXPENSE_CURRENCY"};
  const amount = parseMinor(raw.amount, raw.currency);
  if (amount === null) return {error: "EXPENSE_AMOUNT"};
  if (!merchant.ok) return {error: "EXPENSE_MERCHANT"};
  if (!note.ok) return {error: "EXPENSE_NOTE"};
  if (raw.tripId && !isUuid(raw.tripId)) return {error: "EXPENSE_TRIP"};
  return {concept, category_id: raw.categoryId, spent_on: date, amount_minor: amount, currency: raw.currency, merchant: merchant.value, note: note.value, trip_id: raw.tripId ? String(raw.tripId) : null};
}

// ---------------------------------------------------------------- Archivos

export const MAX_FILE_BYTES = 10 * MB, MAX_RECEIPTS = 10;
export const FILE_ACCEPT = [".jpg", ".jpeg", ".png", ".heic", ".heif", ".pdf", ".xml"];
const EXTENSION_MIME: Record<string, string> = {
  ...Object.fromEntries((["pdf", "jpeg", "png", "heic"] as const).flatMap(k => ALLOWED[k].ext.map(e => [e, ALLOWED[k].mime]))), xml: "application/xml",
};
/** Tipo esperado por la extensión, o null si no se admite (Word, Excel, HTML, SVG…). */
export const mimeForName = (filename: string): string | null => Object.hasOwn(EXTENSION_MIME, extensionOf(filename)) ? EXTENSION_MIME[extensionOf(filename)] : null;

/**
 * XML como dato no confiable: se revisa como texto y NUNCA se interpreta, así que no hay entidades que resolver.
 * Se rechazan DOCTYPE/ENTITY, hojas de estilo, otras codificaciones y lo que un navegador podría ejecutar.
 */
export function xmlLooksSafe(bytes: Uint8Array): boolean {
  let text: string;
  try { text = new TextDecoder("utf-8", {fatal: true}).decode(bytes); } catch { return false; }
  text = text.trim();
  if (!text || text.includes("\u0000")) return false;
  const declared = /^<\?xml\s[^>]*?\bencoding\s*=\s*["']([^"']+)["']/i.exec(text);
  if (declared && !/^(utf-?8|us-ascii)$/i.test(declared[1])) return false;
  if (/<!(DOCTYPE|ENTITY|ELEMENT|ATTLIST|NOTATION)|<\?xml-stylesheet/i.test(text)) return false;
  if (/<(?:\w{1,64}:)?script[\s/>]|https?:\/\/www\.w3\.org\/(1999\/xhtml|2000\/svg|1999\/XSL)/i.test(text)) return false;
  // Se quitan los comentarios con un recorrido lineal (una expresión regular aquí podría colgarse con un archivo hostil).
  let bare = "", at = 0;
  for (;;) {
    const open = text.indexOf("<!--", at);
    if (open < 0) { bare += text.slice(at); break; }
    const close = text.indexOf("-->", open + 4);
    if (close < 0) return false;
    bare += text.slice(at, open); at = close + 3;
  }
  bare = bare.replace(/^<\?xml\s[^>]*\?>/, "").trim();
  const root = /^<([A-Za-z_][\w.-]{0,100}(?::[A-Za-z_][\w.-]{0,100})?)[\s/>]/.exec(bare)?.[1];
  if (!root || /^(?:\w+:)?(html|svg|script|xsl|stylesheet|transform)$/i.test(root)) return false;
  const last = bare.lastIndexOf("<");
  return bare.startsWith("</" + root, last) ? /^\s*>$/.test(bare.slice(last + 2 + root.length)) : last === 0 && bare.endsWith("/>");
}

/** Tipo REAL del archivo, solo si coincide con su extensión. */
export function verifiedMime(bytes: Uint8Array, filename: string): string | null {
  const expected = mimeForName(filename);
  if (!expected) return null;
  if (expected === "application/xml") return xmlLooksSafe(bytes) ? expected : null;
  const kind = sniffKind(bytes, filename);
  return kind && ALLOWED[kind].mime === expected ? expected : null;
}
export function fileRequest(filename: unknown, size: unknown): {filename: string; mime: string; size: number} | {error: string; status: number} {
  const clean = typeof filename === "string" ? sanitizeFilename(filename) : null;
  if (!clean) return {error: "INVALID_FILENAME", status: 422};
  const mime = mimeForName(clean);
  if (!mime) return {error: "UNSUPPORTED_FILE", status: 415};
  const n = typeof size === "number" && Number.isFinite(size) ? Math.floor(size) : 0;
  if (n < 1) return {error: "EMPTY_FILE", status: 422};
  if (n > MAX_FILE_BYTES) return {error: "FILE_TOO_LARGE", status: 413};
  return {filename: clean, mime, size: n};
}

// ---------------------------------------------------------------- Mensajes

export const SPEND_ERROR: Record<string, string> = {
  EXPENSE_CONCEPT: "Escribe el concepto, de 3 a 120 caracteres.",
  EXPENSE_CATEGORY: "Elige una categoría activa de tu empresa.",
  EXPENSE_DATE: "Revisa la fecha: no puede ser futura.",
  EXPENSE_CURRENCY: "Elige una moneda de la lista.",
  EXPENSE_AMOUNT: "Escribe el monto con punto decimal, por ejemplo 1,234.50.",
  EXPENSE_MERCHANT: "El comercio admite hasta 120 caracteres.",
  EXPENSE_NOTE: "La nota admite hasta 500 caracteres.",
  EXPENSE_TRIP: "Solo puedes ligar un viaje tuyo que ya esté aprobado.",
  EXPENSE_NOT_FOUND: "No encontramos ese registro o ya no tienes acceso.",
  EXPENSE_NOT_EDITABLE: "Este registro ya no se puede editar en su estado actual.",
  EXPENSE_STALE: "Alguien lo actualizó mientras lo veías. Recarga la página para revisar la versión actual.",
  EXPENSE_INVALID_TRANSITION: "Ese cambio ya no es posible en el estado actual. Recarga la página.",
  EXPENSE_REASON_REQUIRED: "Escribe el motivo, de 5 a 500 caracteres.",
  EXPENSE_RECEIPT_REQUIRED: "Tu empresa pide al menos un recibo. Agrégalo antes de enviar.",
  EXPENSE_RECEIPT_LIMIT: "Cada gasto admite hasta 10 recibos.",
  EXPENSE_RECEIPT_REPEATED: "Ese archivo ya está en este gasto.",
  EXPENSE_NO_APPROVER: "No hay otra persona que pueda aprobar. Pide que tu empresa agregue otra persona administradora.",
  EXPENSE_SELF_APPROVAL: "No puedes decidir sobre tu propia solicitud.",
  EXPENSE_CATEGORY_NAME: "El nombre de la categoría debe tener de 2 a 60 caracteres.",
  EXPENSE_CATEGORY_LIMIT: "Llegaste al máximo de 60 categorías.",
  EXPENSE_CATEGORY_LAST: "Deja al menos una categoría activa.",
  EXPENSE_CATEGORY_EXISTS: "Ya existe una categoría con ese nombre.",
  TRIP_DESTINATION: "Escribe el destino, de 2 a 120 caracteres.",
  TRIP_PURPOSE: "Escribe el motivo del viaje, de 5 a 500 caracteres.",
  TRIP_DATES: "Revisa las fechas: el regreso no puede ser antes de la salida ni más de un año después.",
  TRIP_BUDGET: "Escribe el presupuesto con punto decimal, por ejemplo 12,000.00.",
  TRIP_PROVIDER: "Escribe el proveedor, de 2 a 120 caracteres.",
  TRIP_CODE: "La clave admite hasta 60 caracteres.",
  TRIP_TIMES: "Revisa los horarios y sus zonas: el final no puede ser antes del inicio.",
  TRIP_COST: "Escribe el costo con punto decimal o déjalo vacío.",
  TRIP_ITEM_LIMIT: "Cada viaje admite hasta 50 reservaciones.",
  TRIP_FILE_EXISTS: "Esta reservación ya tiene un archivo. Quítalo antes de subir otro.",
  INVALID_FILENAME: "El nombre del archivo no es válido.",
  UNSUPPORTED_FILE: "El archivo no es un JPG, PNG, HEIC, PDF o XML válido.",
  EMPTY_FILE: "El archivo está vacío.",
  FILE_TOO_LARGE: "El archivo pesa más de 10 MB.",
  UPLOAD_NOT_FOUND: "No pudimos subir el archivo. Inténtalo de nuevo.",
  UPLOAD_EXPIRED: "La subida tardó demasiado. Inténtalo de nuevo.",
  RATE_LIMITED: "Hiciste muchas acciones seguidas. Espera unos minutos.",
  UNAVAILABLE: "No pudimos completar la acción. Inténtalo de nuevo.",
};
const STATUS_CODE: Record<string, number> = {EXPENSE_NOT_FOUND: 404, EXPENSE_SELF_APPROVAL: 403, EXPENSE_STALE: 409, EXPENSE_INVALID_TRANSITION: 409, EXPENSE_NOT_EDITABLE: 409, EXPENSE_CATEGORY_EXISTS: 409, UNAVAILABLE: 503};
/** Mensaje de la base → código conocido y HTTP. Lo desconocido no se filtra. */
export function spendFailure(message: string | undefined): {error: string; status: number} {
  // Viajes comparte los mensajes generales: TRIP_STALE usa el texto de EXPENSE_STALE.
  const keys = Object.keys(SPEND_ERROR).filter(k => /^(EXPENSE|TRIP)_/.test(k)).sort((a, b) => b.length - a.length);
  const known = keys.find(k => message?.includes(k)) ?? keys.find(k => message?.replace("TRIP_", "EXPENSE_").includes(k));
  const error = known ?? (message?.includes("expense_categories_name_key") ? "EXPENSE_CATEGORY_EXISTS" : "UNAVAILABLE");
  return {error, status: STATUS_CODE[error] ?? 422};
}
export const ACTION_LABEL: Record<string, string> = {
  CREATED: "Creado", UPDATED: "Editado", SUBMITTED: "Enviado a aprobación", RETURNED: "Devuelto", APPROVED: "Aprobado", REJECTED: "Rechazado", CANCELLED: "Cancelado",
  RECEIPT_ADDED: "Recibo agregado", RECEIPT_REMOVED: "Recibo quitado",
  REAPPROVAL: "Cambió después de aprobarse: regresó a aprobación", ITEM_ADDED: "Reservación agregada", ITEM_UPDATED: "Reservación editada", ITEM_REMOVED: "Reservación quitada",
  FILE_ADDED: "Archivo agregado", FILE_REMOVED: "Archivo quitado",
};
