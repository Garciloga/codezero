import test from "node:test";
import assert from "node:assert/strict";
import { calculateDailyTimecard, evaluateTardinessAccumulation } from "../lib/time-tracking/engine.ts";
import { MX_LFT_POLICY, US_FLSA_POLICY, EU_WTD_POLICY, resolvePolicy, validatePolicy } from "../lib/time-tracking/policy.ts";
import { roundInstant } from "../lib/time-tracking/time.ts";
import { transition, replay } from "../lib/time-tracking/state-machine.ts";
import { validatePunchBatch, insideGeofence, ipInCidr, canonicalPunchPayload } from "../lib/time-tracking/capture.ts";
import { validateRestPeriod, evaluateAttestation, computeShiftStatus, detectCriticalNoShows, rankCoverageCandidates } from "../lib/time-tracking/proactive.ts";
import { buildPayrollExport } from "../lib/time-tracking/payroll-export.ts";

const TZ = "America/Mexico_City"; // UTC-6 sin horario de verano desde 2022
const clone = o => structuredClone(o);
let n = 0;
const punch = (type, localIso, extra = {}) => ({ id: `p${++n}`, clientPunchId: `client-${String(++n).padStart(6, "0")}`, type, recordedAtUtc: new Date(`${localIso}-06:00`).toISOString(), receivedAtUtc: new Date(`${localIso}-06:00`).toISOString(), timezoneOffsetMinutes: -360, ianaTimezone: TZ, isOfflineSync: false, ...extra });
const wtd0 = { workedMinutes: 0, overtimeMinutes: 0, doubleMinutesUsed: 0, daysWithOvertime: 0 };
const base = (policy, punches, over = {}) => ({ employeeId: "e1", sessionId: "s1", timezone: TZ, punches, shift: { id: "sh1", startUtc: new Date("2026-11-04T09:00:00-06:00").toISOString(), endUtc: new Date("2026-11-04T18:00:00-06:00").toISOString(), expectedBreakMinutes: 60 }, policy, holidays: [], weekToDate: wtd0, overtimePreApprovedMinutes: 600, overtimeDestination: "PAY", compBankBalanceMinutes: 0, previousClockOutUtc: null, hourlyRateCents: 6000, nowUtc: "2026-11-05T12:00:00Z", ...over });
const bucket = (r, b) => r.buckets.find(x => x.bucket === b)?.minutes ?? 0;
const has = (r, t) => r.exceptions.some(e => e.type === t);

test("presets válidos y herencia por nivel (Empleado sobrescribe Sucursal sobrescribe Empresa)", () => {
  for (const p of [MX_LFT_POLICY, US_FLSA_POLICY, EU_WTD_POLICY]) assert.deepEqual(validatePolicy(p), []);
  const { policy, trace } = resolvePolicy([
    { level: "EMPLOYEE", patch: { gracePeriod: { gracePeriodMins: 0 } } },
    { level: "ORGANIZATION", base: "MX_LFT", patch: { gracePeriod: { gracePeriodMins: 15, minorTardinessMins: 16 } } },
    { level: "BRANCH", patch: { gracePeriod: { gracePeriodMins: 5 }, restPeriod: { action: "BLOCK" } } },
  ]);
  assert.equal(policy.gracePeriod.gracePeriodMins, 0);
  assert.equal(policy.gracePeriod.minorTardinessMins, 16);
  assert.equal(policy.restPeriod.action, "BLOCK");
  assert.equal(policy.overtime.regime, "MX_LFT");
  assert.deepEqual(trace.slice(0, 2), ["preset:MX_LFT", "ORGANIZATION:gracePeriod"]);
  assert.equal(MX_LFT_POLICY.gracePeriod.gracePeriodMins, 10, "los presets no se mutan");
  const bad = clone(MX_LFT_POLICY); bad.rounding.clockIn.interval = "7_MIN"; bad.breakMeal.types[0].maxMinutes = 1;
  const errs = validatePolicy(bad);
  assert.ok(errs.includes("rounding.clockIn.interval:ENUM") && errs.includes("breakMeal.types[0].maxMinutes:LT_MIN"), errs.join());
});

