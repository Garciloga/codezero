/**
 * Criterios normativos MX publicados en DOF 01-05-2026:
 * https://dof.gob.mx/nota_detalle_popup.php?codigo=5786537
 * SOLO tech rules: no representa certificación STPS ni sustituye revisión jurídica.
 * Los límites se aplican según la fecha LOCAL del turno; nunca según el momento del cálculo.
 */
import type { AttendancePolicy } from "./types.ts";

export type MxLaborLimits = {
  effectiveYear: number;
  ordinaryWeeklyMinutes: number;
  doubleOvertimeWeeklyMinutes: number;
  overtimeDailyMinutes: number;
  overtimeDaysPerWeek: number;
};

/** Estado de validación de los umbrales: ningún valor ha sido confirmado por un profesional. */
export const MX_LIMITS_VALIDATION = "PENDING_LABOR_LAWYER_REVIEW" as const;
export const MX_LIMITS_VALIDATION_LABEL = "por validar con abogado laboral";

/**
 * Calendario transitorio de la reforma (vigente cada 1 de enero). Configuración, no verdad jurídica:
 * las fuentes secundarias discrepan en las horas extra de 2028/2029 (10/11 vs 11/10).
 * Debe coincidir con `tt_mx_labor_limit_schedule` (ver prueba de paridad con la migración).
 */
export const MX_LABOR_LIMIT_SCHEDULE: readonly { year: number; ordinaryWeeklyHours: number; doubleOvertimeWeeklyHours: number; validation: typeof MX_LIMITS_VALIDATION }[] = [
  { year: 2026, ordinaryWeeklyHours: 48, doubleOvertimeWeeklyHours: 9, validation: MX_LIMITS_VALIDATION },
  { year: 2027, ordinaryWeeklyHours: 46, doubleOvertimeWeeklyHours: 9, validation: MX_LIMITS_VALIDATION },
  { year: 2028, ordinaryWeeklyHours: 44, doubleOvertimeWeeklyHours: 10, validation: MX_LIMITS_VALIDATION },
  { year: 2029, ordinaryWeeklyHours: 42, doubleOvertimeWeeklyHours: 11, validation: MX_LIMITS_VALIDATION },
  { year: 2030, ordinaryWeeklyHours: 40, doubleOvertimeWeeklyHours: 12, validation: MX_LIMITS_VALIDATION },
];
/** Tope diario/días del art. 66 reformado (desde 2026-05-01): 4 h por día, máximo 4 días; antes 3 h / 3 días. */
export const MX_DAILY_RULE_EFFECTIVE_FROM = "2026-05-01";

export function mexicanLaborLimits(localDate: string): MxLaborLimits {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate) || !Number.isFinite(Date.parse(localDate + "T00:00:00Z")) || new Date(localDate + "T00:00:00Z").toISOString().slice(0, 10) !== localDate) {
    throw new Error("INVALID_LOCAL_DATE");
  }
  const year = Number(localDate.slice(0, 4));
  const first = MX_LABOR_LIMIT_SCHEDULE[0], last = MX_LABOR_LIMIT_SCHEDULE[MX_LABOR_LIMIT_SCHEDULE.length - 1];
  // Antes de 2026 rige el escalón inicial; después de 2030 se mantiene el último (40 h / 12 h).
  const row = MX_LABOR_LIMIT_SCHEDULE.find(r => r.year === year) ?? (year < first.year ? first : last);
  const newDailyRule = localDate >= MX_DAILY_RULE_EFFECTIVE_FROM;
  return {
    effectiveYear: row.year,
    ordinaryWeeklyMinutes: row.ordinaryWeeklyHours * 60,
    doubleOvertimeWeeklyMinutes: row.doubleOvertimeWeeklyHours * 60,
    overtimeDailyMinutes: (newDailyRule ? 4 : 3) * 60,
    overtimeDaysPerWeek: newDailyRule ? 4 : 3,
  };
}

/**
 * Límites para una semana completa que puede cruzar el 1 de enero. El motor calcula cada jornada con su propia
 * fecha; para alertas y reportes semanales se usa el valor MÁS PROTECTOR (menor) de los 7 días.
 */
export function mexicanWeekLimits(weekStartLocal: string, days = 7): MxLaborLimits {
  const start = Date.parse(weekStartLocal + "T00:00:00Z");
  const all = Array.from({ length: days }, (_, i) => mexicanLaborLimits(new Date(start + i * 86400000).toISOString().slice(0, 10)));
  const min = (k: Exclude<keyof MxLaborLimits, "effectiveYear">) => Math.min(...all.map(l => l[k]));
  return { effectiveYear: all[0].effectiveYear, ordinaryWeeklyMinutes: min("ordinaryWeeklyMinutes"), doubleOvertimeWeeklyMinutes: min("doubleOvertimeWeeklyMinutes"), overtimeDailyMinutes: min("overtimeDailyMinutes"), overtimeDaysPerWeek: min("overtimeDaysPerWeek") };
}

