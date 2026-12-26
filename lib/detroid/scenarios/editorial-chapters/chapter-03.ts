/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_03_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 3,
  "stageId": "understand",
  "title": "Contrastar información",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "customer_success",
    "title": "Analista de operaciones de cliente (trayectoria Customer Success)",
    "competencyKeys": [
      "data",
      "diagnosis",
      "communication",
      "documentation",
      "planning"
    ]
  },
  "company": {
    "name": "Puerto Nexo",
    "sector": "Logística ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Tableros con denominadores distintos",
      "Plazo ejecutivo corto",
      "Presupuesto para una intervención focal",
      "Variación climática que confunde el resultado"
    ]
  },
  "context": "La organización promete puntualidad contractual mientras emplea métricas inconsistentes y relatos de turnos con sesgos diferentes.",
  "problem": "Separar error de medición, causas operativas y efecto de una intervención sin atribuir de forma espuria una mejora.",
  "actors": [
    {
      "name": "Inés, directora de operaciones",
      "objective": "Reducir retrasos",
      "constraint": "No puede detener la red"
    },
    {
      "name": "Tomás, controller financiero",
      "objective": "Controlar gasto y demostrar beneficio",
      "constraint": "Solo autoriza una intervención"
    },
    {
      "name": "Ariadna, comercial",
      "objective": "Defender la relación con el cliente",
      "constraint": "Necesita informe el lunes"
    },
    {
      "name": "Joel, supervisor nocturno",
      "objective": "Corregir despachos tardíos",
      "constraint": "Su experiencia cubre una parte de la operación"
    }
  ],
  "information": {
    "knownAtStart": [
      "Dos métricas incompatibles",
      "Reclamo contractual",
      "Fecha de informe"
    ],
    "uncertainAtStart": [
      "Denominadores y cortes temporales",
      "Desviación real atribuible a turnos",
      "Sesgo de muestra",
      "Impacto de clima y cierres"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "signal",
      "primary": true,
      "competingInterests": "Presión por respuesta frente a fiabilidad",
      "tradeoffs": "Registros, entrevistas o informe prematuro",
      "delayedRisk": "Una afirmación temprana falla en auditoría"
    },
    {
      "nodeId": "logs",
      "primary": true,
      "competingInterests": "Definición contractual frente a simple indicador",
      "tradeoffs": "Muestrear o acordar criterio con áreas",
      "delayedRisk": "Una exclusión puede alterar aparente desempeño"
    },
    {
      "nodeId": "field",
      "primary": false,
      "competingInterests": "Experiencias de turnos diferentes",
      "tradeoffs": "Contrastar muestra o negociar registros",
      "delayedRisk": "Testimonios no representativos"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Proteger mensaje comercial y transparencia",
      "tradeoffs": "Rectificar o sostener comunicado con reservas",
      "delayedRisk": "Reputación comprometida en auditoría"
    },
    {
      "nodeId": "sample",
      "primary": false,
      "competingInterests": "Precisión y tiempo de decisión",
      "tradeoffs": "Segmentación cuantitativa o hipótesis y nueva medición",
      "delayedRisk": "No confundir correlación con causa"
    },
    {
      "nodeId": "stakeholders",
      "primary": true,
      "competingInterests": "Métricas de Operaciones, Comercial y Finanzas",
      "tradeoffs": "Criterio común o pluralidad temporal",
      "delayedRisk": "Seguimiento sin denominador común"
    },
    {
      "nodeId": "tradeoff",
      "primary": true,
      "competingInterests": "Optimización de rutas y habilidades supervisión",
      "tradeoffs": "Experimento acotado, capacitación o despliegue conjunto",
      "delayedRisk": "Intervención combinada impide atribución"
    },
    {
      "nodeId": "disruption",
      "primary": true,
      "competingInterests": "Visibilidad del resultado frente a contexto climático",
      "tradeoffs": "Ajustar muestra o mantener titular agregado",
      "delayedRisk": "Explicación causal exagerada"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Transparencia metodológica frente a brevedad ejecutiva",
      "tradeoffs": "Trazabilidad completa o informe condicionado",
      "delayedRisk": "La evidencia insuficiente no desaparece al cerrar"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "traceable-end",
      "outcome": "Explicación provisional con límites explícitos",
      "review": "Auditar intervalos, contraejemplos y denominadores"
    },
    {
      "nodeId": "provisional-end",
      "outcome": "Decisión ejecutiva de información incompleta",
      "review": "Solicitar plan medible para resolver hipótesis rivales"
    }
  ],
  "humanReview": {
    "artifact": "Nota de análisis: definiciones de KPI, hipótesis rivales, muestreo, intervención, confusores y revisión",
    "questions": [
      "¿Qué parte del cambio observado es atribuible a intervención?",
      "¿Qué datos y exclusiones habrían alterado tu decisión?",
      "¿Qué supuesto comprobarías en un segundo caso?",
      "¿Cómo evitarías comunicar una causalidad no demostrada?"
    ],
    "limitations": "No inferir rendimiento profesional, causa real, promoción ni acreditación de métricas simuladas."
  }
};