test("redondeo: simétrico (regla 7/8 FLSA), a favor del empleado y del empleador", () => {
  const t = m => Date.parse(`2026-11-04T09:${String(m).padStart(2, "0")}:00-06:00`);
  const iso = ms => new Date(ms).toISOString().slice(11, 16);
  const q = { interval: "15_MIN", direction: "NEAREST_SYMMETRIC" };
  assert.equal(iso(roundInstant(t(7), q, "start", TZ)), "15:00");
  assert.equal(iso(roundInstant(t(8), q, "start", TZ)), "15:15");
  assert.equal(iso(roundInstant(t(8), { ...q, direction: "ALWAYS_FAVOR_EMPLOYEE" }, "start", TZ)), "15:00");
  assert.equal(iso(roundInstant(t(8), { ...q, direction: "ALWAYS_FAVOR_EMPLOYEE" }, "end", TZ)), "15:15");
  assert.equal(iso(roundInstant(t(8), { ...q, direction: "ALWAYS_FAVOR_EMPLOYER" }, "start", TZ)), "15:15");
  assert.equal(iso(roundInstant(t(4), { interval: "6_MIN_TENTH_HOUR", direction: "NEAREST_SYMMETRIC" }, "end", TZ)), "15:06");
  // Zona con desfase de 45 min: el redondeo se alinea a la hora local.
  const np = Date.parse("2026-11-04T09:07:00+05:45");
  assert.equal(new Date(roundInstant(np, q, "start", "Asia/Kathmandu")).toISOString(), new Date("2026-11-04T09:00:00+05:45").toISOString());
});

test("máquina de estados: transiciones válidas, inválidas y salida durante descanso", () => {
  assert.deepEqual(transition("OUT_OF_SHIFT", "CLOCK_IN"), { ok: true, next: "WORKING" });
  assert.equal(transition("WORKING", "BREAK_START").ok, false);
  assert.equal(transition("WORKING", "BREAK_START", "UNPAID_MEAL").next, "ON_MEAL");
  assert.equal(transition("ON_MEAL", "CLOCK_IN").ok, false);
  assert.equal(transition("ON_BREAK", "CLOCK_OUT").implicitBreakEnd, true);
  const r = replay("OUT_OF_SHIFT", [{ type: "CLOCK_IN" }, { type: "BREAK_END" }, { type: "CLOCK_OUT" }]);
  assert.equal(r.state, "COMPLETED"); assert.deepEqual(r.errors, [{ index: 1, code: "INVALID_TRANSITION" }]);
});

test("LFT: jornada diurna 9-19 con comida de 1h → 9h trabajadas, 1h extra doble", () => {
  const r = calculateDailyTimecard(base(MX_LFT_POLICY, [punch("CLOCK_IN", "2026-11-04T09:00:00"), punch("BREAK_START", "2026-11-04T13:00:00", { breakKind: "UNPAID_MEAL" }), punch("BREAK_END", "2026-11-04T14:00:00"), punch("CLOCK_OUT", "2026-11-04T19:00:00")]));
  assert.equal(r.dayType, "DAY");
  assert.equal(r.workedMinutes, 540);
  assert.equal(bucket(r, "REGULAR"), 480);
  assert.equal(bucket(r, "OVERTIME_200"), 60);
  assert.equal(bucket(r, "UNPAID_MEAL_DEDUCTION"), 60);
  assert.equal(r.totalAmountCents, 480 * 100 + 60 * 200, "6000 c/h = 100 c/min");
  assert.equal(r.finalState, "COMPLETED");
});

