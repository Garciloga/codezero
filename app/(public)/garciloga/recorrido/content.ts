/**
 * Entirely fictitious cross-module storyboard.
 * It illustrates a possible visual journey; it does not claim live module integrations.
 */
export const STORY_STEPS = [
  {
    id: "equipo",
    area: "personas",
    module: "Recursos Humanos",
    title: "Un nuevo proyecto necesita un equipo",
    subtitle: "Un responsable revisa la composición del equipo Atlas para preparar una asignación.",
    metric: "42",
    metricCaption: "personas ficticias",
    event: "Propuesta de incorporación de una persona a Operaciones",
    observation: "La fecha efectiva y las responsabilidades todavía requieren validación.",
    recommendation: "Documentar fecha, puesto y autorización antes de mostrar un movimiento como confirmado.",
    note: "La escena ilustra cómo podría organizarse información de plantilla; no modifica expedientes."
  },
  {
    id: "cliente",
    area: "relaciones",
    module: "CRM empresarial",
    title: "Una cuenta abre una nueva oportunidad",
    subtitle: "El equipo comercial identifica una solicitud de expansión en Cuenta Faro.",
    metric: "18",
    metricCaption: "cuentas ficticias",
    event: "Cuenta Faro · Seguimiento de adopción programado",
    observation: "El equipo necesita confirmar uso, responsables y expectativas del cliente.",
    recommendation: "Crear un seguimiento claro y revisar el estado de adopción antes de proponer una renovación.",
    note: "El CRM representado es conceptual y no consulta clientes ni oportunidades reales."
  },
  {
    id: "habilidades",
    area: "formacion",
    module: "Formación por puesto",
    title: "El equipo refuerza una competencia",
    subtitle: "Una ruta de aprendizaje plantea un caso práctico de Customer Success.",
    metric: "76%",
    metricCaption: "avance ficticio",
    event: "Caso de adopción · Evidencia en revisión",
    observation: "El cuestionario está completado, pero aún falta demostrar la decisión con evidencia.",
    recommendation: "Usar un caso aplicado, solicitar evidencia y proporcionar retroalimentación específica.",
    note: "Los resultados son inventados y no representan evaluaciones o progreso de usuarios."
  },
  {
    id: "solucion",
    area: "soporte",
    module: "Atención y soporte",
    title: "Una incidencia requiere atención",
    subtitle: "Una consulta de acceso aparece en la mesa de atención ficticia.",
    metric: "2",
    metricCaption: "casos abiertos ficticios",
    event: "Ticket #104 · Problema de acceso",
    observation: "Se desconoce si el problema afecta a una persona o a un grupo.",
    recommendation: "Validar alcance e impacto, priorizar y comunicar el siguiente paso sin asumir una causa.",
    note: "La escena no crea, modifica ni envía tickets a ningún sistema."
  }
] as const;

export type StoryStepId = typeof STORY_STEPS[number]["id"];

export function initialStoryIndex(id: string | undefined): number {
  const index = STORY_STEPS.findIndex(step => step.id === id);
  return index === -1 ? 0 : index;
}
