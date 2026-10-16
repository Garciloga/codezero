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
