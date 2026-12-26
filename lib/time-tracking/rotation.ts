/**
 * Turnos rotativos. Lógica pura (sin BD) que convierte un plan de rotación en turnos por día.
 *
 * Modelo (tomado de la rotación de cobertura MX del equipo fundador):
 * - Un plan tiene N patrones (A, B, C…). Cada patrón dice qué días de la semana se trabaja y en qué horario.
 * - Cada integrante arranca en un patrón (offset). Cada periodo (semana o mes) todos avanzan un patrón,
 *   así nadie se queda siempre con los fines de semana.
 * - Los días de descanso obligatorio (LFT art. 74) y los cierres de la empresa no generan turno.
 * - El resultado se publica como filas de tt_shifts_scheduled; coberturas e intercambios usan los flujos
 *   existentes (turnos abiertos y revisión de cambios de turno).
 */
export type RotationPattern = { code: string; label: string; weekdays: number[]; start: string; end: string; breakMinutes: number };
export type RotationMember = { employeeId: string; name: string; offset: number };
export type RotationPlan = { anchorDate: string; rotateEvery: "WEEK" | "MONTH"; patterns: RotationPattern[]; members: RotationMember[]; minCoverage: number };
export type RotationShift = { employeeId: string; date: string; start: string; end: string; endDate: string; patternCode: string; breakMinutes: number };
export type RotationDay = { date: string; closed: boolean; holiday: string | null; onDuty: string[]; belowMinimum: boolean };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const CODE = /^[A-Z0-9]{1,4}$/;
const DAY = 86_400_000;
const ms = (d: string) => Date.parse(`${d}T12:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => iso(ms(d) + n * DAY);
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Periodo (0, 1, 2…) en el que cae una fecha, contando desde la fecha de arranque del plan. */
export function periodIndex(plan: Pick<RotationPlan, "anchorDate" | "rotateEvery">, date: string): number {
  if (plan.rotateEvery === "MONTH") {
    const [ay, am] = plan.anchorDate.split("-").map(Number), [y, m] = date.split("-").map(Number);
    return (y - ay) * 12 + (m - am);
  }
  // Semana: los periodos empiezan el mismo día de la semana que la fecha de arranque.
  return Math.floor((ms(date) - ms(plan.anchorDate)) / (7 * DAY));
}

/** Qué patrón le toca a un integrante en una fecha. */
export function patternFor(plan: RotationPlan, member: RotationMember, date: string): RotationPattern {
  return plan.patterns[mod(member.offset + periodIndex(plan, date), plan.patterns.length)];
}

export function validatePlan(plan: RotationPlan): string[] {
  const e: string[] = [];
  if (!DATE.test(plan.anchorDate)) e.push("Elige la fecha de arranque.");
  if (plan.patterns.length < 1 || plan.patterns.length > 7) e.push("Define entre 1 y 7 patrones.");
  const codes = new Set<string>();
  for (const p of plan.patterns) {
    if (!CODE.test(p.code)) e.push(`El código «${p.code}» debe ser de 1 a 4 letras o números.`);
    if (codes.has(p.code)) e.push(`El código «${p.code}» está repetido.`);
    codes.add(p.code);
    if (!p.weekdays.length || p.weekdays.some(d => !Number.isInteger(d) || d < 0 || d > 6)) e.push(`El patrón ${p.code} necesita al menos un día.`);
    if (!HHMM.test(p.start) || !HHMM.test(p.end) || p.start === p.end) e.push(`Revisa el horario del patrón ${p.code}.`);
    if (!(p.breakMinutes >= 0 && p.breakMinutes <= 240)) e.push(`La comida del patrón ${p.code} va de 0 a 240 minutos.`);
  }
  if (!plan.members.length) e.push("Agrega al menos a una persona a la rotación.");
  const seen = new Set<string>();
  for (const m of plan.members) { if (seen.has(m.employeeId)) e.push(`${m.name} está dos veces en la rotación.`); seen.add(m.employeeId); }
  if (!(plan.minCoverage >= 0 && plan.minCoverage <= 50)) e.push("La cobertura mínima va de 0 a 50.");
  return e;
}

/** Reparte a los integrantes en los patrones en orden (0, 1, 2, 0, 1…) para que arranquen escalonados. */
export function staggeredOffsets(count: number, patterns: number): number[] {
  return Array.from({ length: count }, (_, i) => mod(i, Math.max(1, patterns)));
}

/**
 * Genera los turnos de [from, to] (inclusive). `closedDays` son fechas sin operación
 * (descanso obligatorio y cierres); se devuelven en `days` marcadas como cerradas.
 */
export function generateRotation(plan: RotationPlan, from: string, to: string, closedDays: Map<string, string> = new Map()) {
  const shifts: RotationShift[] = [], days: RotationDay[] = [];
  if (validatePlan(plan).length || !DATE.test(from) || !DATE.test(to) || to < from) return { shifts, days };
  const start = from < plan.anchorDate ? plan.anchorDate : from;
  for (let d = start, guard = 0; d <= to && guard < 400; d = addDays(d, 1), guard++) {
    const wd = new Date(ms(d)).getUTCDay(), holiday = closedDays.get(d) ?? null, closed = holiday !== null, onDuty: string[] = [];
    if (!closed) for (const m of plan.members) {
      const p = patternFor(plan, m, d);
      if (!p.weekdays.includes(wd)) continue;
      onDuty.push(m.employeeId);
      shifts.push({ employeeId: m.employeeId, date: d, start: p.start, end: p.end, endDate: p.end <= p.start ? addDays(d, 1) : d, patternCode: p.code, breakMinutes: p.breakMinutes });
    }
    days.push({ date: d, closed, holiday, onDuty, belowMinimum: !closed && onDuty.length < plan.minCoverage });
  }
  return { shifts, days };
}

/** Turnos por persona en el rango: sirve para revisar que la rotación sea pareja. */
export function shiftsPerMember(plan: RotationPlan, shifts: RotationShift[]) {
  const n = new Map(plan.members.map(m => [m.employeeId, 0]));
  for (const s of shifts) n.set(s.employeeId, (n.get(s.employeeId) ?? 0) + 1);
  return plan.members.map(m => ({ employeeId: m.employeeId, name: m.name, shifts: n.get(m.employeeId) ?? 0 }));
}

/** Plantilla de la rotación de cobertura MX (Lun–Vie, Mar–Sáb, Dom–Jue) con avance mensual. */
export const COVERAGE_TEMPLATE: RotationPattern[] = [
  { code: "A", label: "Lun–Vie", weekdays: [1, 2, 3, 4, 5], start: "09:00", end: "18:00", breakMinutes: 60 },
  { code: "B", label: "Mar–Sáb", weekdays: [2, 3, 4, 5, 6], start: "09:00", end: "18:00", breakMinutes: 60 },
  { code: "C", label: "Dom–Jue", weekdays: [0, 1, 2, 3, 4], start: "09:00", end: "18:00", breakMinutes: 60 },
];