test("LFT: excedente de 9h semanales y 4.º día con extra se pagan al triple; jornada nocturna 7h", () => {
  const punches = [punch("CLOCK_IN", "2026-11-04T09:00:00"), punch("CLOCK_OUT", "2026-11-04T21:00:00")]; // 12h, sin comida registrada
  const pol = clone(MX_LFT_POLICY); pol.breakMeal.types = [];
  const r1 = calculateDailyTimecard(base(pol, punches, { weekToDate: { workedMinutes: 2000, overtimeMinutes: 480, doubleMinutesUsed: 480, daysWithOvertime: 2 } }));
  // 20:00-21:00 es periodo nocturno (1h < 3.5h) → jornada mixta, máximo 7.5h; extra = 270 min.
  assert.equal(r1.dayType, "MIXED");
  assert.equal(bucket(r1, "OVERTIME_200"), 60, "solo quedaban 60 min del tope de 9h");
  assert.equal(bucket(r1, "OVERTIME_300"), 210);
  assert.ok(has(r1, "MAX_DAILY_HOURS_EXCEEDED"));
  const r2 = calculateDailyTimecard(base(pol, punches, { weekToDate: { workedMinutes: 0, overtimeMinutes: 0, doubleMinutesUsed: 0, daysWithOvertime: 3 } }));
  assert.equal(bucket(r2, "OVERTIME_200"), 0); assert.equal(bucket(r2, "OVERTIME_300"), 270);
  const night = calculateDailyTimecard(base(pol, [punch("CLOCK_IN", "2026-11-04T22:00:00"), punch("CLOCK_OUT", "2026-11-05T06:00:00")], { shift: null }));
  assert.equal(night.dayType, "NIGHT"); assert.equal(bucket(night, "OVERTIME_200"), 60, "8h en jornada nocturna (máx. 7h)");
});

test("prima dominical 25 % y festivo trabajado (pago adicional 200 % → 300 % total)", () => {
  const pol = clone(MX_LFT_POLICY); pol.breakMeal.types = [];
  const sunday = { id: "sh", startUtc: new Date("2026-11-08T09:00:00-06:00").toISOString(), endUtc: new Date("2026-11-08T17:00:00-06:00").toISOString(), expectedBreakMinutes: 0 };
  const r = calculateDailyTimecard(base(pol, [punch("CLOCK_IN", "2026-11-08T09:00:00"), punch("CLOCK_OUT", "2026-11-08T17:00:00")], { shift: sunday, holidays: ["2026-11-08"] }));
  const sp = r.buckets.find(b => b.bucket === "SUNDAY_PREMIUM"), hw = r.buckets.find(b => b.bucket === "HOLIDAY_WORKED");
  assert.equal(sp.minutes, 480); assert.equal(sp.multiplier, 0.25); assert.equal(sp.amountCents, 12000);
  assert.equal(hw.minutes, 480); assert.equal(hw.multiplier, 2); assert.equal(hw.amountCents, 96000);
  assert.equal(r.totalAmountCents, 48000 + 12000 + 96000);
});

test("FLSA: >40h semanales al 150 %, sin extra diaria federal; regla diaria opcional sin doble conteo", () => {
  const pol = clone(US_FLSA_POLICY); pol.breakMeal.types = []; pol.rounding.clockIn.interval = "NONE"; pol.rounding.clockOut.interval = "NONE";
  const ps = [punch("CLOCK_IN", "2026-11-04T09:00:00"), punch("CLOCK_OUT", "2026-11-04T19:00:00")]; // 10h
  const r = calculateDailyTimecard(base(pol, ps, { weekToDate: { workedMinutes: 2100, overtimeMinutes: 0, doubleMinutesUsed: 0, daysWithOvertime: 0 } }));
  assert.equal(bucket(r, "OVERTIME_150"), 300); assert.equal(bucket(r, "REGULAR"), 300);
  const lunes = calculateDailyTimecard(base(pol, ps));
  assert.equal(bucket(lunes, "OVERTIME_150"), 0, "FLSA no tiene extra diaria");
  const ca = clone(pol); ca.overtime.dailyTiers = [{ afterMinutes: 480, bucket: "OVERTIME_150" }, { afterMinutes: 720, bucket: "OVERTIME_200" }];
  const rc = calculateDailyTimecard(base(ca, ps, { weekToDate: { workedMinutes: 2100, overtimeMinutes: 0, doubleMinutesUsed: 0, daysWithOvertime: 0 } }));
  assert.equal(bucket(rc, "OVERTIME_150"), 300, "120 diaria + 180 semanal restante");
});

