/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_08_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 8,
  "stageId": "prioritize",
  "title": "Capacidad y compromisos",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Gerente de implantación y recursos",
    "competencyKeys": [
      "prioritization",
      "planning",
      "collaboration",
      "negotiation",
      "data"
    ]
  },
  "company": {
    "name": "Nébula Servicios",
    "sector": "Implementación empresarial ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Doce días para tres entregas",
      "Solo 98 de 160 horas utilizables",
      "Especialista único y requisitos regulatorios",
      "Subcontratación y horas extra requieren autorización"
    ]
  },
  "context": "Tres cuentas con contratos heterogéneos necesitan capacidades que se solapan mientras dirección comercial espera fechas inequívocas.",
  "problem": "Comprometer un plan viable con capacidad, habilidades, aprobaciones y riesgos interdependientes, sin fingir que disponibilidad nominal equivale a capacidad útil.",
  "actors": [
    {
      "name": "Mariana, ejecutiva comercial",
      "objective": "Conservar los tres compromisos",
      "constraint": "Ya prometió fechas sin confirmar habilidades"
    },
    {
      "name": "León, migración regulada",
      "objective": "Cumplir trazabilidad y doble revisión",
      "constraint": "Una sola persona posee acceso especializado"
    },
    {
      "name": "Nadia, líder de soporte",
      "objective": "Resolver tres incidentes críticos",
      "constraint": "No puede reasignar técnicos sin relevo"
    },
    {
      "name": "Olga, capacitación",
      "objective": "Formar usuarios por cohortes",
      "constraint": "Instructores requieren validación de contenido"
    },
    {
      "name": "Pablo, Finanzas",
      "objective": "Controlar horas extra y terceros",
      "constraint": "Reserva financiera estricta"
    }
  ],
  "information": {
    "knownAtStart": [
      "Tres compromisos en doce días",
      "Dos especialistas con dependencias compartidas",
      "Promesa comercial sin análisis de carga"
    ],
    "uncertainAtStart": [
      "Horas netas por habilidad",
      "Excepciones contractuales",
      "Disponibilidad de proveedor acreditado",
      "Impacto de ausencias y regresiones"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "backlog",
      "primary": true,
      "competingInterests": "Tres clientes compiten por competencias escasas",
      "tradeoffs": "Auditoría, entrevistas o promesas tempranas",
      "delayedRisk": "Promesas sin cálculo producen déficit después"
    },
    {
      "nodeId": "capacity-review",
      "primary": true,
      "competingInterests": "Capacidad nominal frente a trabajo realmente disponible",
      "tradeoffs": "Inventariar habilidades o reservas",
      "delayedRisk": "Sobrecarga invisible"
    },
    {
      "nodeId": "stakeholders",
      "primary": false,
      "competingInterests": "Percepción de éxito diferente por contrato",
      "tradeoffs": "Alcance mínimo o revisión legal",
      "delayedRisk": "Metas no homologables"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Imagen comercial contra sostenibilidad del personal",
      "tradeoffs": "Renegociar o asumir contingencia incierta",
      "delayedRisk": "Fatiga y confianza se erosionan en el incidente"
    },
    {
      "nodeId": "skills",
      "primary": true,
      "competingInterests": "Tareas delegables frente a dependencia de un especialista",
      "tradeoffs": "Relevo validado o protección de experto",
      "delayedRisk": "Falta de continuidad"
    },
    {
      "nodeId": "customer-needs",
      "primary": false,
      "competingInterests": "Entrega parcial frente a compromiso inicial",
      "tradeoffs": "Formalización o secuencia provisional",
      "delayedRisk": "Se confunde actividad con aceptación"
    },
    {
      "nodeId": "contracts",
      "primary": false,
      "competingInterests": "Requisitos legales frente a flexibilidad de proveedores",
      "tradeoffs": "Autorización o solución interna",
      "delayedRisk": "Subcontratación no validada no es equivalente"
    },
    {
      "nodeId": "dependencies",
      "primary": true,
      "competingInterests": "Cuellos de botella compartidos y plazos",
      "tradeoffs": "Ruta crítica o calendario concentrado",
      "delayedRisk": "Un cliente recibe capacidad del otro"
    },
    {
      "nodeId": "finance",
      "primary": true,
      "competingInterests": "Costos ocultos y habilidad no sustituible",
      "tradeoffs": "Análisis marginal o refuerzo formativo",
      "delayedRisk": "Costo diferido de proveedor"
    },
    {
      "nodeId": "scenario",
      "primary": true,
      "competingInterests": "Rutas factibles con concesiones distintas",
      "tradeoffs": "Comparación o plan provisional",
      "delayedRisk": "Supuestos no discutidos"
    },
    {
      "nodeId": "negotiation",
      "primary": true,
      "competingInterests": "Alcance, fecha y coste incompatibles entre sí",
      "tradeoffs": "Hitos verificados o fecha condicionada",
      "delayedRisk": "Acuerdos incompletos"
    },
    {
      "nodeId": "allocation",
      "primary": true,
      "competingInterests": "Distribución de esfuerzos bajo incertidumbre",
      "tradeoffs": "Balance, tercero o foco",
      "delayedRisk": "Consecuencias de recursos en auditoría"
    },
    {
      "nodeId": "incident",
      "primary": true,
      "competingInterests": "Ausencia imprevista y calidad de soporte",
      "tradeoffs": "Reprogramar o consumir reserva",
      "delayedRisk": "Dependencia crítica reaparece"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Responsabilidad por promesas y datos de capacidad",
      "tradeoffs": "Ledger o informe condicionado",
      "delayedRisk": "No confundir plan con éxito"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "audited-end",
      "outcome": "Acuerdos y reservas trazables, no rendimiento certificado",
      "review": "Auditar hitos aprobados, supuesto de disponibilidad y desviaciones"
    },
    {
      "nodeId": "conditional-end",
      "outcome": "Secuencia provisional con compromisos aún por revisar",
      "review": "Contrastar carga y documentación de concesiones"
    }
  ],
  "humanReview": {
    "artifact": "Plan de capacidad por habilidad y cliente; matriz de dependencias, concesiones, costos y reservas",
    "questions": [
      "¿Qué compromisos dependen de personas únicas?",
      "¿Qué cliente absorbe el costo de cada ajuste?",
      "¿Qué cambió tras la ausencia y cuáles medidas eran reversibles?",
      "¿Qué datos comprobarías antes de ampliar el plan?"
    ],
    "limitations": "Métricas y acuerdos simulados; no adjudica nivel laboral, autorizaciones reales ni certificaciones."
  }
};
