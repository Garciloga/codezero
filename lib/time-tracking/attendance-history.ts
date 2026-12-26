/**
 * Historial de asistencia de UN trabajador: construcción pura (sin I/O) del
 * detalle diario, el resumen y el CSV. La autorización y las consultas viven en
 * attendance-history-server.ts; aquí solo se combinan datos ya autorizados.
 *
 * Reglas de vigencia: ninguna hora prevista, saldo ni anomalía se cuenta fuera
 * de la vigencia contractual (antes del ingreso o después de la baja).
 */
export type EmploymentCover = { covers: (date: string) => boolean };

export type HistoryShift = { startUtc: string; endUtc: string; expectedBreakMinutes: number; status: string };
export type HistoryPunch = { id: string; type: string; breakKind: string | null; atUtc: string; source: string };
export type HistoryTimecard = {
  id: string; date: string; workedMinutes: number; overtimeMinutes: number; status: string;
  approvedBy: string | null; approvedAt: string | null;
};
export type HistoryException = {
  id: string; type: string; severity: string; atUtc: string; resolution: string;
  resolvedBy: string | null; resolvedAt: string | null; comment: string | null;
};
export type HistoryCorrection = {
  id: string; punchType: string; requestedAtUtc: string; reason: string; status: string;
  requestedBy: string | null; createdAt: string; reviewedBy: string | null; reviewedAt: string | null; reviewComment: string | null;
};
export type HistoryOvertime = {
  id: string; date: string; requestedMinutes: number; status: string; createdAt: string;
  decidedAt: string | null; decidedBy: string | null;
};
export type HistoryLeave = { id: string; start: string; end: string; status: string; policyName: string | null; units: number | null };
export type HistorySignoff = {
  periodId: string; startsOn: string; endsOn: string; periodStatus: string; status: string;
  employeeSignedAt: string | null; supervisorApprovedAt: string | null;
};

export type HistoryInput = {
  from: string; to: string; today: string; timeZone: string;
  employment: EmploymentCover;
  shifts: HistoryShift[]; punches: HistoryPunch[]; timecards: HistoryTimecard[];
  exceptions: HistoryException[]; corrections: HistoryCorrection[]; overtime: HistoryOvertime[];
  leaves: HistoryLeave[]; signoffs: HistorySignoff[];
  /** user_id -> nombre visible; lo no resuelto se muestra como "Responsable". */
  names: ReadonlyMap<string, string>;
};

export type DayRecord = {
  date: string; expectedMinutes: number; workedMinutes: number; overtimeMinutes: number;
  shifts: { startUtc: string; endUtc: string; breakMinutes: number }[];
  punches: HistoryPunch[]; timecardStatus: string | null; timecardApprovedBy: string | null; timecardApprovedAt: string | null;
  lateMinutesFlag: boolean; exceptions: (HistoryException & { resolvedByName: string | null })[];
  corrections: (HistoryCorrection & { requestedByName: string; reviewedByName: string | null })[];
  overtime: (HistoryOvertime & { decidedByName: string | null })[];
  leave: { status: string; label: string } | null;
};
export type HistorySummary = {
  workedMinutes: number; expectedMinutes: number; balanceMinutes: number; overtimeMinutes: number;
  overtimePending: number; overtimeApproved: number; overtimeRejected: number;
  lateCount: number; anomaliesPending: number; anomaliesResolved: number;
  correctionsPending: number; correctionsApproved: number; correctionsRejected: number;
  leaveDays: number; recordsOutsideEmployment: number;
};
export type History = { days: DayRecord[]; summary: HistorySummary; signoffs: HistorySignoff[] };

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isIsoDay = (v: unknown): v is string => {
  if (typeof v !== "string" || !ISO_DAY.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
export const MAX_RANGE_DAYS = 62;
export const isMonth = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const monthStart = (m: string) => m + "-01";
export const monthEnd = (m: string) =>
  new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).toISOString().slice(0, 10);
export const monthShift = (m: string, n: number) =>
  new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
export const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);

/** Rango válido y acotado; null si es inválido (nunca se amplía en silencio). */
export function parseRange(from: unknown, to: unknown): { from: string; to: string } | null {
  if (!isIsoDay(from) || !isIsoDay(to) || to < from || daysBetween(from, to) + 1 > MAX_RANGE_DAYS) return null;
  return { from, to };
}

export function localDay(instant: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(instant));
  const v = (k: string) => parts.find(p => p.type === k)?.value ?? "";
  return v("year") + "-" + v("month") + "-" + v("day");
}

const nameOf = (names: ReadonlyMap<string, string>, id: string | null) => (id ? names.get(id) ?? "Responsable" : null);
const nonNeg = (n: unknown) => Math.max(0, Math.round(Number(n)) || 0);

