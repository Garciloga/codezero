/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_07_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 7,
  "stageId": "prioritize",
  "title": "Impacto y urgencia",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Gerente de operaciones y continuidad",
    "competencyKeys": [
      "prioritization",
      "planning",
      "communication",
      "collaboration",
      "data"
    ]
  },
  "company": {
    "name": "Litoral Frío",
    "sector": "Cadena de frío logística ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Ocho horas para reorganizar",
      "Un solo equipo técnico de guardia",
      "Mercancía no verificada siempre retenida",
      "Presupuesto y transporte externo limitados",
      "Dos clientes con intereses distintos"
    ]
  },
  "context": "Un sensor de almacén genera duda sobre un subconjunto de inventario mientras convergen compromisos comerciales, recursos limitados y una posible penalización.",
  "problem": "Priorizar tareas interdependientes por impacto, reversibilidad, evidencia y urgencia sin confundir plazo contractual con riesgo de seguridad ni liberar inventario sin aprobación.",
  "actors": [
    {
      "name": "Mariela, jefa de Calidad",
      "objective": "Resguardar trazabilidad y control de lotes",
      "constraint": "Prohíbe liberar mercancía sin verificación"
    },
    {
      "name": "Pablo, gestor de grandes cuentas",
      "objective": "Conservar 160 entregas y confianza comercial",
      "constraint": "El cliente exige hora de comunicación"
    },
    {
      "name": "Sergio, líder de almacén",
      "objective": "Proteger descanso y carga de turno",
      "constraint": "Dos técnicos fatigados"
    },
    {
      "name": "Nadia, directora financiera",
      "objective": "Limitar gasto de contingencia",
      "constraint": "Presupuesto externo acotado"
    },
    {
      "name": "Elisa, responsable de transporte",
      "objective": "Planificar rutas verificadas",
      "constraint": "Una sola unidad alternativa"
    }
  ],
  "information": {
    "knownAtStart": [
      "Lectura anómala",
      "160 entregas en riesgo",
      "Una cámara y equipo de guardia afectados"
    ],
    "uncertainAtStart": [
      "Veracidad del sensor",
      "Qué lotes afectados tienen trazabilidad",
      "Impactos secundarios sobre otros clientes",
      "Coste real de reprogramación"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "morning",
      "primary": true,
      "competingInterests": "Calidad, Comercial, personal y urgencia",
      "tradeoffs": "Aislar, negociar primero o verificar capacidad",
      "delayedRisk": "Primer foco condiciona confianza y carga"
    },
    {
      "nodeId": "quality",
      "primary": true,
      "competingInterests": "Seguridad obligatoria vs capacidad y coste",
      "tradeoffs": "Segunda medida o traslado seguro",
      "delayedRisk": "No liberar sin validación"
    },
    {
      "nodeId": "customer",
      "primary": false,
      "competingInterests": "Plazos y contratos vs información cierta",
      "tradeoffs": "Despacho verificado o renegociación completa",
      "delayedRisk": "Intereses comerciales difieren de seguridad"
    },
    {
      "nodeId": "operations",
      "primary": false,
      "competingInterests": "Fatiga del equipo vs demanda del cliente",
      "tradeoffs": "Descansos o turno alterno autorizado",
      "delayedRisk": "Horas extra y continuidad laboral"
    },
    {
      "nodeId": "triage",
      "primary": true,
      "competingInterests": "Diagnóstico real vs cálculo de penalización",
      "tradeoffs": "Segregar lotes o consultar Legal",
      "delayedRisk": "Un denominador agregado oculta riesgo"
    },
    {
      "nodeId": "constraints",
      "primary": true,
      "competingInterests": "Presupuesto y transporte vs continuidad",
      "tradeoffs": "Comparar escenarios o reservar apoyo",
      "delayedRisk": "Pérdida de capacidad para otros clientes"
    },
    {
      "nodeId": "dependencies",
      "primary": true,
      "competingInterests": "Asignaciones compartidas y efectos colaterales",
      "tradeoffs": "Matriz o secuencia por plazos",
      "delayedRisk": "Recursos usados dejan otros compromisos"
    },
    {
      "nodeId": "governance",
      "primary": true,
      "competingInterests": "Controles de Calidad vs urgencia y gasto",
      "tradeoffs": "Acuerdos verificables o plan escalable",
      "delayedRisk": "Riesgo de compromisos sin firmas"
    },
    {
      "nodeId": "portfolio",
      "primary": true,
      "competingInterests": "Priorización con costos diferidos y reversibilidad",
      "tradeoffs": "Inspección, transporte autorizado o pausa",
      "delayedRisk": "Repercusiones al cierre varían por decisión"
    },
    {
      "nodeId": "shock",
      "primary": true,
      "competingInterests": "Nuevo hallazgo técnico vs conservar flujo seguro",
      "tradeoffs": "Contención o despacho de lote validado",
      "delayedRisk": "Reportes adicionales obligan a revisar"
    },
    {
      "nodeId": "followup",
      "primary": true,
      "competingInterests": "Rendir cuentas vs simplificar conclusión",
      "tradeoffs": "Matriz auditada o plan condicional",
      "delayedRisk": "Aun al cerrar existen riesgos abiertos"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "reviewed-end",
      "outcome": "Plan de impacto y urgencia trazable con riesgo residual explícito",
      "review": "Revisar lotes, costos, decisiones y consentimiento de áreas"
    },
    {
      "nodeId": "limited-end",
      "outcome": "Plan sujeto a requisitos de seguridad y revisión siguiente turno",
      "review": "Comprobar criterios de mañana y conflictos interdependientes"
    }
  ],
  "humanReview": {
    "artifact": "Matriz de prioridad por daño, urgencia, dependencia, evidencia, reversibilidad y coste; acuerdos de liberación por Calidad",
    "questions": [
      "¿Qué criterios priorizaron seguridad, cliente y sostenibilidad del equipo?",
      "¿Qué trabajo quedó sin realizar y a quién perjudica?",
      "¿Cuál decisión creó coste o ventaja diferida?",
      "¿Qué evidencia nueva cambiaría el plan sin violar controles obligatorios?"
    ],
    "limitations": "La empresa, lotes e impactos son simulados; no constituye autorización de liberar alimentos, certificación de seguridad ni evaluación laboral."
  }
};
