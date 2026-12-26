/**
 * Políticas de asistencia: presets por régimen, herencia por nivel y validación estricta del JSONB.
 *
 * Herencia: ORGANIZATION < BRANCH < DEPARTMENT < UNION < EMPLOYEE. Cada nivel solo sobrescribe
 * los campos que define; los arreglos (workDays, breakMeal.types, dailyTiers) se reemplazan completos.
 */
import type { AttendancePolicy, PolicyPatch, PolicyRuleGroup } from "./types.ts";

export const POLICY_LEVELS = ["ORGANIZATION", "BRANCH", "DEPARTMENT", "UNION", "EMPLOYEE"] as const;
export type PolicyLevel = (typeof POLICY_LEVELS)[number];

const MX_MEAL = { code: "COMIDA", kind: "UNPAID_MEAL" as const, minMinutes: 30, maxMinutes: 60, windowStartAfterMins: 180, windowEndAfterMins: 360, required: true, requiredAfterWorkedMins: 360, lockoutEarlyReturn: true, autoDeductIfMissing: false };

/** México — Ley Federal del Trabajo (art. 61, 63, 66–68, 71, 73–75). */
export const MX_LFT_POLICY: AttendancePolicy = {
  workSchedule: { type: "FIXED", targetDailyMinutes: 480, targetWeeklyMinutes: 2880, workDays: [1, 2, 3, 4, 5, 6], maxDailyMinutes: { DAY: 480, NIGHT: 420, MIXED: 450 } },
  punchWindow: { earlyClockInLimitMins: 15, earlyClockInAction: "ALLOW_UNPAID_UNTIL_SHIFT_START", lateClockOutLimitMins: 30 },
  gracePeriod: { gracePeriodMins: 10, minorTardinessMins: 11, majorTardinessMins: 30, absenceAfterMins: 60, deductLateMinutes: false, accumulation: { tardiesPerPeriod: 3, action: "UNJUSTIFIED_ABSENCE", deductMinutes: 0 }, earlyDepartureGraceMins: 5 },
  rounding: { clockIn: { interval: "NONE", direction: "NEAREST_SYMMETRIC" }, clockOut: { interval: "NONE", direction: "NEAREST_SYMMETRIC" }, breaks: { interval: "NONE", direction: "NEAREST_SYMMETRIC" } },
  breakMeal: { types: [MX_MEAL] },
  overtime: { regime: "MX_LFT", dailyThresholdMinutes: null, weeklyThresholdMinutes: 2880, mxDoubleWeeklyCapMinutes: 540, mxDoubleDailyCapMinutes: 180, mxDoubleMaxDaysPerWeek: 3, dailyTiers: [], weeklyBucket: "OVERTIME_200", weeklyHardCapMinutes: null, requirePreApproval: true, unapprovedBehavior: "FLAG_EXCEPTION" },
  shiftDifferential: { night: { enabled: false, startLocal: "20:00", endLocal: "06:00", mode: "PERCENT", percent: 0, fixedCentsPerHour: 0 }, sundayPremiumPct: 25, holidayWorkedExtraPct: 200, holidayCalendarId: null },
  compTimeBank: { enabled: false, conversionFactor: 1, maxBalanceMinutes: 0, expiryDays: 0, onExpiry: "PAYOUT" },
  exceptions: { autoClockOutAfterHours: 14, maxMonthlyCorrectionRequests: 4 },
  verification: { gps: "SOFT_WARN_AND_FLAG", ip: "DISABLED", wifi: "DISABLED", biometric: "DISABLED", livenessScoreThreshold: 0.85, blockMockLocations: true, blockJailbroken: false, maxGpsAccuracyMeters: 100, clockSkewToleranceSeconds: 120, maxOfflineAgeHours: 72 },
  restPeriod: { minHoursBetweenShifts: 12, action: "WARN" },
};