export function buildHistory(input: HistoryInput): History {
  const { from, to, today, timeZone, employment, names } = input;
  const days = new Map<string, DayRecord>();
  let outside = 0;
  /** null = fuera de rango o de vigencia (se cuenta como registro no contabilizado). */
  const day = (date: string, countOutside = true): DayRecord | null => {
    if (date < from || date > to) return null;
    if (!employment.covers(date)) { if (countOutside) outside++; return null; }
    let d = days.get(date);
    if (!d) {
      d = { date, expectedMinutes: 0, workedMinutes: 0, overtimeMinutes: 0, shifts: [], punches: [], timecardStatus: null,
        timecardApprovedBy: null, timecardApprovedAt: null, lateMinutesFlag: false, exceptions: [], corrections: [], overtime: [], leave: null };
      days.set(date, d);
    }
    return d;
  };

  for (const s of input.shifts) {
    if (s.status === "CANCELLED") continue;
    const date = localDay(s.startUtc, timeZone);
    const duration = (Date.parse(s.endUtc) - Date.parse(s.startUtc)) / 60000;
    if (!Number.isFinite(duration) || duration <= 0) continue;
    const d = day(date, false);
    if (!d) continue;
    const brk = nonNeg(s.expectedBreakMinutes);
    d.shifts.push({ startUtc: s.startUtc, endUtc: s.endUtc, breakMinutes: brk });
    // Turnos en licencia no generan horas previstas: la ausencia ya cubre el día.
    if (s.status !== "ON_LEAVE") d.expectedMinutes += Math.max(0, Math.round(duration) - brk);
  }
  for (const c of input.timecards) {
    const d = day(c.date);
    if (!d) continue;
    d.workedMinutes += nonNeg(c.workedMinutes);
    d.overtimeMinutes += nonNeg(c.overtimeMinutes);
    // Una jornada en revisión prevalece sobre una aprobada del mismo día.
    if (d.timecardStatus !== "NEEDS_REVIEW") d.timecardStatus = c.status;
    if (c.status === "APPROVED") { d.timecardApprovedBy = c.approvedBy; d.timecardApprovedAt = c.approvedAt; }
  }
  for (const p of input.punches) {
    const d = day(localDay(p.atUtc, timeZone));
    if (d) d.punches.push(p);
  }
  for (const e of input.exceptions) {
    const d = day(localDay(e.atUtc, timeZone));
    if (!d) continue;
    d.exceptions.push({ ...e, resolvedByName: nameOf(names, e.resolvedBy) });
    if (e.type === "LATE_ARRIVAL") d.lateMinutesFlag = true;
  }
  for (const c of input.corrections) {
    const d = day(localDay(c.requestedAtUtc, timeZone));
    if (d) d.corrections.push({ ...c, requestedByName: nameOf(names, c.requestedBy) ?? "Responsable", reviewedByName: nameOf(names, c.reviewedBy) });
  }
  for (const o of input.overtime) {
    const d = day(o.date);
    if (d) d.overtime.push({ ...o, decidedByName: nameOf(names, o.decidedBy) });
  }
  for (const l of input.leaves) {
    // Solo ausencias aprobadas o pendientes se muestran; las rechazadas/canceladas no son hechos del día.
    if (!(l.status === "APPROVED" || l.status === "PENDING_APPROVAL" || l.status === "INTERRUPTED_BY_SICK_LEAVE")) continue;
    const label = l.policyName ?? "Ausencia";
    for (let date = l.start < from ? from : l.start; date <= (l.end > to ? to : l.end); date = addDays(date, 1)) {
      const d = day(date, false);
      if (d && (!d.leave || l.status === "APPROVED")) d.leave = { status: l.status, label };
    }
  }

  const list = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  for (const d of list) {
    d.punches.sort((a, b) => a.atUtc.localeCompare(b.atUtc));
    d.exceptions.sort((a, b) => a.atUtc.localeCompare(b.atUtc));
  }
  const sum: HistorySummary = {
    workedMinutes: 0, expectedMinutes: 0, balanceMinutes: 0, overtimeMinutes: 0, overtimePending: 0, overtimeApproved: 0,
    overtimeRejected: 0, lateCount: 0, anomaliesPending: 0, anomaliesResolved: 0, correctionsPending: 0, correctionsApproved: 0,
    correctionsRejected: 0, leaveDays: 0, recordsOutsideEmployment: outside,
  };
  for (const d of list) {
    sum.workedMinutes += d.workedMinutes;
    sum.expectedMinutes += d.expectedMinutes;
    sum.overtimeMinutes += d.overtimeMinutes;
    // El saldo solo mide días ya cerrados: hoy y el futuro no pueden dar saldo negativo.
    if (d.date < today) sum.balanceMinutes += d.workedMinutes - d.expectedMinutes;
    if (d.leave?.status === "APPROVED") sum.leaveDays++;
    for (const e of d.exceptions) {
      if (e.type === "LATE_ARRIVAL") sum.lateCount++;
      if (e.resolution === "PENDING") sum.anomaliesPending++; else sum.anomaliesResolved++;
    }
    for (const c of d.corrections) {
      if (c.status === "PENDING") sum.correctionsPending++;
      else if (c.status === "APPROVED") sum.correctionsApproved++;
      else if (c.status === "REJECTED") sum.correctionsRejected++;
    }
    for (const o of d.overtime) {
      if (o.status === "PENDING") sum.overtimePending += o.requestedMinutes;
      else if (o.status === "APPROVED") sum.overtimeApproved += o.requestedMinutes;
      else if (o.status === "REJECTED") sum.overtimeRejected += o.requestedMinutes;
    }
  }
  const signoffs = input.signoffs.filter(s => s.endsOn >= from && s.startsOn <= to && employment.covers(s.endsOn < to ? s.endsOn : to))
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  return { days: list, summary: sum, signoffs };
}