test("ventana de entrada anticipada, tolerancia y retardos mayor/menor/falta", () => {
  const early = calculateDailyTimecard(base(MX_LFT_POLICY, [punch("CLOCK_IN", "2026-11-04T08:30:00"), punch("CLOCK_OUT", "2026-11-04T18:00:00")]));
  assert.equal(early.effectiveStartUtc, new Date("2026-11-04T09:00:00-06:00").toISOString(), "no se paga antes del turno");
  assert.ok(has(early, "EARLY_CLOCK_IN"));
  const pay = clone(MX_LFT_POLICY); pay.punchWindow.earlyClockInAction = "ALLOW_AND_PAY";
  const paid = calculateDailyTimecard(base(pay, [punch("CLOCK_IN", "2026-11-04T08:30:00"), punch("CLOCK_OUT", "2026-11-04T18:00:00")]));
  assert.equal(paid.effectiveStartUtc, new Date("2026-11-04T08:45:00-06:00").toISOString(), "se paga solo hasta el límite de 15 min");
  const sev = m => calculateDailyTimecard(base(MX_LFT_POLICY, [punch("CLOCK_IN", `2026-11-04T09:${m}:00`), punch("CLOCK_OUT", "2026-11-04T18:00:00")])).exceptions.find(e => e.type === "LATE_ARRIVAL");
  assert.equal(sev("10"), undefined, "dentro de tolerancia");
  assert.equal(sev("15").severity, "MEDIUM"); assert.equal(sev("45").severity, "HIGH");
  const abs = calculateDailyTimecard(base(MX_LFT_POLICY, [punch("CLOCK_IN", "2026-11-04T10:05:00"), punch("CLOCK_OUT", "2026-11-04T18:00:00")])).exceptions.find(e => e.type === "LATE_ARRIVAL");
  assert.equal(abs.detail.countsAsAbsence, true); assert.equal(abs.blocksAutoApproval, true);
  const left = calculateDailyTimecard(base(MX_LFT_POLICY, [punch("CLOCK_IN", "2026-11-04T09:00:00"), punch("CLOCK_OUT", "2026-11-04T17:00:00")]));
  assert.ok(has(left, "EARLY_DEPARTURE"));
  assert.deepEqual(evaluateTardinessAccumulation(7, { tardiesPerPeriod: 3, action: "UNJUSTIFIED_ABSENCE", deductMinutes: 0 }), { triggered: 2, action: "UNJUSTIFIED_ABSENCE", deductMinutes: 0 });
  assert.equal(evaluateTardinessAccumulation(6, { tardiesPerPeriod: 3, action: "DEDUCT_MINUTES", deductMinutes: 60 }).deductMinutes, 120);
});

test("descansos: comida corta, fuera de ventana, auto-deducción y descanso pagado", () => {
  const short = calculateDailyTimecard(base(MX_LFT_POLICY, [punch("CLOCK_IN", "2026-11-04T09:00:00"), punch("BREAK_START", "2026-11-04T10:00:00", { breakKind: "UNPAID_MEAL" }), punch("BREAK_END", "2026-11-04T10:15:00"), punch("CLOCK_OUT", "2026-11-04T18:00:00")]));
  assert.ok(has(short, "SHORT_MEAL_BREAK")); assert.ok(has(short, "BREAK_OUTSIDE_WINDOW"));
  const missing = calculateDailyTimecard(base(MX_LFT_POLICY, [punch("CLOCK_IN", "2026-11-04T09:00:00"), punch("CLOCK_OUT", "2026-11-04T18:00:00")]));
  assert.ok(has(missing, "MISSING_MEAL_BREAK")); assert.equal(missing.workedMinutes, 540);
  const auto = clone(MX_LFT_POLICY); auto.breakMeal.types[0].autoDeductIfMissing = true;
  const ded = calculateDailyTimecard(base(auto, [punch("CLOCK_IN", "2026-11-04T09:00:00"), punch("CLOCK_OUT", "2026-11-04T18:00:00")]));
  assert.equal(ded.workedMinutes, 510); assert.equal(bucket(ded, "UNPAID_MEAL_DEDUCTION"), 30); assert.ok(!has(ded, "MISSING_MEAL_BREAK"));
  const us = clone(US_FLSA_POLICY); us.rounding.clockIn.interval = "NONE"; us.rounding.clockOut.interval = "NONE"; us.breakMeal.types[0].required = false;
  const rest = calculateDailyTimecard(base(us, [punch("CLOCK_IN", "2026-11-04T09:00:00"), punch("BREAK_START", "2026-11-04T11:00:00", { breakKind: "PAID_REST" }), punch("BREAK_END", "2026-11-04T11:15:00"), punch("CLOCK_OUT", "2026-11-04T17:00:00")]));
  assert.equal(rest.workedMinutes, 480); assert.equal(bucket(rest, "PAID_BREAK"), 15); assert.equal(bucket(rest, "REGULAR"), 465);
});

