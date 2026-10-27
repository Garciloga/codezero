/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_06_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 6,
  "stageId": "diagnose",
  "title": "Comprobar el diagnóstico",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Líder de producto y experimentación",
    "competencyKeys": [
      "data",
      "diagnosis",
      "technical",
      "planning",
      "documentation"
    ]
  },
  "company": {
    "name": "Cauce Digital",
    "sector": "Software B2B ficticio",
    "fictional": true,
    "operatingConstraints": [
      "Seis semanas para renovación",
      "SSO empresarial obligatorio en varias cuentas",
      "Permisos de datos y consentimiento",
      "Recursos de analítica limitados"
    ]
  },
  "context": "El producto experimenta abandono durante el alta. Una campaña, un cambio de SSO y problemas de telemetría coinciden con ese descenso, dificultando distinguir hipótesis de causas.",
  "problem": "Diseñar una prueba válida, ética y reversible de un diagnóstico con interferencia por organización, pérdidas muestrales y cambios externos.",
  "actors": [
    {
      "name": "Elena, líder de Producto",
      "objective": "Reducir abandono durante activación",
      "constraint": "Necesita decisión antes de renovación"
    },
    {
      "name": "Álex, seguridad y privacidad",
      "objective": "Conservar controles SSO y límites de seguimiento",
      "constraint": "No autoriza grabaciones sin consentimiento"
    },
    {
      "name": "Víctor, ventas empresariales",
      "objective": "Proteger renovaciones y demostrar mejora",
      "constraint": "Prometió revisar adopción en seis semanas"
    },
    {
      "name": "Mina, analista de producto",
      "objective": "Comparar cohortes y aleatorización",
      "constraint": "Telemetría parcialmente defectuosa"
    },
    {
      "name": "Patricia, finanzas",
      "objective": "Vigilar descuentos y costes",
      "constraint": "Una sola iteración grande posible"
    }
  ],
  "information": {
    "knownAtStart": [
      "Abandono durante alta",
      "Intervención de SSO",
      "Campaña comercial activa"
    ],
    "uncertainAtStart": [
      "Cohortes afectadas",
      "Interferencia entre participantes",
      "Sesgo de retención",
      "Atribución de cambios externos"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "dropoff",
      "primary": true,
      "competingInterests": "Urgencia comercial frente a precisión de medición",
      "tradeoffs": "Instrumentación, usuarios o incentivo",
      "delayedRisk": "El incentivo altera conducta y complica atribución"
    },
    {
      "nodeId": "funnel",
      "primary": true,
      "competingInterests": "Datos incompletos frente a seguridad de autenticación",
      "tradeoffs": "Separar cohortes o investigar SSO",
      "delayedRisk": "La tasa agregada mezcla poblaciones"
    },
    {
      "nodeId": "interviews",
      "primary": false,
      "competingInterests": "Voces de usuarios vs representatividad",
      "tradeoffs": "Observación consentida o revisión de privacidad",
      "delayedRisk": "Sesgo de muestra en sesiones"
    },
    {
      "nodeId": "early-incentive",
      "primary": true,
      "competingInterests": "Activación superficial frente a uso sostenido",
      "tradeoffs": "Pausar incentivo o continuar con costes",
      "delayedRisk": "Coste y confusión emergen en lectura final"
    },
    {
      "nodeId": "segmentation",
      "primary": true,
      "competingInterests": "Validez interna vs generalización",
      "tradeoffs": "Estratos o diagnóstico de clientes SSO",
      "delayedRisk": "Generalización fuera del alcance"
    },
    {
      "nodeId": "permissions",
      "primary": true,
      "competingInterests": "Necesidad de evidencia frente a datos privados",
      "tradeoffs": "Sandbox sintético o encuesta voluntaria",
      "delayedRisk": "Límites de consentimiento y selección"
    },
    {
      "nodeId": "council",
      "primary": true,
      "competingInterests": "Velocidad producto vs Seguridad, Finanzas y Ventas",
      "tradeoffs": "Protocolo o lanzamiento reversible",
      "delayedRisk": "Riesgo de experimento mal controlado"
    },
    {
      "nodeId": "design",
      "primary": true,
      "competingInterests": "Validez experimental frente a recursos y cobertura",
      "tradeoffs": "Aleatorización por empresa, oleadas o histórico",
      "delayedRisk": "Diseño afecta evidencia diferida"
    },
    {
      "nodeId": "execution",
      "primary": true,
      "competingInterests": "Pérdidas muestrales frente a necesidad de decisión",
      "tradeoffs": "Auditar exclusiones o congelar corte",
      "delayedRisk": "Atrición sesga la interpretación"
    },
    {
      "nodeId": "collision",
      "primary": true,
      "competingInterests": "Cambio externo SSO frente a atribución a intervención",
      "tradeoffs": "Ajustar estratos o anotar acontecimiento",
      "delayedRisk": "Confusión por directorio"
    },
    {
      "nodeId": "readout",
      "primary": true,
      "competingInterests": "Comunicar mejoras vs falta de retención longitudinal",
      "tradeoffs": "Análisis acotado o lanzamiento reversible",
      "delayedRisk": "No confundir señal temprana con desempeño sostenido"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "reviewed-end",
      "outcome": "Prueba con límites y denominadores documentados",
      "review": "Auditar protocolo y cambios externos antes de aceptar inferencias"
    },
    {
      "nodeId": "conditional-end",
      "outcome": "Recomendación de decisión acotada sin validación de retención sostenida",
      "review": "Confirmar criterio de pausa y revisión profesional"
    }
  ],
  "humanReview": {
    "artifact": "Informe de protocolo, cohorte, asignación, exclusiones, comparación y validez del diagnóstico",
    "questions": [
      "¿Qué hipótesis competían al formular el experimento?",
      "¿Cómo evitaste contaminar participantes de una organización?",
      "¿Qué cambios externos impiden atribuir toda la mejora?",
      "¿Qué regla obliga a pausar o revertir la decisión?"
    ],
    "limitations": "Los efectos son sintéticos; no produce resultados estadísticos reales, inferencia causal concluyente ni nivel profesional."
  }
};
