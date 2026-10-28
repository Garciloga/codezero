/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_11_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 11,
  "stageId": "execute",
  "title": "Entregar con calidad",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Gerente de entrega tecnológica B2B",
    "competencyKeys": [
      "technical",
      "documentation",
      "planning",
      "collaboration",
      "communication",
      "diagnosis"
    ]
  },
  "company": {
    "name": "Ámbar Retail",
    "sector": "Operación omnicanal simulada",
    "fictional": true,
    "operatingConstraints": [
      "12 sucursales piloto",
      "Fecha comercial a 10 días",
      "Diferencias de inventario y reintentos duplicados",
      "Prohibición de escrituras sin controles y autorización"
    ]
  },
  "context": "El sistema piloto refleja saldos de manera irregular; los defectos de sincronización compiten con un plazo anunciado y un contrato que exige integridad.",
  "problem": "Entregar valor real bajo restricciones de seguridad, aceptación y calidad, con priorización de defectos, control de regresión y reconciliación sin adulterar historia.",
  "actors": [
    {
      "name": "Laura, directora de operaciones",
      "objective": "Pedir reposiciones basadas en stock válido",
      "constraint": "No acepta ajustes sin trazabilidad"
    },
    {
      "name": "Bruno, gerente comercial",
      "objective": "Conservar fecha acordada",
      "constraint": "Comunicó la entrega antes de QA"
    },
    {
      "name": "Camila, responsable de QA",
      "objective": "Demostrar integridad y regresiones",
      "constraint": "No tiene cobertura completa"
    },
    {
      "name": "Diana, ingeniería",
      "objective": "Corregir eventos duplicados",
      "constraint": "Solo una persona conoce la sincronización"
    },
    {
      "name": "Omar, soporte",
      "objective": "Disponer de recuperación documentada",
      "constraint": "No puede editar saldos del cliente por cuenta propia"
    }
  ],
  "information": {
    "knownAtStart": [
      "Doce sucursales piloto",
      "Faltantes y duplicados",
      "Fecha de diez días"
    ],
    "uncertainAtStart": [
      "Proporción de datos históricos erróneos",
      "Causa exacta de reintentos",
      "Impacto de cambios manuales",
      "Cobertura de permisos y regresión"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "delivery",
      "primary": true,
      "competingInterests": "Presión comercial y calidad del inventario",
      "tradeoffs": "Triage, aceptación o comunicación temprana",
      "delayedRisk": "Promesas repercuten tras reconciliación"
    },
    {
      "nodeId": "defects",
      "primary": true,
      "competingInterests": "Severidad real frente a conteos agregados de tickets",
      "tradeoffs": "Reproducción o clasificación",
      "delayedRisk": "Sin datos no hay atribución"
    },
    {
      "nodeId": "criteria",
      "primary": true,
      "competingInterests": "Aceptación contractual frente a entrega aparente",
      "tradeoffs": "Acuerdo formal o alcance parcial",
      "delayedRisk": "Aceptación requiere responsable"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Imagen comercial frente a defectos de stock",
      "tradeoffs": "Rectificar o aislar demostración",
      "delayedRisk": "Consecuencia reputacional"
    },
    {
      "nodeId": "data-review",
      "primary": true,
      "competingInterests": "Origen histórico frente a reintentos de red",
      "tradeoffs": "Linaje o muestreo",
      "delayedRisk": "Salidas no conciliadas"
    },
    {
      "nodeId": "resources",
      "primary": false,
      "competingInterests": "Especialista único y carga de QA",
      "tradeoffs": "Pairing o concentración de esfuerzo",
      "delayedRisk": "Dependencia técnica"
    },
    {
      "nodeId": "scope",
      "primary": true,
      "competingInterests": "Valor parcial frente a integridad y control",
      "tradeoffs": "Exclusiones o nueva muestra",
      "delayedRisk": "No reemplazar fuente de verdad"
    },
    {
      "nodeId": "risk-review",
      "primary": true,
      "competingInterests": "Acceso e idempotencia frente a plazos",
      "tradeoffs": "Pruebas negativas o modo lectura",
      "delayedRisk": "Sin gates no hay activación"
    },
    {
      "nodeId": "contract",
      "primary": true,
      "competingInterests": "Compromisos versus criterios verificables",
      "tradeoffs": "Aceptación por fases o calendario condicional",
      "delayedRisk": "Aprobación no implícita"
    },
    {
      "nodeId": "plan",
      "primary": true,
      "competingInterests": "Escrituras confiables, costes y tiempos",
      "tradeoffs": "Corrección raíz, sólo lectura o piloto ampliado",
      "delayedRisk": "Tradeoffs económicos y de evidencia"
    },
    {
      "nodeId": "incident",
      "primary": true,
      "competingInterests": "Ordenes urgentes vs trazabilidad",
      "tradeoffs": "Cuarentena o excepción autorizada",
      "delayedRisk": "Ninguna opción permite borrar historial"
    },
    {
      "nodeId": "reconciliation",
      "primary": true,
      "competingInterests": "Recuperar confianza vs reconocer defectos",
      "tradeoffs": "Reprobar o informe acotado",
      "delayedRisk": "Resultado simulado no certifica calidad"
    },
    {
      "nodeId": "handoff",
      "primary": true,
      "competingInterests": "Documentar lo ejecutado y lo pendiente",
      "tradeoffs": "Evidencia o piloto restringido",
      "delayedRisk": "Firma y QA no son automáticas"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "quality-end",
      "outcome": "Dossier completo de aceptación pendiente",
      "review": "Comprobar reproducción, reversión, permisos y aprobación de propietarios"
    },
    {
      "nodeId": "limited-end",
      "outcome": "Valor parcial sin escribir inventario no verificado",
      "review": "Exigir pruebas críticas y autorización antes de ampliar"
    }
  ],
  "humanReview": {
    "artifact": "Acta de entrega: defectos reproducidos, aceptación, revisiones de integridad, RACI, pruebas, excepciones y plan de reversión",
    "questions": [
      "¿Qué defecto debía impedir cualquier escritura?",
      "¿Qué concesión con el cliente no equivale a aprobación?",
      "¿Cómo cambió el plan cuando apareció una corrección sin fuente?",
      "¿Qué pruebas y autorizaciones faltan antes de desplegar?"
    ],
    "limitations": "Escenario ficticio: no entrega sistemas reales ni concede competencias, acreditaciones o garantías de seguridad."
  }
};