/** EE. UU. — FLSA federal: extra >40h semanales al 150 %, sin regla diaria federal. */
export const US_FLSA_POLICY: AttendancePolicy = {
  ...MX_LFT_POLICY,
  workSchedule: { type: "FIXED", targetDailyMinutes: 480, targetWeeklyMinutes: 2400, workDays: [1, 2, 3, 4, 5], maxDailyMinutes: { DAY: 1440, NIGHT: 1440, MIXED: 1440 } },
  gracePeriod: { ...MX_LFT_POLICY.gracePeriod, gracePeriodMins: 5, accumulation: { tardiesPerPeriod: 0, action: "NONE", deductMinutes: 0 } },
  // 29 CFR 785.48: el redondeo es válido si es neutral en promedio → 15 min al más cercano (regla 7/8).
  rounding: { clockIn: { interval: "15_MIN", direction: "NEAREST_SYMMETRIC" }, clockOut: { interval: "15_MIN", direction: "NEAREST_SYMMETRIC" }, breaks: { interval: "NONE", direction: "NEAREST_SYMMETRIC" } },
  breakMeal: { types: [{ ...MX_MEAL, code: "MEAL", minMinutes: 30, windowStartAfterMins: 0, windowEndAfterMins: 300, requiredAfterWorkedMins: 300, autoDeductIfMissing: false }, { code: "REST", kind: "PAID_REST", minMinutes: 10, maxMinutes: 20, windowStartAfterMins: 0, windowEndAfterMins: 1440, required: false, requiredAfterWorkedMins: 0, lockoutEarlyReturn: false, autoDeductIfMissing: false }] },
  overtime: { regime: "US_FLSA", dailyThresholdMinutes: null, weeklyThresholdMinutes: 2400, mxDoubleWeeklyCapMinutes: 0, mxDoubleDailyCapMinutes: 0, mxDoubleMaxDaysPerWeek: 0, dailyTiers: [], weeklyBucket: "OVERTIME_150", weeklyHardCapMinutes: null, requirePreApproval: false, unapprovedBehavior: "PAY_AND_WARN" },
  shiftDifferential: { night: { enabled: false, startLocal: "22:00", endLocal: "06:00", mode: "PERCENT", percent: 0, fixedCentsPerHour: 0 }, sundayPremiumPct: 0, holidayWorkedExtraPct: 0, holidayCalendarId: null },
  restPeriod: { minHoursBetweenShifts: 8, action: "DISABLED" },
};

/** UE — Directiva 2003/88/CE: 11h de descanso diario, 48h semanales máximas (promedio). */
export const EU_WTD_POLICY: AttendancePolicy = {
  ...MX_LFT_POLICY,
  workSchedule: { type: "FIXED", targetDailyMinutes: 480, targetWeeklyMinutes: 2400, workDays: [1, 2, 3, 4, 5], maxDailyMinutes: { DAY: 600, NIGHT: 480, MIXED: 540 } },
  overtime: { regime: "EU_WTD", dailyThresholdMinutes: 480, weeklyThresholdMinutes: 2400, mxDoubleWeeklyCapMinutes: 0, mxDoubleDailyCapMinutes: 0, mxDoubleMaxDaysPerWeek: 0, dailyTiers: [{ afterMinutes: 480, bucket: "OVERTIME_150" }], weeklyBucket: "OVERTIME_150", weeklyHardCapMinutes: 2880, requirePreApproval: true, unapprovedBehavior: "FLAG_EXCEPTION" },
  shiftDifferential: { night: { enabled: true, startLocal: "22:00", endLocal: "06:00", mode: "PERCENT", percent: 25, fixedCentsPerHour: 0 }, sundayPremiumPct: 0, holidayWorkedExtraPct: 100, holidayCalendarId: null },
  compTimeBank: { enabled: true, conversionFactor: 1.5, maxBalanceMinutes: 4800, expiryDays: 120, onExpiry: "PAYOUT" },
  restPeriod: { minHoursBetweenShifts: 11, action: "BLOCK" },
};

export const POLICY_PRESETS = { MX_LFT: MX_LFT_POLICY, US_FLSA: US_FLSA_POLICY, EU_WTD: EU_WTD_POLICY } as const;

const GROUPS: PolicyRuleGroup[] = ["workSchedule", "punchWindow", "gracePeriod", "rounding", "breakMeal", "overtime", "shiftDifferential", "compTimeBank", "exceptions", "verification", "restPeriod"];

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
function deepMerge<T>(base: T, patch: unknown): T {
  if (!isObj(patch) || !isObj(base)) return (patch === undefined ? base : patch) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    out[k] = isObj(v) && isObj(out[k]) ? deepMerge(out[k], v) : v; // arreglos y escalares: reemplazo completo
  }
  return out as T;
}

