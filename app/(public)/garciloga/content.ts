export const PRODUCT_AREAS = [
  {
    id: "personas", short: "Personas", name: "Recursos Humanos",
    eyebrow: "Gestión de plantilla",
    description: "Expedientes laborales, cambios de puesto, departamentos e historial de movimientos en una misma visión.",
    examples: ["Expedientes y estructura", "Movimientos de personal", "Altas y bajas documentadas"],
    symbol: "01", state: "Concepto en desarrollo"
  },
  {
    id: "relaciones", short: "Relaciones", name: "CRM empresarial",
    eyebrow: "Relaciones B2B",
    description: "Cuentas, oportunidades, actividades de seguimiento y salud de clientes para equipos comerciales y Customer Success.",
    examples: ["Cartera y oportunidades", "Seguimientos y actividades", "Riesgos de churn"],
    symbol: "02", state: "Concepto en desarrollo"
  },
  {
    id: "formacion", short: "Formación", name: "Aprendizaje por puesto",
    eyebrow: "Crecimiento del equipo",
    description: "Rutas de práctica, diagnósticos y seguimiento de competencias orientados a situaciones laborales.",
    examples: ["Programas por puesto", "Casos y evaluaciones", "Avance de competencias"],
    symbol: "03", state: "Experiencia existente"
  },
  {
    id: "soporte", short: "Soporte", name: "Atención y soporte",
    eyebrow: "Customer Operations",
    description: "Una visión propuesta para clasificar solicitudes, dar seguimiento a incidencias y organizar la atención.",
    examples: ["Tickets y prioridades", "Estados y seguimiento", "Historial de atención"],
    symbol: "04", state: "Concepto en desarrollo"
  }
] as const;

export const DEMO_STEPS = [
  { title: "Explora el panorama", description: "Selecciona un área para cambiar el tablero. Los datos son ficticios.", area: "personas" },
  { title: "Sigue una oportunidad", description: "Observa cómo se presentan las cuentas y sus próximos pasos.", area: "relaciones" },
  { title: "Revisa el aprendizaje", description: "Consulta el progreso de un equipo imaginario.", area: "formacion" },
  { title: "Prioriza una incidencia", description: "Filtra actividades pendientes y completadas en el escenario de soporte.", area: "soporte" }
] as const;

export const DEMO_SCENARIOS = {
  personas: {
    title: "Resumen de plantilla", headline: "Equipo Atlas · muestra",
    value: "42", metric: "colaboradores del ejemplo", change: "3 movimientos por revisar",
    rows: [
      { title: "Alta de Ana Torres", detail: "Operaciones · Nuevo ingreso", status: "Pendiente" },
      { title: "Cambio de área de Luis", detail: "Comercial → Customer Success", status: "Pendiente" },
      { title: "Expediente de María", detail: "Información actualizada", status: "Completado" }
    ]
  },
  relaciones: {
    title: "Relaciones con clientes", headline: "Cartera Norte · muestra",
    value: "18", metric: "cuentas del ejemplo", change: "2 seguimientos prioritarios",
    rows: [
      { title: "Cuenta Horizonte", detail: "Renovación · Seguimiento programado", status: "Pendiente" },
      { title: "Cuenta Faro", detail: "Onboarding · Próximo hito", status: "Pendiente" },
      { title: "Cuenta Delta", detail: "Reunión de adopción registrada", status: "Completado" }
    ]
  },
  formacion: {
    title: "Aprendizaje por puesto", headline: "Equipo Aprendizaje · muestra",
    value: "76%", metric: "avance ilustrativo", change: "2 revisiones pendientes",
    rows: [
      { title: "Caso Customer Success", detail: "Decisión y evidencia por revisar", status: "Pendiente" },
      { title: "Ruta Onboarding", detail: "Práctica del equipo en proceso", status: "Pendiente" },
      { title: "Fundamentos de soporte", detail: "Evaluación de muestra completada", status: "Completado" }
    ]
  },
  soporte: {
    title: "Centro de atención", headline: "Mesa de ayuda · muestra",
    value: "6", metric: "tickets del ejemplo", change: "2 casos abiertos",
    rows: [
      { title: "Ticket #104 · Acceso", detail: "Prioridad alta · En análisis", status: "Pendiente" },
      { title: "Ticket #105 · Reportes", detail: "Prioridad normal · Asignado", status: "Pendiente" },
      { title: "Ticket #101 · Consulta", detail: "Resuelto · Confirmación de muestra", status: "Completado" }
    ]
  }
} as const;

/**
 * Fictitious educational choices for the public tour.
 * These examples do not represent operational workflows or user assessment.
 */
export const DECISION_CASES = {
  personas: {
    question: "Un cambio de puesto aparece sin fecha de vigencia. ¿Qué revisarías primero?",
    choices: [
      "Aplicar el cambio inmediatamente sin documentarlo.",
      "Validar la fecha efectiva y la autorización antes de confirmar el movimiento.",
      "Eliminar el movimiento para ocultar la inconsistencia."
    ],
    correct: 1,
    explanation: "Confirmar fecha, alcance y autorización ayuda a conservar la trazabilidad de los movimientos laborales."
  },
  relaciones: {
    question: "Una cuenta tiene una renovación próxima y baja adopción. ¿Cuál es el siguiente paso?",
    choices: [
      "Preparar un plan de seguimiento con señales de adopción y objetivos verificables.",
      "Dar por cerrada la renovación sin consultar a la cuenta.",
      "Omitir el riesgo hasta el día de vencimiento."
    ],
    correct: 0,
    explanation: "Un seguimiento contextualizado permite entender el riesgo sin asumir que la renovación está perdida."
  },
  formacion: {
    question: "El equipo responde bien los cuestionarios, pero falla en una práctica. ¿Qué harías?",
    choices: [
      "Ignorar la evidencia de práctica.",
      "Declarar que todas las competencias están dominadas.",
      "Reforzar la habilidad con un caso aplicado y revisar la evidencia."
    ],
    correct: 2,
    explanation: "La formación por puesto debe relacionar el conocimiento con decisiones y evidencias del trabajo."
  },
  soporte: {
    question: "Llegan dos tickets y uno afecta el acceso de varias personas. ¿Cómo comenzarías?",
    choices: [
      "Cerrar ambos tickets sin verificar el impacto.",
      "Priorizar por impacto y urgencia y confirmar el alcance del incidente.",
      "Resolver primero el ticket más reciente sin investigar."
    ],
    correct: 1,
    explanation: "Priorizar según impacto y urgencia permite ordenar la atención sin inventar causas o soluciones."
  }
} as const;