test("tiempo extra no preaprobado: FLAG, CAP_AT_SCHEDULED y PAY_AND_WARN", () => {
  const pol = clone(MX_LFT_POLICY); pol.breakMeal.types = [];
  const ps = [punch("CLOCK_IN", "2026-11-04T09:00:00"), punch("CLOCK_OUT", "2026-11-04T19:00:00")];
  const flag = calculateDailyTimecard(base(pol, ps, { overtimePreApprovedMinutes: 0 }));
  assert.equal(bucket(flag, "OVERTIME_200"), 120); assert.equal(flag.exceptions.find(e => e.type === "UNAPPROVED_OVERTIME").blocksAutoApproval, true);
  pol.overtime.unapprovedBehavior = "CAP_AT_SCHEDULED";
  const cap = calculateDailyTimecard(base(pol, ps, { overtimePreApprovedMinutes: 60 }));
  assert.equal(bucket(cap, "OVERTIME_200"), 60); assert.equal(cap.workedMinutes, 540);
});

test("banco de horas: conversión 1.5x respetando saldo máximo", () => {
  const pol = clone(EU_WTD_POLICY); pol.breakMeal.types = [];
  const ps = [punch("CLOCK_IN", "2026-11-04T09:00:00"), punch("CLOCK_OUT", "2026-11-04T19:00:00")];
  const r = calculateDailyTimecard(base(pol, ps, { overtimeDestination: "COMP_BANK", compBankBalanceMinutes: 4800 - 90 }));
  // 120 min extra; solo caben 90 min de banco → 60 min convertidos (×1.5), 60 min pagados.
  assert.equal(r.compTimeAccruedMinutes, 90); assert.equal(bucket(r, "OVERTIME_150"), 60); assert.equal(bucket(r, "REGULAR"), 480);
});

test("auto-cierre a las 14h, descanso entre jornadas y atestación con incidente", () => {
  const open = calculateDailyTimecard(base(MX_LFT_POLICY, [punch("CLOCK_IN", "2026-11-04T09:00:00")], { shift: null, nowUtc: "2026-11-05T06:00:00Z" }));
  assert.equal(open.finalState, "AUTO_CLOSED_ANOMALY"); assert.ok(has(open, "MISSING_CLOCK_OUT")); assert.equal(open.effectiveEndUtc, "2026-11-05T05:00:00.000Z");
  const prov = calculateDailyTimecard(base(MX_LFT_POLICY, [punch("CLOCK_IN", "2026-11-04T09:00:00")], { nowUtc: "2026-11-04T17:00:00Z" }));
  assert.equal(prov.finalState, "WORKING");
  const rest = calculateDailyTimecard(base(MX_LFT_POLICY, [punch("CLOCK_IN", "2026-11-04T09:00:00"), punch("CLOCK_OUT", "2026-11-04T18:00:00")], { previousClockOutUtc: new Date("2026-11-04T01:00:00-06:00").toISOString() }));
  assert.equal(rest.exceptions.find(e => e.type === "REST_PERIOD_VIOLATION_BETWEEN_SHIFTS").detail.restMinutes, 480);
  const att = calculateDailyTimecard(base(MX_LFT_POLICY, [punch("CLOCK_IN", "2026-11-04T09:00:00"), punch("CLOCK_OUT", "2026-11-04T18:00:00", { attestation: { injuryOrIncident: true, tookAllBreaks: false } })]));
  const a = att.exceptions.find(e => e.type === "ATTESTATION_ALERT");
  assert.equal(a.severity, "CRITICAL"); assert.equal(a.blocksAutoApproval, true);
  assert.deepEqual(evaluateAttestation({ tookAllBreaks: true }), { alert: false, priority: "NONE", reasons: [], blockAutoClose: false, createHrTicket: false });
  assert.equal(validateRestPeriod("2026-11-04T07:00:00Z", "2026-11-04T19:00:00Z", { minHoursBetweenShifts: 12, action: "BLOCK" }).ok, true);
});

