/**
 * Editor de políticas: convierte el formulario simple (campos más usados) + JSON avanzado opcional en un
 * parche por grupo, y valida la política resultante con validatePolicy. Puro y probado.
 */
import { POLICY_PRESETS, resolvePolicy, validatePolicy } from "./policy.ts";
import type { AttendancePolicy, PolicyPatch, PolicyRuleGroup } from "./types.ts";

export type PresetKey = keyof typeof POLICY_PRESETS;
const GROUPS: PolicyRuleGroup[] = ["workSchedule", "punchWindow", "gracePeriod", "rounding", "breakMeal", "overtime", "shiftDifferential", "compTimeBank", "exceptions", "verification", "restPeriod"];
export const POLICY_COLUMNS: Record<PolicyRuleGroup, string> = {
  workSchedule: "work_schedule_rules", punchWindow: "punch_window_rules", gracePeriod: "grace_period_rules", rounding: "rounding_rules",
  breakMeal: "break_meal_rules", overtime: "overtime_rules", shiftDifferential: "shift_differential_rules", compTimeBank: "comp_time_bank_rules",
  exceptions: "exception_rules", verification: "verification_rules", restPeriod: "rest_period_rules",
};

type Fields = Record<string, string | undefined>;
const n = (v: string | undefined, d: number) => { const x = Number(v); return v === undefined || v === "" || !Number.isFinite(x) ? d : x; };
const b = (v: string | undefined) => v === "on" || v === "true" || v === "1";
const nullableMinutes = (v: string | undefined, fallback: number | null): number | null => v === undefined ? fallback : v.trim() === "" ? null : n(v, 0);

/** Valores del formulario para precargar el editor a partir de una política resuelta. */
export function formDefaults(p: AttendancePolicy): Fields {
  const meal = p.breakMeal.types.find(t => t.kind === "UNPAID_MEAL");
  const rest = p.breakMeal.types.find(t => t.kind === "PAID_REST");
  return {
    targetDailyMinutes: String(p.workSchedule.targetDailyMinutes), targetWeeklyMinutes: String(p.workSchedule.targetWeeklyMinutes), workDays: p.workSchedule.workDays.join(","),
    maxDayMins: String(p.workSchedule.maxDailyMinutes.DAY), maxNightMins: String(p.workSchedule.maxDailyMinutes.NIGHT), maxMixedMins: String(p.workSchedule.maxDailyMinutes.MIXED),
    earlyClockInLimitMins: String(p.punchWindow.earlyClockInLimitMins), earlyClockInAction: p.punchWindow.earlyClockInAction,
    lateClockOutLimitMins: String(p.punchWindow.lateClockOutLimitMins),
    gracePeriodMins: String(p.gracePeriod.gracePeriodMins), majorTardinessMins: String(p.gracePeriod.majorTardinessMins), absenceAfterMins: String(p.gracePeriod.absenceAfterMins),
    tardiesPerPeriod: String(p.gracePeriod.accumulation.tardiesPerPeriod),
    deductLateMinutes: p.gracePeriod.deductLateMinutes ? "on" : "", earlyDepartureGraceMins: String(p.gracePeriod.earlyDepartureGraceMins),
    roundingInterval: p.rounding.clockIn.interval, roundingDirection: p.rounding.clockIn.direction,
    mealEnabled: meal ? "on" : "", mealMin: String(meal?.minMinutes ?? 30), mealMax: String(meal?.maxMinutes ?? 60), mealRequiredAfter: String(meal?.requiredAfterWorkedMins ?? 360),
    mealAutoDeduct: meal?.autoDeductIfMissing ? "on" : "", mealLockout: meal?.lockoutEarlyReturn ? "on" : "",
    restEnabled: rest ? "on" : "", restMin: String(rest?.minMinutes ?? 10), restMax: String(rest?.maxMinutes ?? 15),
    requirePreApproval: p.overtime.requirePreApproval ? "on" : "", unapprovedBehavior: p.overtime.unapprovedBehavior,
    overtimeRegime: p.overtime.regime, dailyOvertimeAfter: p.overtime.dailyThresholdMinutes == null ? "" : String(p.overtime.dailyThresholdMinutes),
    weeklyOvertimeAfter: p.overtime.weeklyThresholdMinutes == null ? "" : String(p.overtime.weeklyThresholdMinutes),
    weeklyOvertimeCap: p.overtime.weeklyHardCapMinutes == null ? "" : String(p.overtime.weeklyHardCapMinutes),
    sundayPremiumPct: String(p.shiftDifferential.sundayPremiumPct), holidayWorkedExtraPct: String(p.shiftDifferential.holidayWorkedExtraPct),
    nightEnabled: p.shiftDifferential.night.enabled ? "on" : "", nightPercent: String(p.shiftDifferential.night.percent), nightStart: p.shiftDifferential.night.startLocal, nightEnd: p.shiftDifferential.night.endLocal,
    compEnabled: p.compTimeBank.enabled ? "on" : "", compFactor: String(p.compTimeBank.conversionFactor), compMaxMinutes: String(p.compTimeBank.maxBalanceMinutes), compExpiryDays: String(p.compTimeBank.expiryDays),
    autoClockOutAfterHours: String(p.exceptions.autoClockOutAfterHours), maxMonthlyCorrectionRequests: String(p.exceptions.maxMonthlyCorrectionRequests),
    gps: p.verification.gps, biometric: p.verification.biometric, livenessScoreThreshold: String(p.verification.livenessScoreThreshold), blockMockLocations: p.verification.blockMockLocations ? "on" : "",
    restHours: String(p.restPeriod.minHoursBetweenShifts), restAction: p.restPeriod.action,
  };
}

