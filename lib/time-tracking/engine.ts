/**
 * Motor de cálculo diario de Time Tracking.
 *
 * Secuencia (en este orden, cada paso deja rastro en `trace`):
 *  1. Raw punches → orden cronológico (hora del dispositivo) y validación con la máquina de estados.
 *  2. Auto-cierre de turnos abiertos (exceptions.autoClockOutAfterHours).
 *  3. Redondeo independiente de entrada, salida y descansos.
 *  4. Recorte por ventana de entrada anticipada y detección de retardo / salida anticipada.
 *  5. Descansos: validación de duración y ventana, deducción automática de comida no registrada.
 *  6. Clasificación minuto a minuto en hora local: nocturno, domingo, festivo y proyecto.
 *  7. Horas extra escalonadas (diarias y semanales acumuladas): LFT México 2x/3x, FLSA, UE o tramos propios.
 *  8. Preaprobación, banco de horas, primas (dominical, festivo, nocturna) y montos.
 *  9. Validador de descanso entre jornadas, verificación y atestación.
 *
 * Función pura y determinista: mismo input → mismo output. No toca BD.
 */
import { evaluateAttestation, validateRestPeriod } from "./proactive.ts";
import { replay } from "./state-machine.ts";
import { effectiveMexicanPolicy } from "./mx-compliance.ts";
import { inLocalWindow, localParts, MINUTE, minutesBetween, roundInstant, toIso, toMs } from "./time.ts";
import type { Allocation, BreakTypeRule, BucketLine, CalcInput, CalcResult, ExceptionDraft, ExceptionType, PayBucket, RawPunch, Severity } from "./types.ts";

type Interval = { start: number; end: number; projectId: string | null; taskId: string | null; costCenterId: string | null; isBillable: boolean };
type BreakSeg = { start: number; end: number; rule: BreakTypeRule | null; kind: "PAID_REST" | "UNPAID_MEAL"; implicitEnd: boolean };

/** LFT art. 60: la jornada nocturna es la comprendida entre las 20:00 y las 06:00. */
const LEGAL_NIGHT = { start: "20:00", end: "06:00" };
/** LFT art. 60: una jornada mixta con 3.5 h o más de periodo nocturno se considera nocturna. */
const MIXED_TO_NIGHT_MINUTES = 210;

const MULT: Record<PayBucket, number> = {
  REGULAR: 1, OVERTIME_150: 1.5, OVERTIME_200: 2, OVERTIME_300: 3, NIGHT_DIFFERENTIAL: 0, SUNDAY_PREMIUM: 0,
  HOLIDAY_WORKED: 0, PAID_BREAK: 1, UNPAID_MEAL_DEDUCTION: 0, TARDINESS_DEDUCTION: -1, COMP_TIME_ACCRUED: 0,
};