test("asignación por proyecto con JOB_SWITCH", () => {
  const pA = "11111111-1111-4111-8111-111111111111", pB = "22222222-2222-4222-8222-222222222222";
  const pol = clone(MX_LFT_POLICY); pol.breakMeal.types = [];
  const r = calculateDailyTimecard(base(pol, [punch("CLOCK_IN", "2026-11-04T09:00:00", { projectId: pA, isBillable: true }), punch("JOB_SWITCH", "2026-11-04T12:00:00", { projectId: pB }), punch("CLOCK_OUT", "2026-11-04T17:00:00")]));
  assert.deepEqual(r.allocations.map(a => [a.projectId, a.minutes, a.isBillable]), [[pA, 180, true], [pB, 300, false]]);
});

test("captura offline: secuencia, duplicados, manipulación de reloj, geocerca estricta y bloqueo de regreso", () => {
  const pol = clone(MX_LFT_POLICY); pol.verification.gps = "REQUIRED_STRICT_BLOCK"; pol.restPeriod.action = "BLOCK";
  const fence = { id: "f", kind: "CIRCLE", center: { lat: 19.4326, lng: -99.1332 }, radiusMeters: 150 };
  const at = (h, m = 0) => new Date(`2026-11-04T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00-06:00`).toISOString();
  const mk = (id, type, h, m, mono, extra = {}) => ({ clientPunchId: `offline-${id}`, type, recordedAtUtc: at(h, m), timezoneOffsetMinutes: -360, ianaTimezone: TZ, geo: { lat: 19.4327, lng: -99.1331, accuracyMeters: 10 }, monotonicUptimeMs: mono, deviceBootId: "boot-1", ...extra });
  const H = 3_600_000;
  const batch = [
    mk("a", "CLOCK_IN", 9, 0, 1 * H),
    mk("b", "BREAK_START", 13, 0, 5 * H, { breakKind: "UNPAID_MEAL" }),
    mk("c", "BREAK_END", 13, 10, 5 * H + 600_000), // regreso antes de 30 min → bloqueo
    mk("d", "BREAK_END", 13, 40, 5 * H + 2_400_000),
    mk("e", "CLOCK_OUT", 15, 0, 6 * H), // reloj adelantado 1h respecto al monotónico (debería ser 14:00)
    mk("a", "CLOCK_IN", 9, 0, 1 * H),
  ];
  const ctx = { serverNowUtc: at(18), ipAddress: null, isOfflineSync: true, deviceUptimeAtSendMs: 10 * H, deviceBootIdAtSend: "boot-1", state: "OUT_OF_SHIFT", lastClockOutUtc: null, openBreakStartUtc: null, openBreakCode: null, shift: null, policy: pol, geofences: [fence], knownClientPunchIds: new Set() };
  const { verdicts, finalState } = validatePunchBatch(batch, ctx);
  const v = id => verdicts.find(x => x.clientPunchId === `offline-${id}` && x.status !== "DUPLICATE");
  assert.equal(v("a").status, "ACCEPTED"); assert.equal(v("c").code, "BREAK_LOCKOUT_ACTIVE"); assert.equal(v("d").status, "ACCEPTED");
  assert.ok(v("e").flags.includes("CLOCK_TAMPERING")); assert.equal(v("e").trueTimeEstimateUtc, at(14));
  assert.equal(verdicts.filter(x => x.status === "DUPLICATE").length, 1);
  assert.equal(finalState, "COMPLETED");
  const out = validatePunchBatch([{ ...mk("z", "CLOCK_IN", 9, 0, null), geo: { lat: 19.5, lng: -99.2 } }], { ...ctx, deviceUptimeAtSendMs: null });
  assert.equal(out.verdicts[0].code, "OUTSIDE_GEOFENCE");
  const rest = validatePunchBatch([mk("r", "CLOCK_IN", 9, 0, null)], { ...ctx, lastClockOutUtc: at(1) });
  assert.equal(rest.verdicts[0].code, "REST_PERIOD_NOT_MET");
  const future = validatePunchBatch([mk("f", "CLOCK_IN", 19, 0, null)], { ...ctx, deviceUptimeAtSendMs: null });
  assert.equal(future.verdicts[0].code, "DEVICE_CLOCK_AHEAD");
  assert.ok(insideGeofence({ lat: 19.4330, lng: -99.1330 }, { id: "p", kind: "POLYGON", polygon: [[-99.134, 19.432], [-99.132, 19.432], [-99.132, 19.434], [-99.134, 19.434], [-99.134, 19.432]] }));
  assert.ok(ipInCidr("201.141.10.7", "201.141.0.0/16")); assert.ok(!ipInCidr("201.142.10.7", "201.141.0.0/16"));
  assert.equal(canonicalPunchPayload({ b: 1, a: { d: 2, c: 1 }, deviceSignatureHash: "x" }), '{"a":{"c":1,"d":2},"b":1}');
});