/** Construye los grupos completos desde el formulario sobre el preset elegido y aplica el JSON avanzado. */
export function policyFromForm(preset: PresetKey, f: Fields, advancedJson?: string, previous?: AttendancePolicy): { patch: PolicyPatch; policy: AttendancePolicy | null; errors: string[] } {
  if (!(preset in POLICY_PRESETS)) return { patch: {}, policy: null, errors: ["preset:ENUM"] };
  const p = structuredClone(previous ?? POLICY_PRESETS[preset]);
  const days = (f.workDays ?? "").split(",").map(x => x.trim()).filter(Boolean).map(Number);
  p.workSchedule = { ...p.workSchedule, targetDailyMinutes: n(f.targetDailyMinutes, p.workSchedule.targetDailyMinutes), workDays: days.length ? days : p.workSchedule.workDays,
    maxDailyMinutes: { DAY: n(f.maxDayMins, p.workSchedule.maxDailyMinutes.DAY), NIGHT: n(f.maxNightMins, p.workSchedule.maxDailyMinutes.NIGHT), MIXED: n(f.maxMixedMins, p.workSchedule.maxDailyMinutes.MIXED) } };
  p.workSchedule.targetWeeklyMinutes = n(f.targetWeeklyMinutes, p.workSchedule.targetDailyMinutes * p.workSchedule.workDays.length);
  p.punchWindow = { ...p.punchWindow, earlyClockInLimitMins: n(f.earlyClockInLimitMins, p.punchWindow.earlyClockInLimitMins), earlyClockInAction: (f.earlyClockInAction as AttendancePolicy["punchWindow"]["earlyClockInAction"]) || p.punchWindow.earlyClockInAction,
    lateClockOutLimitMins: n(f.lateClockOutLimitMins, p.punchWindow.lateClockOutLimitMins) };
  const grace = n(f.gracePeriodMins, p.gracePeriod.gracePeriodMins);
  p.gracePeriod = { ...p.gracePeriod, gracePeriodMins: grace, minorTardinessMins: grace + 1, majorTardinessMins: n(f.majorTardinessMins, p.gracePeriod.majorTardinessMins), absenceAfterMins: n(f.absenceAfterMins, p.gracePeriod.absenceAfterMins),
    deductLateMinutes: b(f.deductLateMinutes), earlyDepartureGraceMins: n(f.earlyDepartureGraceMins, p.gracePeriod.earlyDepartureGraceMins),
    accumulation: { ...p.gracePeriod.accumulation, tardiesPerPeriod: n(f.tardiesPerPeriod, p.gracePeriod.accumulation.tardiesPerPeriod), action: n(f.tardiesPerPeriod, p.gracePeriod.accumulation.tardiesPerPeriod) > 0 ? "UNJUSTIFIED_ABSENCE" : "NONE" } };
  const rr = { interval: (f.roundingInterval || p.rounding.clockIn.interval) as AttendancePolicy["rounding"]["clockIn"]["interval"], direction: (f.roundingDirection || p.rounding.clockIn.direction) as AttendancePolicy["rounding"]["clockIn"]["direction"] };
  p.rounding = { clockIn: rr, clockOut: previous ? p.rounding.clockOut : rr,
    breaks: previous ? p.rounding.breaks : { interval: "NONE", direction: "NEAREST_SYMMETRIC" } };
  const currentMeal = p.breakMeal.types.find(t=>t.kind==="UNPAID_MEAL");
  const currentRest = p.breakMeal.types.find(t=>t.kind==="PAID_REST");
  const types: AttendancePolicy["breakMeal"]["types"] = [];
  if (b(f.mealEnabled)) {
    const mn = n(f.mealMin, 30);
    types.push({ ...currentMeal, code: currentMeal?.code ?? "COMIDA", kind: "UNPAID_MEAL",
      minMinutes: mn, maxMinutes: n(f.mealMax, 60),
      windowStartAfterMins: currentMeal?.windowStartAfterMins ?? 120,
      windowEndAfterMins: currentMeal?.windowEndAfterMins ?? 360,
      required: currentMeal?.required ?? true,
      requiredAfterWorkedMins: n(f.mealRequiredAfter, 360),
      lockoutEarlyReturn: b(f.mealLockout), autoDeductIfMissing: b(f.mealAutoDeduct) });
  }
  if (b(f.restEnabled)) types.push({
    ...currentRest, code: currentRest?.code ?? "DESCANSO", kind: "PAID_REST",
    minMinutes: n(f.restMin, 10), maxMinutes: n(f.restMax, 15),
    windowStartAfterMins: currentRest?.windowStartAfterMins ?? 0,
    windowEndAfterMins: currentRest?.windowEndAfterMins ?? 1440,
    required: currentRest?.required ?? false,
    requiredAfterWorkedMins: currentRest?.requiredAfterWorkedMins ?? 0,
    lockoutEarlyReturn: currentRest?.lockoutEarlyReturn ?? false,
    autoDeductIfMissing: currentRest?.autoDeductIfMissing ?? false
  });
  if(previous) for(const other of p.breakMeal.types) {
    if(other!==currentMeal && other!==currentRest) types.push(other);
  }
  p.breakMeal = { types };
  p.overtime = { ...p.overtime, regime: (f.overtimeRegime || p.overtime.regime) as AttendancePolicy["overtime"]["regime"],
    dailyThresholdMinutes: nullableMinutes(f.dailyOvertimeAfter, p.overtime.dailyThresholdMinutes),
    weeklyThresholdMinutes: nullableMinutes(f.weeklyOvertimeAfter, p.overtime.weeklyThresholdMinutes),
    weeklyHardCapMinutes: nullableMinutes(f.weeklyOvertimeCap, p.overtime.weeklyHardCapMinutes),
    requirePreApproval: b(f.requirePreApproval), unapprovedBehavior: (f.unapprovedBehavior as AttendancePolicy["overtime"]["unapprovedBehavior"]) || p.overtime.unapprovedBehavior };
  p.shiftDifferential = { ...p.shiftDifferential, sundayPremiumPct: n(f.sundayPremiumPct, p.shiftDifferential.sundayPremiumPct), holidayWorkedExtraPct: n(f.holidayWorkedExtraPct, p.shiftDifferential.holidayWorkedExtraPct),
    night: { ...p.shiftDifferential.night, enabled: b(f.nightEnabled), percent: n(f.nightPercent, p.shiftDifferential.night.percent), startLocal: f.nightStart || p.shiftDifferential.night.startLocal, endLocal: f.nightEnd || p.shiftDifferential.night.endLocal } };
  p.compTimeBank = { ...p.compTimeBank, enabled: b(f.compEnabled), conversionFactor: n(f.compFactor, p.compTimeBank.conversionFactor), maxBalanceMinutes: n(f.compMaxMinutes, p.compTimeBank.maxBalanceMinutes), expiryDays: n(f.compExpiryDays, p.compTimeBank.expiryDays) };
  p.exceptions = { autoClockOutAfterHours: n(f.autoClockOutAfterHours, p.exceptions.autoClockOutAfterHours), maxMonthlyCorrectionRequests: n(f.maxMonthlyCorrectionRequests, p.exceptions.maxMonthlyCorrectionRequests) };
  p.verification = { ...p.verification, gps: (f.gps || p.verification.gps) as AttendancePolicy["verification"]["gps"], biometric: (f.biometric || p.verification.biometric) as AttendancePolicy["verification"]["biometric"], livenessScoreThreshold: n(f.livenessScoreThreshold, p.verification.livenessScoreThreshold), blockMockLocations: b(f.blockMockLocations) };
  p.restPeriod = { minHoursBetweenShifts: n(f.restHours, p.restPeriod.minHoursBetweenShifts), action: (f.restAction || p.restPeriod.action) as AttendancePolicy["restPeriod"]["action"] };

  const patch: PolicyPatch = {};
  for (const g of GROUPS) (patch as Record<string, unknown>)[g] = p[g];
  if (advancedJson && advancedJson.trim()) {
    let adv: unknown;
    try { adv = JSON.parse(advancedJson); } catch { return { patch, policy: null, errors: ["advanced:JSON_INVALID"] }; }
    if (!adv || typeof adv !== "object" || Array.isArray(adv)) return { patch, policy: null, errors: ["advanced:OBJECT"] };
    const unknown = Object.keys(adv).filter(k => !GROUPS.includes(k as PolicyRuleGroup));
    if (unknown.length) return { patch, policy: null, errors: unknown.map(k => `advanced.${k}:UNKNOWN_GROUP`) };
    const merged = resolvePolicy([{ level: "ORGANIZATION", base: preset, patch }, { level: "EMPLOYEE", patch: adv as PolicyPatch }]).policy;
    for (const g of GROUPS) (patch as Record<string, unknown>)[g] = merged[g];
  }
  const policy = resolvePolicy([{ level: "ORGANIZATION", base: preset, patch }]).policy;
  const errors = validatePolicy(policy);
  return { patch, policy: errors.length ? null : policy, errors };
}

/** Días festivos obligatorios LFT art. 74 (sin el 1 de octubre sexenal, que se agrega a mano en 2030). */
export function mxMandatoryHolidays(year: number): { date: string; name: string }[] {
  const nthMonday = (month: number, nth: number) => {
    const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const day = 1 + ((8 - first) % 7) + (nth - 1) * 7;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  };
  return [
    { date: `${year}-01-01`, name: "Año Nuevo" },
    { date: nthMonday(2, 1), name: "Día de la Constitución" },
    { date: nthMonday(3, 3), name: "Natalicio de Benito Juárez" },
    { date: `${year}-05-01`, name: "Día del Trabajo" },
    { date: `${year}-09-16`, name: "Día de la Independencia" },
    { date: nthMonday(11, 3), name: "Día de la Revolución" },
    { date: `${year}-12-25`, name: "Navidad" },
  ];
}
