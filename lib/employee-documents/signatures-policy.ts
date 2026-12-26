/**
 * Política de acuses y firmas simples sobre documentos del archivero. Módulo PURO (sin servidor ni BD) para poder probarlo.
 *
 * Reglas:
 *  - Solo gestión (team leader sobre su equipo directo, admin sobre la empresa) pide un acuse o una firma.
 *  - Solo la propia persona firma o acusa recibo, desde su sesión. Nadie firma por otra persona, ni siquiera un admin.
 *  - La propia persona también puede rechazar una solicitud pendiente, con un motivo de 5 a 500 caracteres.
 *  - Gestión puede cancelar una solicitud pendiente. Una solicitud resuelta (firmada, rechazada o cancelada) es definitiva.
 *  - Lo que se firma es la versión exacta del documento (SHA-256) vigente al pedir la firma.
 *
 * Alcance honesto: es firma electrónica SIMPLE (confirmación con sesión + nombre escrito). No es e.firma ni constancia
 * NOM-151. Para contratos laborales o finiquitos conviene revisar con un especialista laboral antes de depender de ella.
 */
import type {Scope} from "./policy.ts";

export type SignatureKind = "ACKNOWLEDGE" | "SIGN";
export type SignatureStatus = "PENDING" | "COMPLETED" | "CANCELLED" | "DECLINED";

export const CONSENT_VERSION = "2026-11-v1";
export const TYPED_NAME_MIN = 2;
export const TYPED_NAME_MAX = 120;
export const MAX_DUE_DAYS = 365;
export const DECLINE_REASON_MIN = 5;
export const DECLINE_REASON_MAX = 500;

export const isSignatureKind = (v: unknown): v is SignatureKind => v === "ACKNOWLEDGE" || v === "SIGN";

const isManagement = (scope: Scope) => scope === "ADMIN" || scope === "MANAGER";

/** Pedir un acuse o una firma: solo gestión, y nunca sobre uno mismo (la persona no se pide firma a sí misma). */
export function canRequestSignature(scope: Scope, actorUserId: string, ownerUserId: string): boolean {
  return isManagement(scope) && actorUserId !== ownerUserId;
}

/**
 * Firmar o acusar recibo: únicamente la propia persona, desde su archivero. Un admin firma lo suyo igual que cualquiera
 * (su alcance sobre su propio archivero es ADMIN, no SELF), pero nunca lo de otra persona.
 */
export function canSignRequest(scope: Scope, actorUserId: string, signerUserId: string): boolean {
  return scope !== "NONE" && actorUserId === signerUserId;
}

/** Cancelar una solicitud: gestión, y solo mientras esté pendiente. */
export function canCancelRequest(scope: Scope, status: SignatureStatus): boolean {
  return isManagement(scope) && status === "PENDING";
}

/** Rechazar: la misma persona que podría firmar, y solo mientras esté pendiente. Nadie rechaza por otra persona. */
export function canDeclineRequest(scope: Scope, actorUserId: string, signerUserId: string, status: SignatureStatus): boolean {
  return canSignRequest(scope, actorUserId, signerUserId) && status === "PENDING";
}

/** Motivo del rechazo: obligatorio. Devuelve null si no llega a 5 caracteres o pasa de 500 (no se recorta en silencio). */
export function sanitizeDeclineReason(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  return [...clean].length >= DECLINE_REASON_MIN && [...clean].length <= DECLINE_REASON_MAX ? clean : null;
}

/** Texto de consentimiento que se muestra y se guarda tal cual junto con la evidencia. */
export function consentText(kind: SignatureKind, documentName: string): string {
  const name = sanitizeDocumentName(documentName);
  return kind === "SIGN"
    ? `Acepto firmar electrónicamente el documento «${name}». Entiendo que escribir mi nombre y confirmar desde mi sesión equivale a mi firma electrónica simple sobre esta versión del documento.`
    : `Confirmo que recibí y leí el documento «${name}» y que entiendo su contenido.`;
}

/** Nombre del documento apto para texto de consentimiento (sin saltos de línea ni comillas angulares). */
export function sanitizeDocumentName(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f«»]/g, "").replace(/\s+/g, " ").trim().slice(0, 200);
}

export function sanitizeTitle(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return sanitizeDocumentName(fallback).slice(0, 160);
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  return (clean || sanitizeDocumentName(fallback)).slice(0, 160);
}

export function sanitizeMessage(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  return clean ? clean.slice(0, 500) : null;
}

/** Nombre escrito para firmar. Devuelve null si no es válido. */
export function sanitizeTypedName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  if (clean.length < TYPED_NAME_MIN || clean.length > TYPED_NAME_MAX) return null;
  // Debe contener al menos una letra (evita firmar con "..." o "11").
  if (!/\p{L}/u.test(clean)) return null;
  return clean;
}

/** Fecha límite opcional (YYYY-MM-DD): hoy o futura, hasta un año. `today` se inyecta para poder probarlo. */
export function parseDueOn(raw: unknown, today: string): {ok: true; value: string | null} | {ok: false} {
  if (raw === undefined || raw === null || raw === "") return {ok: true, value: null};
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return {ok: false};
  const d = new Date(raw + "T00:00:00Z");
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) return {ok: false};
  const t = new Date(today + "T00:00:00Z");
  const days = Math.round((d.getTime() - t.getTime()) / 86_400_000);
  if (days < 0 || days > MAX_DUE_DAYS) return {ok: false};
  return {ok: true, value: raw};
}

/** ¿Venció? Solo las pendientes con fecha límite anterior a hoy. */
export function isOverdue(status: SignatureStatus, dueOn: string | null, today: string): boolean {
  return status === "PENDING" && !!dueOn && dueOn < today;
}

/** IP del cliente tomada del primer valor de x-forwarded-for; vacía si no es una IP plausible. */
export function clientIp(forwardedFor: string | null, realIp: string | null): string | null {
  const first = (forwardedFor ?? "").split(",")[0]?.trim() || (realIp ?? "").trim();
  if (!first || first.length > 64) return null;
  return /^[0-9a-fA-F:.]+$/.test(first) ? first : null;
}

export function clientAgent(raw: string | null): string | null {
  // eslint-disable-next-line no-control-regex
  const clean = (raw ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 300);
  return clean || null;
}

export const SIGNATURE_ERRORS: Record<string, string> = {
  SIGNATURE_NOT_FOUND: "No encontramos esa solicitud.",
  SIGNATURE_NOT_PENDING: "Esta solicitud ya no está pendiente.",
  SIGNATURE_FILE_CHANGED: "El documento cambió o ya no existe. Pide una nueva solicitud.",
  SIGNATURE_NAME_REQUIRED: "Escribe tu nombre completo para firmar.",
  SIGNATURE_ALREADY_PENDING: "Este documento ya tiene una solicitud pendiente para esa persona.",
  SIGNATURE_REASON_REQUIRED: "Escribe el motivo del rechazo, de 5 a 500 caracteres.",
  CANNOT_REQUEST_SELF: "No puedes pedirte una firma a ti mismo.",
  INVALID_KIND: "Elige si es acuse de recibo o firma.",
  INVALID_DUE_DATE: "La fecha límite debe ser de hoy a un año.",
  CONSENT_REQUIRED: "Marca la casilla de consentimiento para continuar.",
};