test("estado en tiempo real: alerta de descanso obligatorio y bloqueo de regreso", () => {
  const s = computeShiftStatus({ nowUtc: new Date("2026-11-04T14:50:00-06:00").toISOString(), state: "WORKING", policy: MX_LFT_POLICY, shift: null, clockInUtc: new Date("2026-11-04T09:00:00-06:00").toISOString(), currentSegmentStartUtc: new Date("2026-11-04T09:00:00-06:00").toISOString(), mealTakenCodes: [], workedMinutesSoFar: 350, weekToDate: wtd0, currentBreakCode: null });
  const a = s.alerts.find(x => x.code === "BREAK_DEADLINE_SOON");
  assert.match(a.message, /Te quedan 10 minutos para iniciar tu descanso obligatorio/);
  assert.equal(s.timerSeconds, 350 * 60);
});

test("cobertura: retardo crítico +15 min y candidatos sin exceder 9h extra semanales ni descanso", () => {
  const now = "2026-11-04T15:20:00Z";
  const ns = detectCriticalNoShows([{ shiftId: "a", employeeId: "x", startUtc: "2026-11-04T15:00:00Z", isCritical: true, hasClockIn: false }, { shiftId: "b", employeeId: "y", startUtc: "2026-11-04T15:10:00Z", isCritical: true, hasClockIn: false }, { shiftId: "c", employeeId: "z", startUtc: "2026-11-04T15:00:00Z", isCritical: false, hasClockIn: false }], now, 15);
  assert.deepEqual(ns.map(s => s.shiftId), ["a"]);
  const open = { id: "o", startUtc: "2026-11-04T15:00:00Z", endUtc: "2026-11-04T23:00:00Z", expectedBreakMinutes: 0 };
  const c = (id, worked, ot, extra = {}) => ({ employeeId: id, available: true, weekWorkedMinutes: worked, weekOvertimeMinutes: ot, weekDoubleMinutesUsed: ot, scheduledIntervals: [], lastClockOutUtc: null, qualifiedRoles: [], branchIds: [], ...extra });
  const r = rankCoverageCandidates(open, [c("fresh", 1000, 0), c("tired", 3000, 0), c("rested-no", 1000, 0, { lastClockOutUtc: "2026-11-04T08:00:00Z" }), c("busy", 0, 0, { scheduledIntervals: [{ startUtc: "2026-11-04T20:00:00Z", endUtc: "2026-11-05T02:00:00Z" }] })], MX_LFT_POLICY);
  assert.deepEqual(r.eligible.map(e => e.employeeId), ["fresh"]);
  assert.deepEqual(Object.fromEntries(r.rejected.map(x => [x.employeeId, x.reasonsRejected])), { tired: ["WEEKLY_OVERTIME_LIMIT"], "rested-no": ["REST_PERIOD"], busy: ["OVERLAP"] });
});

test("exportación de nómina: agrega por empleado/cubeta, separa retroactivos y neutraliza fórmulas CSV", () => {
  const { payload, csv } = buildPayrollExport({ periodId: "p", periodStart: "2026-11-01", periodEnd: "2026-11-15", currency: "MXN", generatedAtUtc: "2026-11-16T00:00:00Z" }, [
    { employeeId: "e1", employeeNumber: "=CMD()", bucket: "REGULAR", minutes: 480, amountCents: 48000, isRetroactive: false },
    { employeeId: "e1", employeeNumber: "=CMD()", bucket: "REGULAR", minutes: 480, amountCents: 48000, isRetroactive: false },
    { employeeId: "e1", employeeNumber: "=CMD()", bucket: "OVERTIME_200", minutes: 30, amountCents: 6000, isRetroactive: true },
  ]);
  assert.equal(payload.employees[0].lines.find(l => l.bucket === "REGULAR").minutes, 960); assert.equal(payload.employees[0].totalAmountCents, 102000);
  assert.match(csv, /"'=CMD\(\)"/);
});