export type PolicyAssignment = { level: PolicyLevel; priority?: number; base?: keyof typeof POLICY_PRESETS | null; patch: PolicyPatch };

/** Resuelve la política efectiva: preset base del nivel más general + parches en orden de especificidad. */
export function resolvePolicy(assignments: PolicyAssignment[], fallback: keyof typeof POLICY_PRESETS = "MX_LFT"): { policy: AttendancePolicy; trace: string[] } {
  const ordered = [...assignments].sort((a, b) => POLICY_LEVELS.indexOf(a.level) - POLICY_LEVELS.indexOf(b.level) || (a.priority ?? 0) - (b.priority ?? 0));
  const preset = [...ordered].reverse().find(a => a.base)?.base ?? fallback;
  let policy: AttendancePolicy = structuredClone(POLICY_PRESETS[preset]);
  const trace = [`preset:${preset}`];
  for (const a of ordered) {
    for (const g of GROUPS) if (a.patch[g]) { policy = { ...policy, [g]: deepMerge(policy[g], a.patch[g]) }; trace.push(`${a.level}:${g}`); }
  }
  return { policy, trace };
}

// ---------------- Validación (fuente única para la API y la BD) ----------------
type Err = string[];
const num = (e: Err, p: string, v: unknown, min: number, max: number) => { if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) e.push(`${p}:RANGE_${min}_${max}`); };
const oneOf = (e: Err, p: string, v: unknown, xs: readonly string[]) => { if (typeof v !== "string" || !xs.includes(v)) e.push(`${p}:ENUM`); };
const bool = (e: Err, p: string, v: unknown) => { if (typeof v !== "boolean") e.push(`${p}:BOOLEAN`); };
const hhmm = (e: Err, p: string, v: unknown) => { if (typeof v !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) e.push(`${p}:HH_MM`); };
const VM = ["REQUIRED_STRICT_BLOCK", "SOFT_WARN_AND_FLAG", "DISABLED"] as const;
const RI = ["NONE", "5_MIN", "6_MIN_TENTH_HOUR", "10_MIN", "15_MIN", "30_MIN"] as const;
const RD = ["NEAREST_SYMMETRIC", "ALWAYS_FAVOR_EMPLOYEE", "ALWAYS_FAVOR_EMPLOYER"] as const;

