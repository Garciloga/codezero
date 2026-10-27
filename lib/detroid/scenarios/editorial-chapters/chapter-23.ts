/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_23_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 23,
  "stageId": "demonstrate",
  "title": "Caso nuevo",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "operations_manager",
    "title": "Responsable de coordinación de operaciones en situación inédita",
    "competencyKeys": [
      "diagnosis",
      "data",
      "planning",
      "prioritization",
      "documentation",
      "collaboration",
      "communication"
    ]
  },
  "company": {
    "name": "Nexo Escenarios",
    "sector": "Producción de eventos empresariales ficticios",
    "fictional": true,
    "operatingConstraints": [
      "Dos recintos con aforos y accesibilidad diferentes",
      "Reservas duplicadas y titulares distintos",
      "Proveedores con contratos y ventanas inciertas",
      "No se autoriza comunicación con datos personales ni compra real"
    ]
  },
  "context": "Un evento B2B enfrenta problemas imprevistos de reservas, accesibilidad, costos y transporte, distintos de los casos anteriores.",
  "problem": "Demostrar capacidad de razonamiento transferible en un escenario no practicado, distinguiendo evidencia, permisos y efectos externos, sin confundir la simulación con validación profesional.",
  "actors": [
    {
      "name": "Elena, gerente comercial",
      "objective": "Conservar expositores y fecha anunciada",
      "constraint": "No controla el aforo real"
    },
    {
      "name": "Bruno, responsable de recinto",
      "objective": "Evitar sobreaforo y rutas inseguras",
      "constraint": "Ascensor fuera de servicio"
    },
    {
      "name": "Marcela, experta en accesibilidad",
      "objective": "Garantizar evaluación de alternativas de acceso",
      "constraint": "Requiere comprobación técnica"
    },
    {
      "name": "Mario, proveedor de transporte",
      "objective": "Confirmar unidades con antelación",
      "constraint": "Contrato sin cierre definitivo"
    },
    {
      "name": "Isela, responsable de privacidad",
      "objective": "Controlar uso de datos de asistentes",
      "constraint": "No autoriza compartir necesidades individuales"
    },
    {
      "name": "Rafael, analista de reservas",
      "objective": "Reconciliar contratos y entradas",
      "constraint": "No puede fusionar titulares sólo por nombre"
    }
  ],
  "information": {
    "knownAtStart": [
      "Dos recintos",
      "Duplicación de una reserva",
      "Solicitud de accesibilidad y vencimiento logístico"
    ],
    "uncertainAtStart": [
      "Identidad contractual de registros duplicados",
      "Aforo realmente accesible",
      "Cupo y costo de transporte",
      "Firmas y obligaciones contractuales",
      "Demanda por franja"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "handoff",
      "primary": true,
      "competingInterests": "Promesa pública y tres cadenas operativas",
      "tradeoffs": "Investigación, actores o anuncio",
      "delayedRisk": "Prometer no crea autorizaciones"
    },
    {
      "nodeId": "evidence",
      "primary": false,
      "competingInterests": "Entradas y solicitudes no son contratos",
      "tradeoffs": "Revisar procedencia o segmentar",
      "delayedRisk": "Duplicados ocultos"
    },
    {
      "nodeId": "actors",
      "primary": true,
      "competingInterests": "Intereses divergentes y privacidad",
      "tradeoffs": "Escucha y responsables",
      "delayedRisk": "No difundir necesidades personales"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Urgencia comercial vs capacidad",
      "tradeoffs": "Rectificación o aclaración",
      "delayedRisk": "Daños al incumplir"
    },
    {
      "nodeId": "constraints",
      "primary": true,
      "competingInterests": "Aforo, ascensor y accesibilidad",
      "tradeoffs": "Verificación o límite",
      "delayedRisk": "Certificación externa pendiente"
    },
    {
      "nodeId": "demand",
      "primary": false,
      "competingInterests": "Distintas franjas y tipos de contrato",
      "tradeoffs": "Segmentar o mínimo",
      "delayedRisk": "Métricas incomparables"
    },
    {
      "nodeId": "permissions",
      "primary": true,
      "competingInterests": "Permisos diferenciados",
      "tradeoffs": "Mínimo acceso o simulación",
      "delayedRisk": "El contrato no está firmado"
    },
    {
      "nodeId": "economics",
      "primary": true,
      "competingInterests": "Costos y penalizaciones inciertos",
      "tradeoffs": "Comparación o reserva",
      "delayedRisk": "Evitar orden de compra"
    },
    {
      "nodeId": "tradeoffs",
      "primary": true,
      "competingInterests": "Aforo, accesibilidad y costo",
      "tradeoffs": "Matriz o fase reducida",
      "delayedRisk": "No todo beneficio es simultáneo"
    },
    {
      "nodeId": "handover",
      "primary": false,
      "competingInterests": "Recepción y proveedor usan claves distintas",
      "tradeoffs": "Identificador único o control manual",
      "delayedRisk": "Duplicidad de servicios"
    },
    {
      "nodeId": "plan",
      "primary": true,
      "competingInterests": "Ensayar tarea novedosa y limitada",
      "tradeoffs": "Integridad, accesibilidad o traslado",
      "delayedRisk": "Tres consecuencias diferidas"
    },
    {
      "nodeId": "disruption",
      "primary": true,
      "competingInterests": "Cambian condiciones críticas",
      "tradeoffs": "Replantear o bloquear",
      "delayedRisk": "Seguridad no puede omitirse"
    },
    {
      "nodeId": "reversal",
      "primary": true,
      "competingInterests": "Aforo y costos siguen inciertos",
      "tradeoffs": "Revisión o estimación",
      "delayedRisk": "No generar factura real"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Transferencia a un contexto nuevo",
      "tradeoffs": "Portafolio o nueva práctica",
      "delayedRisk": "No convertir ejercicio en credencial"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "transfer-end",
      "outcome": "Portafolio de decisiones en una situación inédita",
      "review": "Contrastar adaptación, calidad causal, autorizaciones y uso de ayuda"
    },
    {
      "nodeId": "conditional-end",
      "outcome": "Hipótesis de transferencia pendiente de evaluación",
      "review": "Solicitar otro caso y controles operativos"
    }
  ],
  "humanReview": {
    "artifact": "Dossier de caso nuevo: hipótesis, evidencias, decisiones, accesibilidad, costo, permisos, cambios de escenario y reflexión sobre asistencia",
    "questions": [
      "¿Qué aprendiste del problema que no aparecía en tus simulaciones anteriores?",
      "¿Qué evidencia cambió tu interpretación de la reserva duplicada?",
      "¿Qué concesión era inadmisible aunque acelerara el evento?",
      "¿Qué caso adicional comprobaría que tu criterio se transfiere a contextos distintos?"
    ],
    "limitations": "Caso ficticio; no verifica accesibilidad real, no reserva servicios, no contrata y no acredita competencias."
  }
};
