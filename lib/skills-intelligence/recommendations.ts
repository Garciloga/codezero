/**
 * Explainable, aggregate-only development recommendations.
 * The input MUST come from loadMonthlyReport, whose organization/role/RLS
 * restrictions are applied before this pure function is called.
 * Never uses raw learner choices, private decision trees or protected profiles.
 */
export type AggregatedCompetency = {
  key: string;
  name: string;
  average: number | null;
  change: number | null;
};
export type AuthorizedMonthlyReport = {
  month: string;
  rows: readonly unknown[];
  competencies: readonly AggregatedCompetency[];
  completed: number;
  overdue: number;
  goalsMet: number;
  goalsOverdue: number;
};
export type TeamAction = {
  id: string;
  kind: 'evidence' | 'practice' | 'follow_up' | 'review';
  priority: 'attention' | 'routine';
  title: string;
  reason: string;
  suggestedAction: string;
  evidence: string;
};
const PRACTICE: Record<string, string> = {
  communication: 'Realizar una simulación de comunicación de expectativas y dar retroalimentación.',
  diagnosis: 'Practicar un caso de descubrimiento, recogiendo hechos antes de proponer soluciones.',
  data: 'Revisar un caso con indicadores y pedir que se justifiquen sus conclusiones.',
  prioritization: 'Ensayar una priorización de solicitudes con restricciones de tiempo y capacidad.',
  documentation: 'Preparar una entrega con trazabilidad, contexto y siguiente paso.',
  deescalation: 'Practicar una escalación tensa con observación y reflexión posterior.',
  negotiation: 'Explorar un caso comercial con criterios, límites y alternativas.',
  planning: 'Desarrollar un plan corto con responsables, riesgos y revisión.',
  technical: 'Practicar un diagnóstico técnico documentado con evidencia suficiente.',
  collaboration: 'Simular un traspaso entre equipos y comprobar la comprensión mutua.',
};
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const count = (n: unknown): number => finite(n) && n >= 0 ? Math.floor(n) : 0;

/** Numbers shown as scope/activity only, never as employee performance. */
export function teamImpactSummary(report: AuthorizedMonthlyReport) {
  return {
    peopleInScope: Array.isArray(report.rows) ? report.rows.length : 0,
    reviewedActivities: count(report.completed),
    overdueAssignments: count(report.overdue),
    goalsMet: count(report.goalsMet),
    goalsOverdue: count(report.goalsOverdue),
    supportedCompetencies: Array.isArray(report.competencies)
      ? report.competencies.filter(c => finite(c.average) && c.average >= 0 && c.average <= 4).length : 0,
  };
}
/** Recommendations are deterministic, conservative and never person-specific. */
export function teamRecommendations(report: AuthorizedMonthlyReport): TeamAction[] {
  const impact = teamImpactSummary(report);
  if (impact.peopleInScope === 0) return [{
    id: 'scope', kind: 'evidence', priority: 'routine',
    title: 'Todavía no hay personas visibles para este reporte',
    reason: 'No se puede evaluar el aprendizaje de un conjunto vacío.',
    suggestedAction: 'Comprueba el equipo y el periodo seleccionados, sin ampliar permisos.',
    evidence: '0 personas en el alcance autorizado.',
  }];
  const items: TeamAction[] = [];
  if (impact.overdueAssignments > 0) items.push({
    id: 'overdue', kind: 'follow_up', priority: 'attention',
    title: 'Revisar asignaciones vencidas',
    reason: 'Hay actividades asignadas sin evidencia de finalización dentro del corte.',
    suggestedAction: 'Revisar las fechas y acordar un apoyo o una nueva prioridad con el equipo.',
    evidence: impact.overdueAssignments + ' asignaciones vencidas en el reporte.',
  });
  if (impact.goalsOverdue > 0) items.push({
    id: 'goals', kind: 'follow_up', priority: 'attention',
    title: 'Conversar sobre objetivos pendientes',
    reason: 'Algunos objetivos de desarrollo no alcanzaron el nivel previsto en el periodo.',
    suggestedAction: 'Revisar el objetivo y el contexto con la persona; ajustar el plan mediante la herramienta autorizada.',
    evidence: impact.goalsOverdue + ' objetivos vencidos no cumplidos.',
  });
  const supported = (Array.isArray(report.competencies) ? report.competencies : [])
    .filter(c => typeof c.key === 'string' && typeof c.name === 'string' &&
      finite(c.average) && c.average >= 0 && c.average <= 4)
    .sort((a, b) => (a.average as number) - (b.average as number) || a.key.localeCompare(b.key));
  for (const c of supported.slice(0, 2)) {
    if ((c.average as number) >= 3) continue;
    items.push({
      id: 'competency:' + c.key, kind: 'practice', priority: 'routine',
      title: 'Reforzar: ' + c.name,
      reason: 'El promedio agregado de evidencias revisadas es inferior a 3/4; no equivale a desempeño laboral.',
      suggestedAction: PRACTICE[c.key] ?? 'Elegir una práctica supervisada relacionada con esta competencia.',
      evidence: 'Nivel agregado: ' + (c.average as number).toFixed(2) + '/4.',
    });
  }
  if (supported.length === 0) items.push({
    id: 'insufficient-evidence', kind: 'evidence', priority: 'routine',
    title: 'Reunir más evidencia revisada',
    reason: 'Todavía no existen competencias con evidencia suficiente para producir promedios válidos.',
    suggestedAction: 'Priorizar ejercicios, entregas y revisión humana antes de comparar resultados.',
    evidence: 'Sin promedios de competencias sustentados.',
  });
  const decreasing = supported.filter(c => finite(c.change) && c.change < 0).slice(0, 1);
  for (const c of decreasing) items.push({
    id: 'trend:' + c.key, kind: 'review', priority: 'routine',
    title: 'Revisar la variación en: ' + c.name,
    reason: 'El promedio de evidencias revisadas cambió respecto al corte previo.',
    suggestedAction: 'Comprobar muestras, dificultad y condiciones antes de interpretar la diferencia.',
    evidence: 'Variación del indicador: ' + (c.change as number).toFixed(2) + ' puntos.',
  });
  if (!items.length) items.push({
    id: 'keep-going', kind: 'review', priority: 'routine',
    title: 'Conservar seguimiento regular',
    reason: 'Los indicadores agregados no disparan alertas de apoyo en este periodo.',
    suggestedAction: 'Mantener una conversación periódica de desarrollo y registrar evidencias nuevas.',
    evidence: impact.supportedCompetencies + ' competencias con promedio sustentado.',
  });
  return items.slice(0, 5);
}