export function calculateDailyTimecard(input: CalcInput): CalcResult {
  const { timezone: tz } = input;
  // En recálculos históricos y turnos a futuro se usa la fecha local del evento, no el reloj del servidor.
  const referenceUtc = input.shift?.startUtc ?? [...input.punches].sort((a, b) => a.recordedAtUtc.localeCompare(b.recordedAtUtc))[0]?.recordedAtUtc ?? input.nowUtc;
  const policy = effectiveMexicanPolicy(input.policy, localParts(toMs(referenceUtc), tz).date);
  const trace: string[] = [];
  const exceptions: ExceptionDraft[] = [];
  const raise = (type: ExceptionType, severity: Severity, at: number, detail: Record<string, unknown> = {}, blocksAutoApproval = false) => {
    if (!exceptions.some(e => e.type === type && e.occurredAtUtc === toIso(at))) exceptions.push({ type, severity, occurredAtUtc: toIso(at), detail, blocksAutoApproval });
  };
  const now = toMs(input.nowUtc);
  const shiftStart = input.shift ? toMs(input.shift.startUtc) : null;
  const shiftEnd = input.shift ? toMs(input.shift.endUtc) : null;
  // Only boundary-aligned PTO can suppress arrival/departure exceptions safely.
  // An interior absence requires multi-session attendance reconciliation.
  let expectedAttendanceStart=shiftStart,expectedAttendanceEnd=shiftEnd;
  if(shiftStart!==null&&shiftEnd!==null){
    for(const leave of input.approvedLeaveIntervals??[]){
      const begin=toMs(leave.startUtc),finish=toMs(leave.endUtc);
      if(begin===shiftStart&&finish>shiftStart&&finish<shiftEnd)
        expectedAttendanceStart=finish;
      if(finish===shiftEnd&&begin>shiftStart&&begin<shiftEnd)
        expectedAttendanceEnd=begin;
    }
  }

  // ---- 1. Orden y máquina de estados ----
  const punches = [...input.punches].sort((a, b) => toMs(a.recordedAtUtc) - toMs(b.recordedAtUtc) || a.clientPunchId.localeCompare(b.clientPunchId));
  const valid: RawPunch[] = [];
  let state: CalcResult["finalState"] = "OUT_OF_SHIFT";
  for (const p of punches) {
    const r = replay(state, [{ type: p.type, breakKind: p.breakKind }]);
    if (r.errors.length) { raise("INVALID_SEQUENCE", "MEDIUM", toMs(p.recordedAtUtc), { punchId: p.id, type: p.type, from: state }); continue; }
    // Una sesión cubre un solo turno: un segundo CLOCK_IN tras cerrar pertenece a otra sesión.
    if (p.type === "CLOCK_IN" && valid.length) { raise("INVALID_SEQUENCE", "LOW", toMs(p.recordedAtUtc), { punchId: p.id, reason: "SECOND_CLOCK_IN_IN_SESSION" }); continue; }
    state = r.state; valid.push(p);
  }
  trace.push(`punches:${punches.length} valid:${valid.length}`);
  const clockIn = valid.find(p => p.type === "CLOCK_IN");
  const empty = (): CalcResult => ({ employeeId: input.employeeId, sessionId: input.sessionId, workDateLocal: shiftStart ? localParts(shiftStart, tz).date : localParts(now, tz).date, dayType: "DAY", finalState: state, effectiveStartUtc: null, effectiveEndUtc: null, workedMinutes: 0, regularMinutes: 0, overtimeMinutes: 0, buckets: [], exceptions, allocations: [], compTimeAccruedMinutes: 0, totalAmountCents: input.hourlyRateCents === null ? null : 0, trace });
  if (!clockIn) { trace.push("no-clock-in"); return empty(); }

  const rawIn = toMs(clockIn.recordedAtUtc);
  const clockOut = valid.find(p => p.type === "CLOCK_OUT");
  let rawOut: number;
  let provisional = false;
  // ---- 2. Auto-cierre ----
  if (clockOut) rawOut = toMs(clockOut.recordedAtUtc);
  else {
    const limit = rawIn + policy.exceptions.autoClockOutAfterHours * 60 * MINUTE;
    if (now >= limit) {
      // Se cierra en la hora programada de salida si existe (supuesto más conservador); si no, en el límite.
      rawOut = shiftEnd && shiftEnd > rawIn && shiftEnd <= limit ? shiftEnd : limit;
      state = "AUTO_CLOSED_ANOMALY";
      raise("MISSING_CLOCK_OUT", "HIGH", rawOut, { autoClosedAtUtc: toIso(rawOut) }, true);
      raise("AUTO_CLOSED_SHIFT", "HIGH", rawOut, { afterHours: policy.exceptions.autoClockOutAfterHours }, true);
      trace.push("auto-closed");
    } else { rawOut = now; provisional = true; trace.push("provisional:open-session"); }
  }

  // A split shift has independently recorded work segments before/after leave.
  // Never synthesize paid minutes from the approved absence. A shift-level
  // reconciliation must certify remaining work, so each partial timecard
  // stays in NEEDS_REVIEW until its scheduled segments have been checked.
  if(shiftStart!==null&&shiftEnd!==null){
    for(const leave of input.approvedLeaveIntervals??[]){
      const lStart=toMs(leave.startUtc),lEnd=toMs(leave.endUtc);
      const overlap=Math.min(rawOut,lEnd)-Math.max(rawIn,lStart);
      if(overlap>0)raise("LEAVE_WORK_OVERLAP","HIGH",rawIn,
        {leaveStartUtc:leave.startUtc,leaveEndUtc:leave.endUtc,
          overlapMinutes:Math.ceil(overlap/MINUTE)},true);
      if(lStart>shiftStart&&lEnd<shiftEnd){
        if(rawIn>=lEnd)expectedAttendanceStart=Math.max(expectedAttendanceStart??shiftStart,lEnd);
        if(rawOut<=lStart)expectedAttendanceEnd=Math.min(expectedAttendanceEnd??shiftEnd,lStart);
        raise("LEAVE_SPLIT_SHIFT_REVIEW","MEDIUM",rawIn,
          {leaveStartUtc:leave.startUtc,leaveEndUtc:leave.endUtc},true);
      }
    }
  }

  // ---- 3. Redondeo ----
  let start = roundInstant(rawIn, policy.rounding.clockIn, "start", tz);
  let end = provisional ? rawOut : roundInstant(rawOut, policy.rounding.clockOut, "end", tz);
  trace.push(`rounded:${toIso(start)}→${toIso(end)}`);

  // ---- 4. Ventana de entrada, retardos y salida anticipada ----
  const g = policy.gracePeriod, pw = policy.punchWindow;
  let tardinessDeduction = 0;
  if (shiftStart !== null && shiftEnd !== null) {
    if (start < shiftStart) {
      const early = minutesBetween(start, shiftStart);
      if (early > pw.earlyClockInLimitMins) raise("EARLY_CLOCK_IN", pw.earlyClockInAction === "BLOCK" ? "HIGH" : "LOW", rawIn, { earlyMinutes: early, limit: pw.earlyClockInLimitMins });
      if (pw.earlyClockInAction === "ALLOW_AND_PAY") start = Math.max(start, shiftStart - pw.earlyClockInLimitMins * MINUTE);
      else start = shiftStart; // BLOCK (llegó por sincronización offline) o ALLOW_UNPAID_UNTIL_SHIFT_START
      trace.push(`early-window:${pw.earlyClockInAction}`);
    }
    const late = minutesBetween(expectedAttendanceStart??shiftStart, start);
    if (late > g.gracePeriodMins) {
      const absence = g.absenceAfterMins > 0 && late >= g.absenceAfterMins;
      const sev: Severity = absence ? "CRITICAL" : late >= g.majorTardinessMins ? "HIGH" : late >= g.minorTardinessMins ? "MEDIUM" : "LOW";
      raise("LATE_ARRIVAL", sev, rawIn, { lateMinutes: late, level: absence ? "ABSENCE" : sev === "HIGH" ? "MAJOR" : sev === "MEDIUM" ? "MINOR" : "WITHIN_MINOR", countsAsAbsence: absence, countsTowardAccumulation: true }, absence);
      // Solo aplica a esquemas con salario base (para pago por hora el tiempo simplemente no se trabajó).
      if (g.deductLateMinutes) tardinessDeduction = late - g.gracePeriodMins;
    }
    if (!provisional && end < (expectedAttendanceEnd??shiftEnd) - g.earlyDepartureGraceMins * MINUTE) raise("EARLY_DEPARTURE", "MEDIUM", rawOut, { earlyMinutes: minutesBetween(end, expectedAttendanceEnd??shiftEnd) });
    if (!provisional && end > shiftEnd + pw.lateClockOutLimitMins * MINUTE) raise("LATE_CLOCK_OUT", "LOW", rawOut, { lateMinutes: minutesBetween(shiftEnd, end), limit: pw.lateClockOutLimitMins });
  }
  if (end <= start) { trace.push("non-positive-span"); return { ...empty(), effectiveStartUtc: toIso(start), effectiveEndUtc: toIso(Math.max(start, end)) }; }

  // ---- 5. Segmentos de trabajo y descansos ----
  const rules = policy.breakMeal.types;
  const ruleFor = (p: RawPunch) => rules.find(r => r.code === p.breakCode) ?? rules.find(r => r.kind === (p.breakKind ?? "UNPAID_MEAL")) ?? null;
  const breaks: BreakSeg[] = [];
  const work: Interval[] = [];
  let ctx = { projectId: clockIn.projectId ?? null, taskId: clockIn.taskId ?? null, costCenterId: clockIn.costCenterId ?? null, isBillable: clockIn.isBillable ?? false };
  let cursor = start; let openBreak: { start: number; p: RawPunch } | null = null;
  const pushWork = (a: number, b: number) => { const s = Math.max(a, start), e = Math.min(b, end); if (e > s) work.push({ start: s, end: e, ...ctx }); };
  for (const p of valid) {
    if (p.type === "CLOCK_IN") continue;
    const t = Math.min(Math.max(toMs(p.recordedAtUtc), start), end);
    if (p.type === "JOB_SWITCH") { if (!openBreak) { pushWork(cursor, t); cursor = t; } ctx = { projectId: p.projectId ?? null, taskId: p.taskId ?? null, costCenterId: p.costCenterId ?? null, isBillable: p.isBillable ?? false }; }
    else if (p.type === "BREAK_START") { const bs = roundInstant(t, policy.rounding.breaks, "end", tz); pushWork(cursor, bs); openBreak = { start: bs, p }; }
    else if (p.type === "BREAK_END" && openBreak) {
      const be = Math.max(openBreak.start, roundInstant(t, policy.rounding.breaks, "start", tz));
      breaks.push({ start: openBreak.start, end: be, rule: ruleFor(openBreak.p), kind: openBreak.p.breakKind ?? "UNPAID_MEAL", implicitEnd: false });
      openBreak = null; cursor = be;
    }
  }
  if (openBreak) { breaks.push({ start: openBreak.start, end, rule: ruleFor(openBreak.p), kind: openBreak.p.breakKind ?? "UNPAID_MEAL", implicitEnd: !provisional }); cursor = end; }
  else pushWork(cursor, end);

  let paidBreakMinutes = 0, recordedMealMinutes = 0;
  for (const b of breaks) {
    const mins = minutesBetween(b.start, b.end);
    const r = b.rule; const offset = minutesBetween(start, b.start);
    if (b.implicitEnd) raise("SHORT_MEAL_BREAK", "LOW", b.start, { reason: "BREAK_NOT_CLOSED_BEFORE_CLOCK_OUT", minutes: mins });
    if (b.kind === "PAID_REST") { paidBreakMinutes += mins; work.push({ start: b.start, end: b.end, ...ctx }); } // el descanso pagado cuenta como tiempo trabajado
    else recordedMealMinutes += mins;
    if (!r) continue;
    if (mins < r.minMinutes && b.kind === "UNPAID_MEAL") raise("SHORT_MEAL_BREAK", "MEDIUM", b.start, { code: r.code, minutes: mins, minimum: r.minMinutes });
    if (mins > r.maxMinutes) raise("LONG_BREAK", "LOW", b.start, { code: r.code, minutes: mins, maximum: r.maxMinutes });
    if (offset < r.windowStartAfterMins || offset > r.windowEndAfterMins) raise("BREAK_OUTSIDE_WINDOW", "LOW", b.start, { code: r.code, startedAfterMinutes: offset, window: [r.windowStartAfterMins, r.windowEndAfterMins] });
  }
  work.sort((a, b) => a.start - b.start);

  // Comida obligatoria no registrada: deducción automática o excepción.
  let autoDeductedMeal = 0;
  const spanMinutes = minutesBetween(start, end);
  for (const r of rules) {
    if (!r.required || r.kind !== "UNPAID_MEAL" || spanMinutes <= r.requiredAfterWorkedMins || provisional) continue;
    if (breaks.some(b => b.rule?.code === r.code)) continue;
    if (r.autoDeductIfMissing) {
      // Se descuenta en el inicio de la ventana permitida (o lo más cercano dentro del turno).
      const at = Math.min(start + r.windowStartAfterMins * MINUTE, end - r.minMinutes * MINUTE);
      autoDeductedMeal += carve(work, at, at + r.minMinutes * MINUTE);
      trace.push(`auto-deduct-meal:${r.code}`);
    } else raise("MISSING_MEAL_BREAK", "MEDIUM", start, { code: r.code, workedSpanMinutes: spanMinutes });
  }

  // ---- 6. Clasificación minuto a minuto ----
  const holidays = new Set(input.holidays);
  const sd = policy.shiftDifferential;
  let worked = 0, legalNight = 0, diffNight = 0, sunday = 0, holiday = 0;
  const alloc = new Map<string, Allocation>();
  for (const iv of work) {
    const key = `${iv.projectId}|${iv.taskId}|${iv.costCenterId}|${iv.isBillable}`;
    const a = alloc.get(key) ?? { projectId: iv.projectId, taskId: iv.taskId, costCenterId: iv.costCenterId, isBillable: iv.isBillable, minutes: 0 };
    for (let t = iv.start; t + MINUTE <= iv.end; t += MINUTE) {
      const lp = localParts(t, tz);
      worked++; a.minutes++;
      if (inLocalWindow(lp.minuteOfDay, LEGAL_NIGHT.start, LEGAL_NIGHT.end)) legalNight++;
      if (sd.night.enabled && inLocalWindow(lp.minuteOfDay, sd.night.startLocal, sd.night.endLocal)) diffNight++;
      if (lp.weekday === 0) sunday++;
      if (holidays.has(lp.date)) holiday++;
    }
    alloc.set(key, a);
  }
  const dayType: CalcResult["dayType"] = legalNight === 0 ? "DAY" : legalNight >= MIXED_TO_NIGHT_MINUTES ? "NIGHT" : "MIXED";
  trace.push(`worked:${worked} night:${legalNight} type:${dayType}`);

  // ---- 7. Horas extra ----
  const ot = policy.overtime, wtd = input.weekToDate;
  const maxDaily = policy.workSchedule.maxDailyMinutes[dayType];
  const dailyThreshold = ot.dailyThresholdMinutes ?? (ot.regime === "US_FLSA" ? null : maxDaily);
  const otm: Record<"OVERTIME_150" | "OVERTIME_200" | "OVERTIME_300", number> = { OVERTIME_150: 0, OVERTIME_200: 0, OVERTIME_300: 0 };
  const weeklyExcess = ot.weeklyThresholdMinutes === null ? 0 : Math.max(0, Math.max(0, wtd.workedMinutes + worked - ot.weeklyThresholdMinutes) - wtd.overtimeMinutes);
  if (ot.regime === "MX_LFT") {
    const daily = dailyThreshold === null ? 0 : Math.max(0, worked - dailyThreshold);
    const total = Math.min(worked, Math.max(daily, weeklyExcess));
    // LFT arts. 66 y 68: topes efectivos de jornada extraordinaria según la fecha local (transitorios 2026–2030).
    const doubleBudget = wtd.daysWithOvertime < ot.mxDoubleMaxDaysPerWeek ? Math.max(0, Math.min(ot.mxDoubleDailyCapMinutes, ot.mxDoubleWeeklyCapMinutes - wtd.doubleMinutesUsed)) : 0;
    otm.OVERTIME_200 = Math.min(total, doubleBudget);
    otm.OVERTIME_300 = total - otm.OVERTIME_200;
    if (daily > ot.mxDoubleDailyCapMinutes) raise("MAX_DAILY_HOURS_EXCEEDED", "HIGH", end, { workedMinutes: worked, legalMaxMinutes: maxDaily, overtimeMinutes: daily, dayType });
  } else {
    let dailyTotal = 0;
    for (let i = 0; i < ot.dailyTiers.length; i++) {
      const t = ot.dailyTiers[i], next = ot.dailyTiers[i + 1]?.afterMinutes ?? Infinity;
      const m = Math.max(0, Math.min(worked, next) - t.afterMinutes);
      otm[t.bucket] += m; dailyTotal += m;
    }
    if (ot.dailyTiers.length === 0 && dailyThreshold !== null) { const m = Math.max(0, worked - dailyThreshold); otm.OVERTIME_150 += m; dailyTotal += m; }
    // FLSA: las horas extra diarias ya pagadas no se vuelven a contar en el excedente semanal.
    const weeklyOnly = Math.max(0, Math.min(worked, weeklyExcess) - dailyTotal);
    otm[ot.weeklyBucket] += weeklyOnly;
    if (ot.weeklyHardCapMinutes !== null && wtd.workedMinutes + worked > ot.weeklyHardCapMinutes) raise("WEEKLY_CAP_EXCEEDED", "HIGH", end, { weekMinutes: wtd.workedMinutes + worked, capMinutes: ot.weeklyHardCapMinutes });
  }
  let overtime = otm.OVERTIME_150 + otm.OVERTIME_200 + otm.OVERTIME_300;
  trace.push(`overtime:${ot.regime}:${overtime}`);

  // ---- 8a. Preaprobación ----
  if (ot.requirePreApproval && overtime > input.overtimePreApprovedMinutes && !provisional) {
    const unapproved = overtime - input.overtimePreApprovedMinutes;
    if (ot.unapprovedBehavior === "CAP_AT_SCHEDULED") {
      let left = unapproved;
      for (const b of ["OVERTIME_300", "OVERTIME_200", "OVERTIME_150"] as const) { const take = Math.min(left, otm[b]); otm[b] -= take; left -= take; }
      worked -= unapproved; overtime -= unapproved;
      raise("UNAPPROVED_OVERTIME", "LOW", end, { unapprovedMinutes: unapproved, behavior: "CAP_AT_SCHEDULED", paid: false });
    } else raise("UNAPPROVED_OVERTIME", ot.unapprovedBehavior === "FLAG_EXCEPTION" ? "MEDIUM" : "LOW", end, { unapprovedMinutes: unapproved, behavior: ot.unapprovedBehavior, paid: true }, ot.unapprovedBehavior === "FLAG_EXCEPTION");
  }

  // ---- 8b. Banco de horas ----
  let compAccrued = 0, banked = 0;
  const cb = policy.compTimeBank;
  if (cb.enabled && input.overtimeDestination === "COMP_BANK" && overtime > 0 && cb.conversionFactor > 0) {
    const room = Math.max(0, cb.maxBalanceMinutes - input.compBankBalanceMinutes);
    let convertible = Math.min(overtime, Math.floor(room / cb.conversionFactor));
    const converted = convertible;
    for (const b of ["OVERTIME_150", "OVERTIME_200", "OVERTIME_300"] as const) { const take = Math.min(convertible, otm[b]); otm[b] -= take; convertible -= take; }
    compAccrued = Math.floor(converted * cb.conversionFactor);
    overtime -= converted; banked = converted;
    trace.push(`comp-bank:${converted}min→${compAccrued}min`);
  }

  // ---- 8c. Cubetas y montos ----
  const rate = input.hourlyRateCents;
  const lines: BucketLine[] = [];
  const add = (bucket: PayBucket, minutes: number, multiplier = MULT[bucket], fixedAmount: number | null = null) => {
    if (minutes <= 0) return;
    lines.push({ bucket, minutes, multiplier, amountCents: fixedAmount ?? (rate === null ? null : Math.round((rate * minutes * multiplier) / 60)) });
  };
  // Minutos convertidos al banco no se pagan ni como ordinarios ni como extra.
  const paidBreak = Math.min(paidBreakMinutes, Math.max(0, worked - overtime - banked));
  const regular = Math.max(0, worked - overtime - banked - paidBreak);
  add("REGULAR", regular);
  add("PAID_BREAK", paidBreak);
  add("OVERTIME_150", otm.OVERTIME_150); add("OVERTIME_200", otm.OVERTIME_200); add("OVERTIME_300", otm.OVERTIME_300);
  // Primas: multiplicadores ADICIONALES sobre salario ordinario (no reemplazan la cubeta base).
  if (sd.sundayPremiumPct > 0) add("SUNDAY_PREMIUM", sunday, sd.sundayPremiumPct / 100);
  if (sd.holidayWorkedExtraPct > 0) add("HOLIDAY_WORKED", holiday, sd.holidayWorkedExtraPct / 100);
  if (sd.night.enabled) {
    if (sd.night.mode === "PERCENT") add("NIGHT_DIFFERENTIAL", diffNight, sd.night.percent / 100);
    else add("NIGHT_DIFFERENTIAL", diffNight, 0, Math.round((sd.night.fixedCentsPerHour * diffNight) / 60));
  }
  add("UNPAID_MEAL_DEDUCTION", recordedMealMinutes + autoDeductedMeal);
  add("TARDINESS_DEDUCTION", tardinessDeduction);
  add("COMP_TIME_ACCRUED", compAccrued);

  // ---- 9. Descanso entre jornadas, verificación y atestación ----
  if (input.previousClockOutUtc) {
    const rp = validateRestPeriod(input.previousClockOutUtc, toIso(rawIn), policy.restPeriod);
    if (!rp.ok) raise("REST_PERIOD_VIOLATION_BETWEEN_SHIFTS", rp.blocking ? "HIGH" : "MEDIUM", rawIn, { restMinutes: rp.restMinutes, requiredMinutes: rp.requiredMinutes });
  }
  for (const p of valid) {
    const at = toMs(p.recordedAtUtc);
    for (const f of p.flags ?? []) raise(f, f === "CLOCK_TAMPERING" || f === "BIOMETRIC_MISMATCH" ? "HIGH" : "MEDIUM", at, { punchId: p.id, punchType: p.type }, f === "CLOCK_TAMPERING");
  }
  if (clockOut?.attestation) {
    const att = evaluateAttestation(clockOut.attestation);
    if (att.alert) raise("ATTESTATION_ALERT", att.priority === "URGENT" ? "CRITICAL" : "HIGH", toMs(clockOut.recordedAtUtc), { reasons: att.reasons, comment: clockOut.attestation.comment ?? null }, true);
  }

  const total = rate === null ? null : lines.reduce((s, l) => s + (l.amountCents ?? 0), 0);
  return {
    employeeId: input.employeeId, sessionId: input.sessionId, workDateLocal: localParts(start, tz).date, dayType,
    finalState: provisional ? state : state === "AUTO_CLOSED_ANOMALY" ? state : "COMPLETED",
    effectiveStartUtc: toIso(start), effectiveEndUtc: toIso(end), workedMinutes: worked, regularMinutes: regular + paidBreak,
    overtimeMinutes: overtime, buckets: lines, exceptions, allocations: [...alloc.values()].filter(a => a.minutes > 0),
    compTimeAccruedMinutes: compAccrued, totalAmountCents: total, trace,
  };
}