export const SOURCE_LABEL: Record<string, string> = { DEVICE: "App", KIOSK: "Kiosco", CORRECTION: "Corrección", SYSTEM_AUTO_CLOSE: "Cierre automático" };
export const OT_STATUS_LABEL: Record<string, string> = { PENDING: "Pendiente", APPROVED: "Aprobada", REJECTED: "Rechazada" };
export const CORRECTION_STATUS_LABEL: Record<string, string> = { PENDING: "Pendiente", APPROVED: "Aprobada", REJECTED: "Rechazada", CANCELLED: "Cancelada" };
export const RESOLUTION_LABEL: Record<string, string> = { PENDING: "Pendiente", APPROVED_PAID: "Aprobada con pago", APPROVED_UNPAID: "Aprobada sin pago", REJECTED: "Rechazada", EXCUSED: "Justificada" };
export const SIGNOFF_LABEL: Record<string, string> = { NONE: "Sin firma registrada", PENDING: "Pendiente de firma", EMPLOYEE_SIGNED: "Firmada por la persona", SUPERVISOR_APPROVED: "Aprobada por supervisión", DISPUTED: "En disputa" };
export const LEAVE_STATUS_LABEL: Record<string, string> = { APPROVED: "Aprobada", PENDING_APPROVAL: "Pendiente de aprobación", INTERRUPTED_BY_SICK_LEAVE: "Interrumpida por incapacidad" };

/** Filas del CSV (una por día). Pasar por toCsv() de lib/crm-csv.ts para neutralizar fórmulas. */
export function historyCsvRows(h: History, timeZone: string, labels: { punch: Record<string, string>; exception: Record<string, string> }): unknown[][] {
  const hhmm = (iso: string) => new Intl.DateTimeFormat("es-MX", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  const rows: unknown[][] = [["Fecha", "Turno programado", "Marcas (hora, tipo, origen)", "Minutos trabajados", "Minutos previstos", "Minutos extra calculados",
    "Retardo", "Horas extra solicitadas (estado)", "Ausencia", "Anomalías (resolución)", "Correcciones (estado, revisó, cuándo)", "Estado de la jornada"]];
  for (const d of h.days) {
    rows.push([
      d.date,
      d.shifts.map(s => hhmm(s.startUtc) + "-" + hhmm(s.endUtc)).join(" | "),
      d.punches.map(p => hhmm(p.atUtc) + " " + (labels.punch[p.type] ?? p.type) + " " + (SOURCE_LABEL[p.source] ?? p.source)).join(" | "),
      d.workedMinutes, d.expectedMinutes, d.overtimeMinutes, d.lateMinutesFlag ? "Sí" : "No",
      d.overtime.map(o => o.requestedMinutes + " min (" + (OT_STATUS_LABEL[o.status] ?? o.status) + ")").join(" | "),
      d.leave ? d.leave.label + " (" + (LEAVE_STATUS_LABEL[d.leave.status] ?? d.leave.status) + ")" : "",
      d.exceptions.map(e => (labels.exception[e.type] ?? e.type) + " (" + (RESOLUTION_LABEL[e.resolution] ?? e.resolution) + (e.resolvedByName ? ", " + e.resolvedByName : "") + ")").join(" | "),
      d.corrections.map(c => (labels.punch[c.punchType] ?? c.punchType) + " (" + (CORRECTION_STATUS_LABEL[c.status] ?? c.status) +
        (c.reviewedByName ? ", " + c.reviewedByName : "") + (c.reviewedAt ? ", " + c.reviewedAt.slice(0, 16).replace("T", " ") + " UTC" : "") + ")").join(" | "),
      d.timecardStatus ?? "",
    ]);
  }
  return rows;
}
