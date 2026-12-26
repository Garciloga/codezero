/**
 * Validadores proactivos: descanso entre jornadas, atestación de fin de turno, estado en tiempo real
 * con alertas preventivas y detección de retardos críticos con oferta automática de cobertura.
 */
import { MINUTE, minutesBetween, toIso, toMs } from "./time.ts";
import type { AttendancePolicy, AttestationResponses, RestPeriodRules, ScheduledShift, SessionState, WeekToDate } from "./types.ts";

// ---------------- Descanso mínimo entre jornadas ----------------
export function validateRestPeriod(lastClockOutUtc: string | null, newClockInUtc: string, rule: RestPeriodRules) {
  const requiredMinutes = Math.round(rule.minHoursBetweenShifts * 60);
  if (!lastClockOutUtc || rule.action === "DISABLED" || requiredMinutes === 0) return { ok: true as const, blocking: false, restMinutes: null as number | null, requiredMinutes, earliestAllowedUtc: null as string | null };
  const out = toMs(lastClockOutUtc), inn = toMs(newClockInUtc);
  const restMinutes = minutesBetween(out, inn);
  const ok = inn - out >= requiredMinutes * MINUTE;
  return { ok, blocking: !ok && rule.action === "BLOCK", restMinutes, requiredMinutes, earliestAllowedUtc: toIso(out + requiredMinutes * MINUTE) };
}

// ---------------- Atestación de fin de turno ----------------
export type AttestationOutcome = { alert: boolean; priority: "NONE" | "HIGH" | "URGENT"; reasons: string[]; blockAutoClose: boolean; createHrTicket: boolean };
/**
 * Si el empleado declara que no pudo tomar su descanso, que sufrió un incidente o que trabajó fuera de reloj,
 * se crea un ticket prioritario para RR. HH. y la sesión NO puede cerrarse/aprobarse automáticamente.
 */
export function evaluateAttestation(r: AttestationResponses): AttestationOutcome {
  const reasons: string[] = [];
  if (r.injuryOrIncident === true) reasons.push("INJURY_OR_INCIDENT");
  if (r.tookAllBreaks === false) reasons.push("MISSED_BREAKS");
  if (r.workedOffClock === true) reasons.push("WORKED_OFF_CLOCK");
  const alert = reasons.length > 0;
  return { alert, priority: r.injuryOrIncident ? "URGENT" : alert ? "HIGH" : "NONE", reasons, blockAutoClose: alert, createHrTicket: alert };
}

// ---------------- Estado del turno en tiempo real ----------------
export type ShiftStatusInput = {
  nowUtc: string; state: SessionState; policy: AttendancePolicy; shift: ScheduledShift | null;
  clockInUtc: string | null; currentSegmentStartUtc: string | null; mealTakenCodes: string[]; workedMinutesSoFar: number; weekToDate: WeekToDate;
  currentBreakCode: string | null;
};
export type PreventiveAlert = { code: string; severity: "INFO" | "WARNING" | "CRITICAL"; message: string; dueAtUtc: string | null };

