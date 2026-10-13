/**
 * Pure helpers for the role-based home page (/inicio).
 * No I/O here: every figure shown on the home page is computed from data the
 * server already loaded under the viewer's permissions. Nothing is invented.
 */

export const HOME_VIEWS = ["alumno", "manager", "empresa", "admin"] as const;
export type HomeView = (typeof HOME_VIEWS)[number];

export const HOME_VIEW_LABELS: Record<HomeView, string> = {
  alumno: "Alumno",
  manager: "Manager",
  empresa: "Empresa",
  admin: "Admin Garciloga",
};

type ViewInput = {
  orgRole?: string | null;
  canViewTeams?: boolean;
  platformRole?: string | null;
};

/** Views the viewer may open. Authorization is re-checked by each data loader. */
export function availableHomeViews({ orgRole, canViewTeams, platformRole }: ViewInput): HomeView[] {
  const views: HomeView[] = ["alumno"];
  if (orgRole && (["owner", "admin", "manager", "supervisor"].includes(orgRole) || canViewTeams)) views.push("manager");
  if (orgRole === "owner" || orgRole === "admin") views.push("empresa");
  if (platformRole === "owner" || platformRole === "admin") views.push("admin");
  return views;
}

/** Requested view if allowed; otherwise the most relevant one for the role. */
export function resolveHomeView(requested: unknown, available: HomeView[]): HomeView {
  if (typeof requested === "string" && (available as string[]).includes(requested)) return requested as HomeView;
  if (available.includes("empresa")) return "empresa";
  if (available.includes("manager")) return "manager";
  return "alumno";
}

export type PersonStatus = "ok" | "warn" | "risk" | "unknown" | "none";

export const PERSON_STATUS_LABELS: Record<PersonStatus, string> = {
  ok: "En ritmo",
  warn: "Atención",
  risk: "En riesgo",
  unknown: "Avance no disponible",
  none: "Sin asignaciones",
};

/** Traffic light from real assignment progress and unresolved learning errors. */
export function personStatus(person: { total: number; percent: number | null; alert: string | null }): PersonStatus {
  if (!Number.isFinite(person.total) || person.total <= 0) return "none";
  if (person.alert === "Examen no aprobado") return "risk";
  if (person.percent === null || !Number.isFinite(person.percent) || person.percent < 0 || person.percent > 100) return "unknown";
  if (person.percent < 30) return "risk";
  if (person.alert || person.percent < 60) return "warn";
  return "ok";
}

const STATUS_ORDER: Record<PersonStatus, number> = { risk: 0, warn: 1, unknown: 2, ok: 3, none: 4 };

export function sortByAttention<T extends { display_name: string; total: number; percent: number | null; alert: string | null }>(people: T[]): T[] {
  return [...people].sort(
    (a, b) =>
      STATUS_ORDER[personStatus(a)] - STATUS_ORDER[personStatus(b)] ||
      (validPercent(a.percent) ? a.percent : 101) - (validPercent(b.percent) ? b.percent : 101) ||
      a.display_name.localeCompare(b.display_name),
  );
}

export function statusCounts(people: { total: number; percent: number | null; alert: string | null }[]) {
  const counts: Record<PersonStatus, number> = { ok: 0, warn: 0, risk: 0, unknown: 0, none: 0 };
  for (const p of people) counts[personStatus(p)]++;
  return counts;
}

export type HeatBand = "high" | "mid" | "low" | "gap" | "empty";

/** Unknown, non-finite or out-of-range percentages are not graded evidence. */
function validPercent(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
}

/** Score bands for the competency heat map (scores are 0–100). */
export function heatBand(score: number | null | undefined): HeatBand {
  if (!validPercent(score)) return "empty";
  if (score >= 80) return "high";
  if (score >= 65) return "mid";
  if (score >= 50) return "low";
  return "gap";
}

type ScoredPerson = { user_id: string; display_name: string; competencies: { name: string; score: number | null }[] };

/** Competency × person matrix with column averages. Only real graded scores count. */
export function competencyHeatmap(people: ScoredPerson[], limit = 8) {
  const names = [...new Set(people.flatMap((p) => p.competencies.map((c) => c.name)))].sort((a, b) => a.localeCompare(b)).slice(0, limit);
  const rows = people.map((p) => ({
    user_id: p.user_id,
    display_name: p.display_name,
    cells: names.map((name) => {
      const score = p.competencies.find((c) => c.name === name)?.score ?? null;
      return { name, score: validPercent(score) ? score : null, band: heatBand(score) };
    }),
  }));
  const averages = names.map((name) => {
    const scores = rows.map((r) => r.cells.find((c) => c.name === name)?.score).filter(validPercent);
    return { name, average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null, count: scores.length };
  });
  return { names, rows, averages };
}

export type OneOnOneInput = {
  display_name: string;
  percent: number | null;
  completed: number;
  pending: number;
  strongest: string | null;
  weakest: string | null;
  alert: string | null;
};