test("Time Off partial AM/PM removes false tardiness and early departure without granting extra worked minutes",()=>{
  const p=clone(MX_LFT_POLICY);
  p.breakMeal.types=[];
  p.rounding.clockIn.interval="NONE";
  p.rounding.clockOut.interval="NONE";
  const iso=(time)=>new Date("2026-11-04T"+time+"-06:00").toISOString();
  const shift={id:"partial-shift",startUtc:iso("09:00:00"),endUtc:iso("17:00:00"),expectedBreakMinutes:0};
  const am={startUtc:iso("09:00:00"),endUtc:iso("13:00:00")};
  const pm={startUtc:iso("13:00:00"),endUtc:iso("17:00:00")};
  const afterMorning=[punch("CLOCK_IN","2026-11-04T13:00:00"),punch("CLOCK_OUT","2026-11-04T17:00:00")];
  const without=calculateDailyTimecard(base(p,afterMorning,{shift}));
  assert.ok(has(without,"LATE_ARRIVAL"),"without leave a 13:00 entry is late");
  const excusedAM=calculateDailyTimecard(base(p,afterMorning,{shift,approvedLeaveIntervals:[am]}));
  assert.ok(!has(excusedAM,"LATE_ARRIVAL"),"approved morning PTO is not an unjustified late arrival");
  assert.equal(excusedAM.workedMinutes,240,"leave time is NOT booked as worked time");
  const beforeAfternoon=[punch("CLOCK_IN","2026-11-04T09:00:00"),punch("CLOCK_OUT","2026-11-04T13:00:00")];
  const withoutPM=calculateDailyTimecard(base(p,beforeAfternoon,{shift}));
  assert.ok(has(withoutPM,"EARLY_DEPARTURE"),"without leave leaving at 13:00 is early");
  const excusedPM=calculateDailyTimecard(base(p,beforeAfternoon,{shift,approvedLeaveIntervals:[pm]}));
  assert.ok(!has(excusedPM,"EARLY_DEPARTURE"),"approved afternoon PTO is not an early departure");
  assert.equal(excusedPM.workedMinutes,240);
});


test("Interior PTO in a split shift reconciles 09–11 and 13–17 without false tardiness or false departure",()=>{
 const p=clone(MX_LFT_POLICY);p.breakMeal.types=[];
 p.rounding.clockIn.interval="NONE";p.rounding.clockOut.interval="NONE";
 const at=time=>new Date("2026-11-04T"+time+"-06:00").toISOString();
 const shift={id:"split-2026",startUtc:at("09:00:00"),endUtc:at("17:00:00"),expectedBreakMinutes:0};
 const approvedLeaveIntervals=[{startUtc:at("11:00:00"),endUtc:at("13:00:00")}];
 const first=calculateDailyTimecard(base(p,[punch("CLOCK_IN","2026-11-04T09:00:00"),
  punch("CLOCK_OUT","2026-11-04T11:00:00")],{shift,approvedLeaveIntervals}));
 const second=calculateDailyTimecard(base(p,[punch("CLOCK_IN","2026-11-04T13:00:00"),
  punch("CLOCK_OUT","2026-11-04T17:00:00")],{shift,approvedLeaveIntervals}));
 assert.ok(!has(first,"EARLY_DEPARTURE"));
 assert.ok(!has(second,"LATE_ARRIVAL"));
 assert.equal(first.workedMinutes,120);
 assert.equal(second.workedMinutes,240);
 assert.ok(first.exceptions.find(e=>e.type==="LEAVE_SPLIT_SHIFT_REVIEW")?.blocksAutoApproval);
 assert.ok(second.exceptions.find(e=>e.type==="LEAVE_SPLIT_SHIFT_REVIEW")?.blocksAutoApproval);
 const overlapping=calculateDailyTimecard(base(p,[punch("CLOCK_IN","2026-11-04T09:00:00"),
  punch("CLOCK_OUT","2026-11-04T14:00:00")],{shift,approvedLeaveIntervals}));
 assert.ok(overlapping.exceptions.find(e=>e.type==="LEAVE_WORK_OVERLAP")?.blocksAutoApproval);
});
