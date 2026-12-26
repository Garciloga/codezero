/**
 * Recordatorios de acuses y firmas. Módulo PURO (sin servidor ni BD) para poder probarlo.
 *
 * Canal: bandeja de avisos dentro de la app (`notify_in_app`, categoría «operations»). No manda correo ni push propios.
 * Todo aviso es idempotente por `dedupeKey` (una fila por persona y clave), así que correr el proceso dos veces el mismo
 * día, o retomarlo tras un día perdido, no duplica nada.
 *
 * Reglas (todas por estado, no por "ya pasó el momento exacto"; un día sin ejecutar no pierde avisos):
 *  - NEW        al pedir la firma: avisa a la persona.
 *  - DUE_SOON   con fecha límite, de 2 días antes a la fecha límite: una vez, a la persona.
 *  - OVERDUE    vencida: a la persona una vez por semana, y a quien la pidió una sola vez.
 *  - NUDGE      sin fecha límite: a la persona a los 7, 14 y 21 días pendiente (nunca más de 3).
 *  - DONE       al firmar: avisa a quien la pidió.
 *  - DECLINED   al rechazar: avisa a quien la pidió, sin el motivo, y ya no se manda ningún recordatorio.
 * Los avisos no incluyen datos privados: solo el título que gestión puso a la solicitud.
 */
import type {SignatureKind, SignatureStatus} from "./signatures-policy.ts";

export type ReminderKind = "NEW" | "DUE_SOON" | "OVERDUE" | "OVERDUE_REQUESTER" | "NUDGE" | "DONE" | "DECLINED";
export type Recipient = "SIGNER" | "REQUESTER";

export const DUE_SOON_DAYS = 2;
export const NUDGE_EVERY_DAYS = 7;
export const NUDGE_MAX = 3;
/** Categoría de la bandeja (ya existe en user_inbox_notifications): «Avisos operativos». */
export const INBOX_CATEGORY = "operations";

export type ReminderRequest = {
  id: string; organizationId: string; signerId: string; requesterId: string; kind: SignatureKind; title: string;
  status: SignatureStatus; requestedDay: string; dueOn: string | null;
};
export type Reminder = {kind: ReminderKind; recipient: Recipient; dedupeKey: string; title: string; href: string};

const DAY_MS = 86_400_000;
const dayNumber = (day: string) => Math.floor(Date.parse(day + "T00:00:00Z") / DAY_MS);
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);

/** Lunes de la semana (YYYY-MM-DD) de una fecha: agrupa "una vez por semana" sin depender de cuándo corre el proceso. */
export function weekStart(day: string): string {
  const d = new Date(day + "T00:00:00Z");
  const back = (d.getUTCDay() + 6) % 7; // lunes = 0
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}

/** Título de un aviso: acotado a 200 caracteres, sin saltos de línea ni comillas angulares. */
export function noticeTitle(prefix: string, requestTitle: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = requestTitle.replace(/[\u0000-\u001f\u007f«»]/g, "").replace(/\s+/g, " ").trim();
  const room = 200 - prefix.length - 2;
  return `${prefix}: ${clean.length > room ? clean.slice(0, room - 1).trimEnd() + "…" : clean}`;
}

const mine = (org: string) => `/documentos?empresa=${org}`;
const team = (org: string) => `/documentos/firmas?empresa=${org}`;
const verb = (kind: SignatureKind) => (kind === "SIGN" ? "Firma pendiente" : "Acuse pendiente");

/** Aviso inmediato al pedir la firma. */
export function newRequestReminder(r: ReminderRequest): Reminder {
  return {kind: "NEW", recipient: "SIGNER", dedupeKey: `docsig:new:${r.id}`, href: mine(r.organizationId),
    title: noticeTitle(r.kind === "SIGN" ? "Te pidieron una firma" : "Te pidieron confirmar un documento", r.title)};
}

/** Aviso a quien la pidió cuando la persona firma. */
export function doneReminder(r: ReminderRequest): Reminder {
  return {kind: "DONE", recipient: "REQUESTER", dedupeKey: `docsig:done:${r.id}`, href: team(r.organizationId),
    title: noticeTitle(r.kind === "SIGN" ? "Documento firmado" : "Recibo confirmado", r.title)};
}

/** Aviso a quien la pidió cuando la persona rechaza. El motivo no viaja en el aviso: se lee en el archivero. */
export function declinedReminder(r: ReminderRequest): Reminder {
  return {kind: "DECLINED", recipient: "REQUESTER", dedupeKey: `docsig:declined:${r.id}`, href: team(r.organizationId),
    title: noticeTitle(r.kind === "SIGN" ? "Rechazaron una firma" : "Rechazaron un acuse", r.title)};
}

/** Recordatorios que corresponden HOY a una solicitud. Solo las pendientes generan recordatorios. */
export function remindersFor(r: ReminderRequest, today: string): Reminder[] {
  if (r.status !== "PENDING") return [];
  const out: Reminder[] = [];
  if (r.dueOn) {
    const left = daysBetween(today, r.dueOn);
    if (left < 0) {
      out.push({kind: "OVERDUE", recipient: "SIGNER", dedupeKey: `docsig:overdue:${r.id}:${weekStart(today)}`, href: mine(r.organizationId),
        title: noticeTitle(`Vencido · ${verb(r.kind)}`, r.title)});
      out.push({kind: "OVERDUE_REQUESTER", recipient: "REQUESTER", dedupeKey: `docsig:overdue-req:${r.id}`, href: team(r.organizationId),
        title: noticeTitle("No se firmó a tiempo", r.title)});
    } else if (left <= DUE_SOON_DAYS) {
      out.push({kind: "DUE_SOON", recipient: "SIGNER", dedupeKey: `docsig:soon:${r.id}`, href: mine(r.organizationId),
        title: noticeTitle(left === 0 ? `Vence hoy · ${verb(r.kind)}` : `Vence pronto · ${verb(r.kind)}`, r.title)});
    }
  } else {
    const age = daysBetween(r.requestedDay, today);
    const n = Math.floor(age / NUDGE_EVERY_DAYS);
    if (n >= 1 && n <= NUDGE_MAX) {
      out.push({kind: "NUDGE", recipient: "SIGNER", dedupeKey: `docsig:nudge:${r.id}:${n}`, href: mine(r.organizationId),
        title: noticeTitle(verb(r.kind), r.title)});
    }
  }
  return out;
}
