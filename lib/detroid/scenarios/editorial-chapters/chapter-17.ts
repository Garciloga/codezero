/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_17_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 17,
  "stageId": "consequences",
  "title": "Recuperar la situación",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "operations_manager",
    "title": "Líder de recuperación de servicios",
    "competencyKeys": [
      "diagnosis",
      "deescalation",
      "planning",
      "collaboration",
      "documentation",
      "prioritization"
    ]
  },
  "company": {
    "name": "Altamar Servicios",
    "sector": "Soporte B2B ficticio",
    "fictional": true,
    "operatingConstraints": [
      "Turnos automatizados defectuosos",
      "SLA diferentes entre clientes",
      "Descansos y horas autorizadas obligatorios",
      "Registros sin origen probado no pueden corregirse a ciegas"
    ]
  },
  "context": "Una automatización de turnos genera una crisis de servicio con causas concurrentes y promesas comerciales contradictorias.",
  "problem": "Restablecer capacidad segura con control de daños, diagnóstico, comunicación y medidas reversibles, sin inventar reparaciones o responsabilizar a individuos por el sistema.",
  "actors": [
    {
      "name": "Nora, dirección comercial",
      "objective": "Proteger renovaciones",
      "constraint": "Prometió recuperar servicio"
    },
    {
      "name": "Arturo, líder de soporte",
      "objective": "Sostener atención crítica",
      "constraint": "La guardia está fatigada"
    },
    {
      "name": "Daniela, ingeniería",
      "objective": "Rastrear errores del programador",
      "constraint": "Una persona conoce los reintentos"
    },
    {
      "name": "Celia, representante laboral",
      "objective": "Proteger turnos y descansos",
      "constraint": "No acepta sanciones sin investigación"
    },
    {
      "name": "Fabián, gerente de cliente crítico",
      "objective": "Recibir explicación comprobable",
      "constraint": "Considera suspensión contractual"
    }
  ],
  "information": {
    "knownAtStart": [
      "Backlog de soporte creciente",
      "Turnos duplicados después de automatización",
      "Amenaza de cancelación"
    ],
    "uncertainAtStart": [
      "Causalidad entre zona horaria y reintentos",
      "Casos fuera del reporte agregado",
      "Compensaciones contractuales",
      "Estabilidad de la corrección en distintos turnos"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "incident",
      "primary": true,
      "competingInterests": "Servicio y confianza frente a causa desconocida",
      "tradeoffs": "Contención, forense o promesa temprana",
      "delayedRisk": "Plazo arbitrario crea perjuicios"
    },
    {
      "nodeId": "containment",
      "primary": true,
      "competingInterests": "Disponibilidad y derechos del equipo",
      "tradeoffs": "Turnos seguros o límite de canal",
      "delayedRisk": "Ninguna opción exige trabajo indebido"
    },
    {
      "nodeId": "forensics",
      "primary": true,
      "competingInterests": "Datos incompletos y cambio de sistema",
      "tradeoffs": "Cronología o grupos comparables",
      "delayedRisk": "No atribuir todos los incidentes a automatización"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Narrativa comercial frente a evidencia",
      "tradeoffs": "Rectificar o revisar",
      "delayedRisk": "Promesa desmentida erosiona confianza"
    },
    {
      "nodeId": "triage",
      "primary": true,
      "competingInterests": "Casos de alto daño y volumen agregado",
      "tradeoffs": "Severidad o cola sencilla",
      "delayedRisk": "Afectados minoritarios podrían quedar atrás"
    },
    {
      "nodeId": "contract",
      "primary": true,
      "competingInterests": "SLA distintos y compensación no autorizada",
      "tradeoffs": "Revisar o solicitar oferta",
      "delayedRisk": "No inventar pago ni firmar acuerdos"
    },
    {
      "nodeId": "stakeholders",
      "primary": true,
      "competingInterests": "Clientes, técnicos y coordinación",
      "tradeoffs": "Puente colectivo o responsable único",
      "delayedRisk": "No sancionar sin evidencia"
    },
    {
      "nodeId": "resources",
      "primary": true,
      "competingInterests": "Especialista y costo del apoyo",
      "tradeoffs": "Prioridad o tercero autorizado",
      "delayedRisk": "Externalidad de dependencia"
    },
    {
      "nodeId": "dependencies",
      "primary": true,
      "competingInterests": "Criterios de recuperación por cuenta",
      "tradeoffs": "Gates o alcance parcial",
      "delayedRisk": "Una métrica no prueba reparación total"
    },
    {
      "nodeId": "options",
      "primary": true,
      "competingInterests": "Alternativas de reparación reversibles",
      "tradeoffs": "Corregir, manual o aislar",
      "delayedRisk": "No tocar origen sin trazabilidad"
    },
    {
      "nodeId": "recovery-plan",
      "primary": true,
      "competingInterests": "Velocidad, sostenibilidad y costo",
      "tradeoffs": "Fases, contingencia o apoyo externo",
      "delayedRisk": "Resultados diferidos en auditoría"
    },
    {
      "nodeId": "setback",
      "primary": true,
      "competingInterests": "Recaída y daño fuera del tablero",
      "tradeoffs": "Verificar o mantener contención",
      "delayedRisk": "No compensar sin investigación"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Resultados reales vs promesas",
      "tradeoffs": "Dossier o continuación",
      "delayedRisk": "Sin aprobación automática"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "recovery-end",
      "outcome": "Recuperación planificada con evidencia y daños abiertos",
      "review": "Validar backlog, permisos, accesos, contratos, impacto laboral y estabilidad"
    },
    {
      "nodeId": "limited-end",
      "outcome": "Contención acotada con incidentes pendientes",
      "review": "Revisar cuentas afectadas y plazos condicionales"
    }
  ],
  "humanReview": {
    "artifact": "Plan de recuperación: línea de tiempo, contención, hipótesis, impactos, capacidad, incidentes restantes, rollback y confirmación humana",
    "questions": [
      "¿Qué recuperaste realmente y qué quedó como promesa?",
      "¿Cómo protegiste al equipo durante la crisis?",
      "¿Qué contradice tu explicación inicial del incidente?",
      "¿Qué evidencia exigirías antes de cerrar la reclamación del cliente?"
    ],
    "limitations": "Los daños y costos son simulados; no paga reclamaciones ni atribuye culpa, certificados o niveles laborales."
  }
};
