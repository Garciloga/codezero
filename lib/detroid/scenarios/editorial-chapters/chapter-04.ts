/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_04_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 4,
  "stageId": "diagnose",
  "title": "Síntomas y causas",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "manager_team_lead",
    "title": "Líder de operaciones de servicios",
    "competencyKeys": [
      "diagnosis",
      "data",
      "planning",
      "prioritization",
      "collaboration"
    ]
  },
  "company": {
    "name": "Lumen Salud",
    "sector": "Servicios administrativos ficticios",
    "fictional": true,
    "operatingConstraints": [
      "340 tickets acumulados",
      "Expertos únicos en autorizaciones",
      "Doble firma para casos de cualquier severidad",
      "Incentivos por cierre en conflicto con calidad"
    ]
  },
  "context": "Dirección exige reducir backlog y propone una causa personal; las rutas de trabajo y los incentivos sugieren que los síntomas no revelan por sí solos las causas.",
  "problem": "Distinguir backlog aparente, calidad real de resolución, capacidad y política; diseñar intervención medible que no incentive cierres ficticios.",
  "actors": [
    {
      "name": "Rocío, directora de operaciones",
      "objective": "Reducir espera y quejas",
      "constraint": "No puede parar la operación"
    },
    {
      "name": "Fabián, controller",
      "objective": "Contener nómina y horas extra",
      "constraint": "Presupuesto de contingencia limitado"
    },
    {
      "name": "Amelia, líder de Calidad",
      "objective": "Disminuir reaperturas y desviaciones",
      "constraint": "Debe auditar cambios"
    },
    {
      "name": "Nora, coordinadora remota",
      "objective": "Conservar carga sostenible y formación",
      "constraint": "Equipo agotado por horas extra"
    },
    {
      "name": "Diego, asesor legal",
      "objective": "Mantener autorizaciones trazables",
      "constraint": "No acepta excepciones sin controles"
    }
  ],
  "information": {
    "knownAtStart": [
      "Backlog de 340 solicitudes",
      "Reclamo de lentitud",
      "Escasez de personas con permiso de validación"
    ],
    "uncertainAtStart": [
      "Proporción de reaperturas",
      "Causa real de cada reingreso",
      "Impacto marginal de horas extra",
      "Riesgo regulatorio de las excepciones"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "alarm",
      "primary": true,
      "competingInterests": "Expectativas directivas frente a diagnóstico justo",
      "tradeoffs": "Flujo, entrevistas o horas extra",
      "delayedRisk": "Capacidad artificial hoy se transforma en fatiga posterior"
    },
    {
      "nodeId": "flow",
      "primary": true,
      "competingInterests": "Volumen de cola frente a severidad y tiempos reales",
      "tradeoffs": "Clasificar casos o priorizar política",
      "delayedRisk": "Cambiar promedios sin entender composición"
    },
    {
      "nodeId": "interviews",
      "primary": false,
      "competingInterests": "Agentes frente a Calidad",
      "tradeoffs": "Observación o escalamiento de incentivos",
      "delayedRisk": "Sesgos y clima laboral"
    },
    {
      "nodeId": "quick-fix",
      "primary": true,
      "competingInterests": "Rendimiento visible frente a carga sostenible",
      "tradeoffs": "Reabrir diagnóstico o prolongar sobrecarga",
      "delayedRisk": "Causa de agotamiento reaparece en incidente"
    },
    {
      "nodeId": "capacity",
      "primary": false,
      "competingInterests": "Concentración de expertise frente a continuidad",
      "tradeoffs": "Formación cruzada o conservar permisos",
      "delayedRisk": "Delegación sin control crea nuevos errores"
    },
    {
      "nodeId": "policy",
      "primary": false,
      "competingInterests": "Seguridad y flexibilidad por riesgo",
      "tradeoffs": "Excepciones auditables o más personal",
      "delayedRisk": "Una norma uniforme cuesta capacidad"
    },
    {
      "nodeId": "root",
      "primary": true,
      "competingInterests": "Necesidad de causa única frente a multifactorial",
      "tradeoffs": "Hipótesis rivales o causa priorizada con límites",
      "delayedRisk": "Atribución falsa"
    },
    {
      "nodeId": "negotiation",
      "primary": true,
      "competingInterests": "Finanzas, Operaciones, Calidad y Legal",
      "tradeoffs": "Piloto, refuerzo o incentivos",
      "delayedRisk": "Coste y capacidad se revelan en auditoría"
    },
    {
      "nodeId": "setback",
      "primary": true,
      "competingInterests": "Contención de urgentes frente a volumen",
      "tradeoffs": "Clasificar incidentes o perseguir cifras",
      "delayedRisk": "Riesgos residuales de la intervención"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Métrica de cierres frente a resolución real",
      "tradeoffs": "Cohortes y reaperturas o reporte con reservas",
      "delayedRisk": "Sin medición longitudinal no hay causalidad confirmada"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "verified-end",
      "outcome": "Diagnóstico acompañado de propuesta contrastable, no eficacia real probada",
      "review": "Solicitar medición de 30 días y aprobación de Calidad"
    },
    {
      "nodeId": "open-end",
      "outcome": "Quedan causas sin aislar y riesgo de éxitos aparentes",
      "review": "Redefinir denominador de cierres y valorar cargas de trabajo"
    }
  ],
  "humanReview": {
    "artifact": "Plan de causa raíz: mapa de flujo, supuestos, datos, matriz de intervenciones, impactos en personas, control y reversión",
    "questions": [
      "¿Qué factor es síntoma y cuál es hipótesis causal?",
      "¿Cómo separaste productividad de calidad de resolución?",
      "¿Qué medida alternativa habría funcionado bajo otro presupuesto?",
      "¿Qué seguimiento permitiría invalidar tu decisión?"
    ],
    "limitations": "Escenario ficticio; no diagnostica rendimiento de trabajadores ni autoriza cambios de política reales."
  }
};
