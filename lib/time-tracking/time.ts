/** Utilidades de tiempo sin dependencias: zona IANA, partes locales y redondeo. */
import type { RoundingRule } from "./types.ts";

export const MINUTE = 60_000;
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short" });
    fmtCache.set(tz, f);
  }
  return f;
}
export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length > 64) return false;
  try { fmt(tz); return true; } catch { return false; }
}
const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
export type LocalParts = { date: string; weekday: number; minuteOfDay: number; offsetMinutes: number };
/** Fecha local, día de la semana, minuto del día y desfase UTC (en minutos) de un instante en una zona IANA. */
export function localParts(ms: number, tz: string): LocalParts {
  const p: Record<string, string> = {};
  for (const x of fmt(tz).formatToParts(new Date(ms))) p[x.type] = x.value;
  const h = Number(p.hour) % 24, m = Number(p.minute);
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), h, m, Number(p.second));
  return { date: `${p.year}-${p.month}-${p.day}`, weekday: WD[p.weekday], minuteOfDay: h * 60 + m, offsetMinutes: Math.round((asUtc - Math.floor(ms / 1000) * 1000) / MINUTE) };
}
export const hhmmToMinutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
/** ¿El minuto local cae en una franja [start,end) que puede cruzar la medianoche? */
export function inLocalWindow(minuteOfDay: number, start: string, end: string) {
  const a = hhmmToMinutes(start), b = hhmmToMinutes(end);
  return a === b ? false : a < b ? minuteOfDay >= a && minuteOfDay < b : minuteOfDay >= a || minuteOfDay < b;
}

const STEP: Record<RoundingRule["interval"], number> = { NONE: 0, "5_MIN": 5, "6_MIN_TENTH_HOUR": 6, "10_MIN": 10, "15_MIN": 15, "30_MIN": 30 };
/**
 * Redondea un instante según la regla. `role` describe el efecto sobre el tiempo pagado:
 *  - "start": inicio de tiempo pagado (CLOCK_IN, BREAK_END) → favorecer al empleado = hacia atrás.
 *  - "end": fin de tiempo pagado (CLOCK_OUT, BREAK_START) → favorecer al empleado = hacia adelante.
 * El redondeo se alinea a la hora local (relevante en zonas con desfase de 30/45 min).
 */
export function roundInstant(ms: number, rule: RoundingRule, role: "start" | "end", tz: string): number {
  const step = STEP[rule.interval];
  if (!step) return Math.floor(ms / MINUTE) * MINUTE;
  const off = localParts(ms, tz).offsetMinutes * MINUTE;
  const local = ms + off, size = step * MINUTE;
  let r: number;
  if (rule.direction === "NEAREST_SYMMETRIC") r = Math.round(local / size) * size;
  else {
    const favorEmployee = rule.direction === "ALWAYS_FAVOR_EMPLOYEE";
    const goBack = (role === "start") === favorEmployee;
    r = goBack ? Math.floor(local / size) * size : Math.ceil(local / size) * size;
  }
  return r - off;
}

export const toMs = (iso: string) => { const v = Date.parse(iso); if (!Number.isFinite(v)) throw new Error(`INVALID_TIMESTAMP:${iso}`); return v; };
export const toIso = (ms: number) => new Date(ms).toISOString();
export const minutesBetween = (a: number, b: number) => Math.max(0, Math.round((b - a) / MINUTE));

/** Fecha y hora local (YYYY-MM-DD, HH:MM) en una zona IANA → instante UTC ISO. Resuelve el desfase real de esa fecha. */
export function localToUtc(date: string, hhmm: string, tz: string): string {
  const guess = Date.parse(`${date}T${hhmm}:00Z`);
  const off = (ms: number) => localParts(ms, tz).offsetMinutes * MINUTE;
  return toIso(guess - off(guess - off(guess)));
}