export type MxLimitChangeNotice = { effectiveFrom: string; fromOrdinaryHours: number; toOrdinaryHours: number; fromDoubleOvertimeHours: number; toDoubleOvertimeHours: number; daysUntil: number; message: string };

/**
 * Aviso para RR. HH.: el 1 de enero baja el tope ordinario semanal. Se muestra desde `leadDays` antes y hasta
 * `lagDays` después del cambio (por defecto 60 y 45). No modifica tarifas ni cálculos: solo pide revisarlas.
 */
export function upcomingMxLimitChange(todayLocal: string, leadDays = 60, lagDays = 45): MxLimitChangeNotice | null {
  const today = Date.parse(todayLocal + "T00:00:00Z");
  mexicanLaborLimits(todayLocal); // valida la fecha
  const year = Number(todayLocal.slice(0, 4));
  for (const y of [year, year + 1]) {
    const from = mexicanLaborLimits(`${y - 1}-12-31`), to = mexicanLaborLimits(`${y}-01-01`);
    if (to.ordinaryWeeklyMinutes >= from.ordinaryWeeklyMinutes) continue;
    const daysUntil = Math.round((Date.parse(`${y}-01-01T00:00:00Z`) - today) / 86400000);
    if (daysUntil > leadDays || daysUntil < -lagDays) continue;
    const when = daysUntil > 0 ? `el 1 de enero de ${y}` : `desde el 1 de enero de ${y}`;
    return { effectiveFrom: `${y}-01-01`, fromOrdinaryHours: from.ordinaryWeeklyMinutes / 60, toOrdinaryHours: to.ordinaryWeeklyMinutes / 60,
      fromDoubleOvertimeHours: from.doubleOvertimeWeeklyMinutes / 60, toDoubleOvertimeHours: to.doubleOvertimeWeeklyMinutes / 60, daysUntil,
      message: `Revisa tarifas por hora y sueldos fijos: ${when} el tope ordinario semanal baja de ${from.ordinaryWeeklyMinutes / 60} h a ${to.ordinaryWeeklyMinutes / 60} h y la reforma exige no reducir el salario. El sistema no ajusta tarifas ni sueldos automáticamente; criterio por validar con abogado laboral.` };
  }
  return null;
}

/** Conserva políticas más protectoras y no toca políticas de otros países.
 * Los tres valores 540/180/3 del preset MX legado se sustituyen por el régimen vigente.
 * Para políticas personalizadas se respetan límites inferiores.
 */
export function effectiveMexicanPolicy(policy: AttendancePolicy, localDate: string): AttendancePolicy {
  if (policy.overtime.regime !== "MX_LFT") return policy;
  const l = mexicanLaborLimits(localDate);
  const o = policy.overtime;
  const target = policy.workSchedule.targetWeeklyMinutes;
  const ceiling = (v: number | null, limit: number) => v === null ? limit : Math.min(v, limit);
  const legacy = localDate >= "2026-05-01";
  return {
    ...policy,
    workSchedule: { ...policy.workSchedule,
      targetWeeklyMinutes: target === 0 ? 0 : Math.min(target, l.ordinaryWeeklyMinutes) },
    overtime: {
      ...o,
      weeklyThresholdMinutes: ceiling(o.weeklyThresholdMinutes, l.ordinaryWeeklyMinutes),
      mxDoubleWeeklyCapMinutes: Math.min(
        legacy && o.mxDoubleWeeklyCapMinutes === 540 ? l.doubleOvertimeWeeklyMinutes : o.mxDoubleWeeklyCapMinutes,
        l.doubleOvertimeWeeklyMinutes
      ),
      mxDoubleDailyCapMinutes: Math.min(
        legacy && o.mxDoubleDailyCapMinutes === 180 ? l.overtimeDailyMinutes : o.mxDoubleDailyCapMinutes,
        l.overtimeDailyMinutes
      ),
      mxDoubleMaxDaysPerWeek: Math.min(
        legacy && o.mxDoubleMaxDaysPerWeek === 3 ? l.overtimeDaysPerWeek : o.mxDoubleMaxDaysPerWeek,
        l.overtimeDaysPerWeek
      ),
    },
  };
}

/** Evita inyección de fórmulas en CSV (Excel/Sheets) y protege comillas/retornos. */
export function safeCsv(rows: (string | number | boolean | null | undefined)[][]): string {
  const cell = (x: string | number | boolean | null | undefined) => {
    let s = x === null || x === undefined ? "" : String(x);
    if (/^[\s\u0000-\u001f]*[=+\-@]/u.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return rows.map(r => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
