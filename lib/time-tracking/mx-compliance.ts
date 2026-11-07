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

export function mexicanLaborLimits(localDate: string): MxLaborLimits {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate) || !Number.isFinite(Date.parse(localDate + "T00:00:00Z")) || new Date(localDate + "T00:00:00Z").toISOString().slice(0, 10) !== localDate) {
    throw new Error("INVALID_LOCAL_DATE");
  }
  const year = Number(localDate.slice(0, 4));
  // Transitorios segundo y cuarto: límites semanales diferentes.
  const ordinaryHours = year <= 2026 ? 48 : Math.max(40, 48 - 2 * (year - 2026));
  const overtimeHours = year <= 2027 ? 9 : Math.min(12, year + 2 - 2020);
  // Art. 66 reformado: 4h por día, hasta 4 días; antes del decreto 3h/3 días.
  const newDailyRule = localDate >= "2026-05-01";
  return {
    effectiveYear: Math.max(2026, Math.min(2030, year)),
    ordinaryWeeklyMinutes: ordinaryHours * 60,
    doubleOvertimeWeeklyMinutes: overtimeHours * 60,
    overtimeDailyMinutes: (newDailyRule ? 4 : 3) * 60,
    overtimeDaysPerWeek: newDailyRule ? 4 : 3,
  };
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