export function computeShiftStatus(x: ShiftStatusInput) {
  const now = toMs(x.nowUtc), alerts: PreventiveAlert[] = [];
  const p = x.policy;
  const segmentSeconds = x.currentSegmentStartUtc ? Math.max(0, Math.floor((now - toMs(x.currentSegmentStartUtc)) / 1000)) : 0;
  if ((x.state === "OUT_OF_SHIFT" || x.state === "COMPLETED") && x.shift) {
    const st = toMs(x.shift.startUtc);
    const opens = st - p.punchWindow.earlyClockInLimitMins * MINUTE;
    if (now < opens) alerts.push({ code: "CLOCK_IN_WINDOW_NOT_OPEN", severity: "INFO", message: `Podrás registrar tu entrada a partir de ${toIso(opens)}.`, dueAtUtc: toIso(opens) });
    else if (now > st + p.gracePeriod.gracePeriodMins * MINUTE) alerts.push({ code: "LATE_FOR_SHIFT", severity: "CRITICAL", message: `Llevas ${minutesBetween(st, now)} minutos de retraso respecto a tu turno.`, dueAtUtc: toIso(st) });
  }
  if (x.state === "WORKING" && x.clockInUtc) {
    const cin = toMs(x.clockInUtc);
    for (const r of p.breakMeal.types) {
      if (!r.required || x.mealTakenCodes.includes(r.code)) continue;
      const deadline = cin + r.windowEndAfterMins * MINUTE;
      const left = Math.floor((deadline - now) / MINUTE);
      if (left <= 15 && left >= 0) alerts.push({ code: "BREAK_DEADLINE_SOON", severity: "WARNING", message: `Te quedan ${left} minutos para iniciar tu descanso obligatorio (${r.code}).`, dueAtUtc: toIso(deadline) });
      else if (left < 0) alerts.push({ code: "BREAK_DEADLINE_MISSED", severity: "CRITICAL", message: `Se venció la ventana de tu descanso obligatorio (${r.code}).`, dueAtUtc: toIso(deadline) });
    }
    const auto = cin + p.exceptions.autoClockOutAfterHours * 60 * MINUTE;
    if (auto - now <= 60 * MINUTE) alerts.push({ code: "AUTO_CLOCK_OUT_SOON", severity: "WARNING", message: `Tu turno se cerrará automáticamente en ${Math.max(0, Math.floor((auto - now) / MINUTE))} minutos.`, dueAtUtc: toIso(auto) });
    if (x.shift) {
      const end = toMs(x.shift.endUtc);
      const left = Math.floor((end - now) / MINUTE);
      if (left <= 10 && left >= 0) alerts.push({ code: "SHIFT_ENDING", severity: "INFO", message: `Tu turno termina en ${left} minutos.`, dueAtUtc: toIso(end) });
      if (left < 0 && p.overtime.requirePreApproval) alerts.push({ code: "OVERTIME_REQUIRES_APPROVAL", severity: "WARNING", message: "Estás fuera de tu horario: el tiempo extra requiere preaprobación.", dueAtUtc: toIso(end) });
    }
    if (p.overtime.regime === "MX_LFT") {
      const leftDouble = p.overtime.mxDoubleWeeklyCapMinutes - x.weekToDate.doubleMinutesUsed;
      if (leftDouble <= 60) alerts.push({ code: "WEEKLY_DOUBLE_OT_CAP_NEAR", severity: "WARNING", message: `Te quedan ${Math.max(0, leftDouble)} minutos de tiempo extra doble esta semana; después se paga triple.`, dueAtUtc: null });
    }
  }
  if (x.state === "ON_MEAL" || x.state === "ON_BREAK") {
    const r = p.breakMeal.types.find(b => b.code === x.currentBreakCode) ?? p.breakMeal.types.find(b => b.kind === (x.state === "ON_MEAL" ? "UNPAID_MEAL" : "PAID_REST"));
    if (r && x.currentSegmentStartUtc) {
      const minEnd = toMs(x.currentSegmentStartUtc) + r.minMinutes * MINUTE, maxEnd = toMs(x.currentSegmentStartUtc) + r.maxMinutes * MINUTE;
      if (now < minEnd && r.lockoutEarlyReturn) alerts.push({ code: "BREAK_LOCKOUT", severity: "INFO", message: `Podrás regresar de tu descanso en ${Math.ceil((minEnd - now) / MINUTE)} minutos.`, dueAtUtc: toIso(minEnd) });
      if (now > maxEnd) alerts.push({ code: "BREAK_TOO_LONG", severity: "WARNING", message: `Tu descanso supera el máximo de ${r.maxMinutes} minutos.`, dueAtUtc: toIso(maxEnd) });
    }
  }
  return { state: x.state, timerSeconds: segmentSeconds, workedMinutesSoFar: x.workedMinutesSoFar, alerts };
}