/** Talking points for the next 1:1, built only from the person's own evidence. */
export function oneOnOneScript(p: OneOnOneInput) {
  const first = p.display_name.trim().split(/\s+/)[0] || p.display_name;
  const recognize = p.strongest
    ? `Su mejor resultado está en ${p.strongest.toLowerCase()}. Pídele que cuente cómo lo resolvió.`
    : p.completed > 0
      ? p.completed === 1 ? "Ha completado 1 actividad. Reconoce la constancia." : `Ha completado ${p.completed} actividades. Reconoce la constancia.`
      : `Todavía no hay actividades completadas. Reconoce cualquier avance que ${first} comparta.`;
  const topics: string[] = [];
  if (p.alert) topics.push(`${p.alert}: revisen juntos qué faltó y qué apoyo necesita.`);
  if (p.weakest && p.weakest !== p.strongest) topics.push(`Competencia por reforzar: ${p.weakest.toLowerCase()}.`);
  if (p.pending > 0) topics.push(p.pending === 1 ? "1 actividad pendiente: acuerden prioridad y fecha." : `${p.pending} actividades pendientes: acuerden prioridad y fecha.`);
  if (validPercent(p.percent) && p.percent >= 80) topics.push("Va muy avanzado: conversen sobre el siguiente reto o una ruta adicional.");
  if (!topics.length) topics.push("Acuerden la primera actividad y una fecha para revisarla.");
  const question = p.weakest
    ? `¿Qué te ayudaría a practicar ${p.weakest.toLowerCase()} en tu trabajo de esta semana?`
    : "¿Qué parte de tu trabajo te gustaría hacer mejor dentro de un mes?";
  return { recognize, topics: topics.slice(0, 3), question };
}

type ReportPerson = {
  total: number;
  completed: number;
  percent: number | null;
  competencies: { name: string; score: number | null }[];
};

/** Missing academic evidence must not be interpreted as zero lessons completed. */
export function lessonProgress(lessons: ReadonlyArray<{key: string}>, completed: ReadonlySet<string> | null) {
  if (!completed) return {done: null, percent: null};
  const done = lessons.filter((lesson) => completed.has(lesson.key)).length;
  return {done, percent: lessons.length ? Math.round(done / lessons.length * 100) : null};
}

/** Assigned progress is measured only when a real percentage is present. */
export function assignedProgressSummary(people: ReadonlyArray<{total: number; percent: number | null}>) {
  const assigned = people.filter((p) => Number.isFinite(p.total) && p.total > 0);
  const measured = assigned.filter((p) => validPercent(p.percent));
  return {
    assigned: assigned.length,
    measured: measured.length,
    average: measured.length ? Math.round(measured.reduce((sum, p) => sum + (p.percent as number), 0) / measured.length) : null,
  };
}

/** Company-level return summary from current evidence. No money, no projections. */
export function returnSummary(people: ReportPerson[]) {
  const assigned = people.filter((p) => p.total > 0);
  const completed = people.reduce((n, p) => n + p.completed, 0);
  const total = people.reduce((n, p) => n + p.total, 0);
  // Missing progress is unknown, never a 0% observation in an enterprise report.
  const progress = assignedProgressSummary(people);
  const average = progress.average;
  const progressDetail = average === null
    ? "avance promedio aún no disponible"
    : progress.measured < progress.assigned
      ? `${average}% de avance promedio entre ${progress.measured} de ${progress.assigned} personas con datos`
      : `${average}% de avance promedio`;
  const byName = new Map<string, number[]>();
  for (const p of people)
    for (const c of p.competencies)
      if (validPercent(c.score)) byName.set(c.name, [...(byName.get(c.name) ?? []), c.score]);
  const competencies = [...byName.entries()]
    .map(([name, scores]) => ({ name, average: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length), people: scores.length }))
    .sort((a, b) => b.average - a.average || a.name.localeCompare(b.name));
  const strongest = competencies[0] ?? null;
  const weakest = competencies.length > 1 ? competencies[competencies.length - 1] : null;
  const parts: string[] = [];
  if (assigned.length)
    parts.push(
      assigned.length === 1
        ? `1 persona tiene formación asignada y ${completed} de ${total} actividades están completas (${progressDetail}).`
        : `${assigned.length} personas tienen formación asignada y ${completed} de ${total} actividades están completas (${progressDetail}).`,
    );
  if (strongest) parts.push(`La competencia más sólida es ${strongest.name.toLowerCase()} (${strongest.average}/100).`);
  if (weakest) parts.push(`La mayor oportunidad está en ${weakest.name.toLowerCase()} (${weakest.average}/100).`);
  return {
    peopleWithAssignments: assigned.length,
    completed,
    total,
    average,
    competencies,
    summary: parts.length ? parts.join(" ") : "Aún no hay actividades asignadas para generar el reporte.",
  };
}

/** Average progress grouped by job title (people without title go to "Sin puesto"). */
export function progressByGroup(people: { job_title?: string | null; percent: number | null; total: number }[]) {
  const groups = new Map<string, { people: number; sum: number; graded: number }>();
  for (const p of people) {
    const key = p.job_title?.trim() || "Sin puesto";
    const g = groups.get(key) ?? { people: 0, sum: 0, graded: 0 };
    g.people++;
    if (Number.isFinite(p.total) && p.total > 0 && validPercent(p.percent)) {
      g.sum += p.percent;
      g.graded++;
    }
    groups.set(key, g);
  }
  return [...groups.entries()]
    .map(([name, g]) => ({ name, people: g.people, percent: g.graded ? Math.round(g.sum / g.graded) : null }))
    .sort((a, b) => b.people - a.people || a.name.localeCompare(b.name));
}

/** Polygon points for a radar chart. values are 0..1; axis 0 points up. */
export function radarPoints(values: number[], radius: number, cx: number, cy: number) {
  const n = values.length;
  return values
    .map((v, i) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
      const r = radius * Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
      return `${round(cx + r * Math.cos(angle))},${round(cy + r * Math.sin(angle))}`;
    })
    .join(" ");
}

export function radarAxis(i: number, n: number, radius: number, cx: number, cy: number) {
  const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
  const cos = Math.cos(angle);
  return {
    x: round(cx + radius * cos),
    y: round(cy + radius * Math.sin(angle)),
    anchor: Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end",
  } as const;
}

function round(n: number) {
  return Math.round(n * 10) / 10;
}

export function greeting(date: Date, timeZone = "America/Mexico_City") {
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).format(date));
  return hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
}
