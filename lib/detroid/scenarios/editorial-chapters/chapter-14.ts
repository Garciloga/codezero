/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_14_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 14,
  "stageId": "coordinate",
  "title": "Negociar alcance",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Responsable de programas y negociación B2B",
    "competencyKeys": [
      "negotiation",
      "communication",
      "planning",
      "documentation",
      "prioritization",
      "collaboration"
    ]
  },
  "company": {
    "name": "Cobalto Operaciones",
    "sector": "Consultoría de mantenimiento industrial ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Tres plantas y fecha ya comunicada",
      "Datos históricos insuficientes para predicción",
      "Privacidad prohíbe informes individuales no autorizados",
      "Presupuesto cerrado y contratos sin cambio firmado"
    ]
  },
  "context": "Durante la implantación de paneles agregados, el cliente exige funciones predictivas e indicadores individuales fuera del contrato y del consentimiento disponible.",
  "problem": "Negociar alcance sin prometer precisión, presupuesto o autorizaciones inexistentes; proteger entregables, opciones y autoridades de revisión.",
  "actors": [
    {
      "name": "Valeria, patrocinadora de operaciones",
      "objective": "Reducir paros con métricas accionables",
      "constraint": "Responde por tres plantas"
    },
    {
      "name": "Alonso, supervisor",
      "objective": "Obtener analítica de técnicos",
      "constraint": "No tiene facultad para tratar datos personales"
    },
    {
      "name": "Raquel, asesora de privacidad",
      "objective": "Restringir tratamiento de datos",
      "constraint": "No existe base autorizada para puntuación individual"
    },
    {
      "name": "Daniel, líder comercial",
      "objective": "Proteger la relación y la renovación",
      "constraint": "Teme comunicar limitaciones"
    },
    {
      "name": "Carmen, finanzas",
      "objective": "Controlar costo del proyecto",
      "constraint": "Toda ampliación requiere aprobación"
    }
  ],
  "information": {
    "knownAtStart": [
      "Contrato solo cubre paneles agregados",
      "Cliente solicita predicción y reporte individual",
      "Tres plantas con capacidades diferentes"
    ],
    "uncertainAtStart": [
      "Viabilidad predictiva real",
      "Costos totales de mantenimiento",
      "Autoridad para cada uso de datos",
      "Impacto de cambiar plazos entre plantas"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "request",
      "primary": true,
      "competingInterests": "Plazo y confianza frente a solicitud no presupuestada",
      "tradeoffs": "Descubrir, revisar o prometer",
      "delayedRisk": "La aceptación informal genera deuda posterior"
    },
    {
      "nodeId": "needs",
      "primary": true,
      "competingInterests": "Valor operativo frente a uso de datos del personal",
      "tradeoffs": "Objetivos agregados o consulta a afectados",
      "delayedRisk": "No inferir desempeño individual"
    },
    {
      "nodeId": "baseline",
      "primary": true,
      "competingInterests": "Alcance contractual frente a urgencia",
      "tradeoffs": "Control de cambio u opciones",
      "delayedRisk": "Reserva gastada previamente"
    },
    {
      "nodeId": "promise",
      "primary": true,
      "competingInterests": "Credibilidad comercial frente a compromisos inválidos",
      "tradeoffs": "Rectificar o estudio sintético",
      "delayedRisk": "Promesa temprana repercute en auditoría"
    },
    {
      "nodeId": "data",
      "primary": true,
      "competingInterests": "Precisión deseada frente a muestras insuficientes",
      "tradeoffs": "Viabilidad o mejora por reglas",
      "delayedRisk": "No prometer capacidad predictiva"
    },
    {
      "nodeId": "authority",
      "primary": true,
      "competingInterests": "Solicitante no equivale a titular/autorizador",
      "tradeoffs": "Responsables o límites de tratamiento",
      "delayedRisk": "Dato personal exige base válida"
    },
    {
      "nodeId": "finance",
      "primary": true,
      "competingInterests": "Presupuesto fijo y beneficio incierto",
      "tradeoffs": "Costo completo o reducción de alcance",
      "delayedRisk": "Efecto sobre otras plantas"
    },
    {
      "nodeId": "alternatives",
      "primary": true,
      "competingInterests": "Tres objetivos que requieren concesiones",
      "tradeoffs": "Matriz o piloto limitado",
      "delayedRisk": "Una hipótesis no equivale a producto"
    },
    {
      "nodeId": "tradeoffs",
      "primary": true,
      "competingInterests": "Valor, tiempo y protección de datos",
      "tradeoffs": "Fases o sustitución de entregable",
      "delayedRisk": "Alcance y cronograma deben aceptarse"
    },
    {
      "nodeId": "governance",
      "primary": true,
      "competingInterests": "Firma y criterio de suspensión",
      "tradeoffs": "Reglas o carta condicional",
      "delayedRisk": "Consentimiento y gates pendientes"
    },
    {
      "nodeId": "negotiation",
      "primary": true,
      "competingInterests": "Concesiones frente a alcance inicial",
      "tradeoffs": "Fases o coste extra",
      "delayedRisk": "No prometer precisión ni violar permisos"
    },
    {
      "nodeId": "proposal",
      "primary": true,
      "competingInterests": "Alcance acotado, estudio o reprogramación",
      "tradeoffs": "Tres propuestas defendibles",
      "delayedRisk": "Costos y confianza diferidos"
    },
    {
      "nodeId": "setback",
      "primary": true,
      "competingInterests": "Nueva planta sin base contractual",
      "tradeoffs": "Congelar o estudiar solicitud",
      "delayedRisk": "Ampliación no implícita"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Transparencia documental frente a cierre comercial",
      "tradeoffs": "Acta o log de opciones",
      "delayedRisk": "No asumir firma automática"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "signed-review-end",
      "outcome": "Negociación documentada con aprobaciones aún pendientes",
      "review": "Comprobar evidencia, autoridad, derechos y concesiones por planta"
    },
    {
      "nodeId": "conditional-end",
      "outcome": "Opciones comerciales no vinculantes y próximo control de cambio",
      "review": "Validar presupuesto, datos y revisión legal antes de activar funciones"
    }
  ],
  "humanReview": {
    "artifact": "Registro de cambio de alcance: baseline, alternativas, supuestos, privacidad, costos, concesiones y responsables",
    "questions": [
      "¿Qué promesa debió condicionarse desde el inicio?",
      "¿A quién consultaste por el uso de datos individuales?",
      "¿Qué concesión afectó entregables de otras plantas?",
      "¿Qué firmas faltan antes de interpretar el acuerdo como vinculante?"
    ],
    "limitations": "El escenario simula negociaciones; no firma contratos, autoriza tratamiento de datos ni certifica competencias."
  }
};