/** Quita [a,b) de los intervalos de trabajo (in-place). Devuelve los minutos efectivamente removidos. */
function carve(work: Interval[], a: number, b: number): number {
  let removed = 0;
  for (let i = work.length - 1; i >= 0; i--) {
    const iv = work[i];
    const s = Math.max(iv.start, a), e = Math.min(iv.end, b);
    if (e <= s) continue;
    removed += minutesBetween(s, e);
    const parts: Interval[] = [];
    if (iv.start < s) parts.push({ ...iv, end: s });
    if (e < iv.end) parts.push({ ...iv, start: e });
    work.splice(i, 1, ...parts);
  }
  return removed;
}

/** Acumulación de retardos en el periodo (p. ej. 3 retardos = 1 falta injustificada). */
export function evaluateTardinessAccumulation(tardiesInPeriod: number, rule: CalcInput["policy"]["gracePeriod"]["accumulation"]) {
  if (rule.action === "NONE" || rule.tardiesPerPeriod <= 0) return { triggered: 0, action: "NONE" as const, deductMinutes: 0 };
  const triggered = Math.floor(tardiesInPeriod / rule.tardiesPerPeriod);
  return { triggered, action: rule.action, deductMinutes: rule.action === "DEDUCT_MINUTES" ? triggered * rule.deductMinutes : 0 };
}