// ---------------- Retardos críticos y cobertura (Shift Bidding) ----------------
export type NoShowCandidate = { shiftId: string; employeeId: string; startUtc: string; isCritical: boolean; hasClockIn: boolean };
/** Turnos críticos que ya iniciaron hace `thresholdMins` o más sin CLOCK_IN. */
export function detectCriticalNoShows(shifts: NoShowCandidate[], nowUtc: string, thresholdMins: number) {
  const now = toMs(nowUtc);
  return shifts.filter(s => s.isCritical && !s.hasClockIn && now - toMs(s.startUtc) >= thresholdMins * MINUTE)
    .map(s => ({ ...s, minutesLate: minutesBetween(toMs(s.startUtc), now) }));
}

export type CoverageCandidate = {
  employeeId: string; available: boolean; weekWorkedMinutes: number; weekOvertimeMinutes: number; weekDoubleMinutesUsed: number;
  scheduledIntervals: { startUtc: string; endUtc: string }[]; lastClockOutUtc: string | null; qualifiedRoles: string[]; branchIds: string[];
};
/**
 * Empleados elegibles para cubrir un turno abierto: disponibles, sin traslape, con descanso suficiente y que
 * NO excedan su límite semanal de horas extra si toman el turno. Ordenados por menor costo (menos extra generada).
 */
export function rankCoverageCandidates(open: ScheduledShift, candidates: CoverageCandidate[], policy: AttendancePolicy) {
  const st = toMs(open.startUtc), en = toMs(open.endUtc);
  const minutes = minutesBetween(st, en) - open.expectedBreakMinutes;
  const ot = policy.overtime;
  const weeklyThreshold = ot.weeklyThresholdMinutes ?? policy.workSchedule.targetWeeklyMinutes;
  // Límite de extra semanal: LFT = 9 h al doble (más allá es ilegal como práctica habitual); otros = tope semanal o sin límite.
  const otCap = ot.regime === "MX_LFT" ? ot.mxDoubleWeeklyCapMinutes : ot.weeklyHardCapMinutes !== null ? Math.max(0, ot.weeklyHardCapMinutes - weeklyThreshold) : Infinity;
  const out: { employeeId: string; projectedOvertimeMinutes: number; reasonsRejected: string[] }[] = [];
  for (const c of candidates) {
    const reasons: string[] = [];
    if (!c.available) reasons.push("UNAVAILABLE");
    if (open.role && !c.qualifiedRoles.includes(open.role)) reasons.push("ROLE_NOT_QUALIFIED");
    if (open.branchId && !c.branchIds.includes(open.branchId)) reasons.push("BRANCH_NOT_ASSIGNED");
    if (c.scheduledIntervals.some(i => toMs(i.startUtc) < en && toMs(i.endUtc) > st)) reasons.push("OVERLAP");
    const rest = validateRestPeriod(c.lastClockOutUtc, open.startUtc, policy.restPeriod);
    if (!rest.ok) reasons.push("REST_PERIOD");
    const lastScheduledEnd = c.scheduledIntervals.map(i => toMs(i.endUtc)).filter(e => e <= st).sort((a, b) => b - a)[0];
    if (lastScheduledEnd !== undefined && !validateRestPeriod(toIso(lastScheduledEnd), open.startUtc, policy.restPeriod).ok) reasons.push("REST_PERIOD_SCHEDULED");
    const projectedOt = Math.max(0, c.weekWorkedMinutes + minutes - weeklyThreshold) - c.weekOvertimeMinutes;
    const totalOt = c.weekOvertimeMinutes + Math.max(0, projectedOt);
    if (totalOt > otCap) reasons.push("WEEKLY_OVERTIME_LIMIT");
    out.push({ employeeId: c.employeeId, projectedOvertimeMinutes: Math.max(0, projectedOt), reasonsRejected: [...new Set(reasons)] });
  }
  const eligible = out.filter(o => o.reasonsRejected.length === 0).sort((a, b) => a.projectedOvertimeMinutes - b.projectedOvertimeMinutes || a.employeeId.localeCompare(b.employeeId));
  return { eligible, rejected: out.filter(o => o.reasonsRejected.length > 0), shiftMinutes: minutes };
}