/** Valida una política COMPLETA. Devuelve lista de errores con ruta (vacía = válida). */
export function validatePolicy(p: unknown): string[] {
  const e: Err = [];
  if (!isObj(p)) return ["policy:OBJECT"];
  for (const g of GROUPS) if (!isObj(p[g])) e.push(`${g}:MISSING`);
  if (e.length) return e;
  const x = p as unknown as AttendancePolicy;
  const ws = x.workSchedule;
  oneOf(e, "workSchedule.type", ws.type, ["FIXED", "ROTATING", "FLEXIBLE_DAILY", "FLEXIBLE_WEEKLY", "OPEN"]);
  num(e, "workSchedule.targetDailyMinutes", ws.targetDailyMinutes, 0, 1440); num(e, "workSchedule.targetWeeklyMinutes", ws.targetWeeklyMinutes, 0, 10080);
  if (!Array.isArray(ws.workDays) || ws.workDays.some(d => !Number.isInteger(d) || d < 0 || d > 6) || new Set(ws.workDays).size !== ws.workDays.length) e.push("workSchedule.workDays:DAYS");
  for (const k of ["DAY", "NIGHT", "MIXED"] as const) num(e, `workSchedule.maxDailyMinutes.${k}`, ws.maxDailyMinutes?.[k], 60, 1440);
  const pw = x.punchWindow;
  num(e, "punchWindow.earlyClockInLimitMins", pw.earlyClockInLimitMins, 0, 720); num(e, "punchWindow.lateClockOutLimitMins", pw.lateClockOutLimitMins, 0, 720);
  oneOf(e, "punchWindow.earlyClockInAction", pw.earlyClockInAction, ["BLOCK", "ALLOW_UNPAID_UNTIL_SHIFT_START", "ALLOW_AND_PAY"]);
  const gp = x.gracePeriod;
  num(e, "gracePeriod.gracePeriodMins", gp.gracePeriodMins, 0, 120); num(e, "gracePeriod.minorTardinessMins", gp.minorTardinessMins, 0, 720);
  num(e, "gracePeriod.majorTardinessMins", gp.majorTardinessMins, 0, 720); num(e, "gracePeriod.absenceAfterMins", gp.absenceAfterMins, 0, 1440);
  num(e, "gracePeriod.earlyDepartureGraceMins", gp.earlyDepartureGraceMins, 0, 240); bool(e, "gracePeriod.deductLateMinutes", gp.deductLateMinutes);
  if (gp.majorTardinessMins < gp.minorTardinessMins) e.push("gracePeriod.majorTardinessMins:LT_MINOR");
  if (gp.minorTardinessMins <= gp.gracePeriodMins && gp.minorTardinessMins !== 0) e.push("gracePeriod.minorTardinessMins:LTE_GRACE");
  if (!isObj(gp.accumulation)) e.push("gracePeriod.accumulation:MISSING"); else {
    num(e, "gracePeriod.accumulation.tardiesPerPeriod", gp.accumulation.tardiesPerPeriod, 0, 100);
    oneOf(e, "gracePeriod.accumulation.action", gp.accumulation.action, ["NONE", "UNJUSTIFIED_ABSENCE", "DEDUCT_MINUTES"]);
    num(e, "gracePeriod.accumulation.deductMinutes", gp.accumulation.deductMinutes, 0, 1440);
  }
  for (const k of ["clockIn", "clockOut", "breaks"] as const) { oneOf(e, `rounding.${k}.interval`, x.rounding[k]?.interval, RI); oneOf(e, `rounding.${k}.direction`, x.rounding[k]?.direction, RD); }
  if (!Array.isArray(x.breakMeal.types) || x.breakMeal.types.length > 10) e.push("breakMeal.types:ARRAY");
  else x.breakMeal.types.forEach((b, i) => {
    const q = `breakMeal.types[${i}]`;
    if (typeof b.code !== "string" || !/^[A-Z0-9_]{2,30}$/.test(b.code)) e.push(`${q}.code:FORMAT`);
    oneOf(e, `${q}.kind`, b.kind, ["PAID_REST", "UNPAID_MEAL"]);
    num(e, `${q}.minMinutes`, b.minMinutes, 0, 480); num(e, `${q}.maxMinutes`, b.maxMinutes, 1, 600);
    if (b.maxMinutes < b.minMinutes) e.push(`${q}.maxMinutes:LT_MIN`);
    num(e, `${q}.windowStartAfterMins`, b.windowStartAfterMins, 0, 1440); num(e, `${q}.windowEndAfterMins`, b.windowEndAfterMins, 0, 1440);
    if (b.windowEndAfterMins < b.windowStartAfterMins) e.push(`${q}.windowEndAfterMins:LT_START`);
    num(e, `${q}.requiredAfterWorkedMins`, b.requiredAfterWorkedMins, 0, 1440);
    bool(e, `${q}.required`, b.required); bool(e, `${q}.lockoutEarlyReturn`, b.lockoutEarlyReturn); bool(e, `${q}.autoDeductIfMissing`, b.autoDeductIfMissing);
  });
  if (Array.isArray(x.breakMeal.types) && new Set(x.breakMeal.types.map(b => b.code)).size !== x.breakMeal.types.length) e.push("breakMeal.types:DUPLICATE_CODE");
  const ot = x.overtime;
  oneOf(e, "overtime.regime", ot.regime, ["MX_LFT", "US_FLSA", "EU_WTD", "CUSTOM"]);
  if (ot.dailyThresholdMinutes !== null) num(e, "overtime.dailyThresholdMinutes", ot.dailyThresholdMinutes, 0, 1440);
  if (ot.weeklyThresholdMinutes !== null) num(e, "overtime.weeklyThresholdMinutes", ot.weeklyThresholdMinutes, 0, 10080);
  if (ot.weeklyHardCapMinutes !== null) num(e, "overtime.weeklyHardCapMinutes", ot.weeklyHardCapMinutes, 0, 10080);
  num(e, "overtime.mxDoubleWeeklyCapMinutes", ot.mxDoubleWeeklyCapMinutes, 0, 10080); num(e, "overtime.mxDoubleDailyCapMinutes", ot.mxDoubleDailyCapMinutes, 0, 1440); num(e, "overtime.mxDoubleMaxDaysPerWeek", ot.mxDoubleMaxDaysPerWeek, 0, 7);
  if (!Array.isArray(ot.dailyTiers)) e.push("overtime.dailyTiers:ARRAY"); else ot.dailyTiers.forEach((t, i) => { num(e, `overtime.dailyTiers[${i}].afterMinutes`, t.afterMinutes, 0, 1440); oneOf(e, `overtime.dailyTiers[${i}].bucket`, t.bucket, ["OVERTIME_150", "OVERTIME_200", "OVERTIME_300"]); if (i && t.afterMinutes <= ot.dailyTiers[i - 1].afterMinutes) e.push(`overtime.dailyTiers[${i}]:NOT_ASCENDING`); });
  oneOf(e, "overtime.weeklyBucket", ot.weeklyBucket, ["OVERTIME_150", "OVERTIME_200"]); bool(e, "overtime.requirePreApproval", ot.requirePreApproval);
  oneOf(e, "overtime.unapprovedBehavior", ot.unapprovedBehavior, ["FLAG_EXCEPTION", "CAP_AT_SCHEDULED", "PAY_AND_WARN"]);
  const sd = x.shiftDifferential;
  bool(e, "shiftDifferential.night.enabled", sd.night?.enabled); hhmm(e, "shiftDifferential.night.startLocal", sd.night?.startLocal); hhmm(e, "shiftDifferential.night.endLocal", sd.night?.endLocal);
  oneOf(e, "shiftDifferential.night.mode", sd.night?.mode, ["PERCENT", "FIXED_PER_HOUR"]); num(e, "shiftDifferential.night.percent", sd.night?.percent, 0, 500); num(e, "shiftDifferential.night.fixedCentsPerHour", sd.night?.fixedCentsPerHour, 0, 10_000_000);
  num(e, "shiftDifferential.sundayPremiumPct", sd.sundayPremiumPct, 0, 500); num(e, "shiftDifferential.holidayWorkedExtraPct", sd.holidayWorkedExtraPct, 0, 500);
  const cb = x.compTimeBank;
  bool(e, "compTimeBank.enabled", cb.enabled); num(e, "compTimeBank.conversionFactor", cb.conversionFactor, 0, 5); num(e, "compTimeBank.maxBalanceMinutes", cb.maxBalanceMinutes, 0, 100_000); num(e, "compTimeBank.expiryDays", cb.expiryDays, 0, 3650); oneOf(e, "compTimeBank.onExpiry", cb.onExpiry, ["PAYOUT", "FORFEIT"]);
  num(e, "exceptions.autoClockOutAfterHours", x.exceptions.autoClockOutAfterHours, 1, 48); num(e, "exceptions.maxMonthlyCorrectionRequests", x.exceptions.maxMonthlyCorrectionRequests, 0, 100);
  const v = x.verification;
  for (const k of ["gps", "ip", "wifi", "biometric"] as const) oneOf(e, `verification.${k}`, v[k], VM);
  num(e, "verification.livenessScoreThreshold", v.livenessScoreThreshold, 0, 1); bool(e, "verification.blockMockLocations", v.blockMockLocations); bool(e, "verification.blockJailbroken", v.blockJailbroken);
  num(e, "verification.maxGpsAccuracyMeters", v.maxGpsAccuracyMeters, 1, 10_000); num(e, "verification.clockSkewToleranceSeconds", v.clockSkewToleranceSeconds, 1, 3600); num(e, "verification.maxOfflineAgeHours", v.maxOfflineAgeHours, 1, 720);
  num(e, "restPeriod.minHoursBetweenShifts", x.restPeriod.minHoursBetweenShifts, 0, 48); oneOf(e, "restPeriod.action", x.restPeriod.action, ["BLOCK", "WARN", "DISABLED"]);
  return e;
}
