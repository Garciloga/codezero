/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_05_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 5,
  "stageId": "diagnose",
  "title": "Hipótesis alternativas",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Responsable de calidad y proyectos",
    "competencyKeys": [
      "diagnosis",
      "data",
      "planning",
      "communication",
      "collaboration"
    ]
  },
  "company": {
    "name": "Bruma Energía",
    "sector": "Distribución de equipamiento solar (ficticia)",
    "fictional": true,
    "operatingConstraints": [
      "Devoluciones duplicadas",
      "Evidencia incompleta en humedad y lotes",
      "Contrato en disputa con proveedor",
      "Recursos limitados para pruebas"
    ]
  },
  "context": "Las devoluciones de un producto crecen simultáneamente con cambios de clima, lote y proceso de reportes. Cada actor privilegia una causa que beneficia su posición.",
  "problem": "Construir hipótesis causales alternativas y pruebas que puedan refutarlas, evitando convertir correlaciones, quejas o suposiciones comerciales en culpabilidad.",
  "actors": [
    {
      "name": "Sofía, responsable Comercial",
      "objective": "Recuperar clientes sin anunciar incertidumbre excesiva",
      "constraint": "Compromisos de renovación próximos"
    },
    {
      "name": "Emilio, jefe de Taller",
      "objective": "Proteger prácticas de instalación y seguridad",
      "constraint": "Fotos y registros incompletos"
    },
    {
      "name": "Rita, representante del proveedor",
      "objective": "Evitar sustitución masiva sin evidencia",
      "constraint": "Ensayos internos no incluyen todas las condiciones locales"
    },
    {
      "name": "Valeria, responsable de Legal",
      "objective": "Evitar atribuciones infundadas",
      "constraint": "El contrato impone reglas de reclamación"
    },
    {
      "name": "Hugo, analista de datos",
      "objective": "Corregir sesgos de reporte",
      "constraint": "La serie histórica mezcla sistemas"
    }
  ],
  "information": {
    "knownAtStart": [
      "Devoluciones al doble",
      "Cambio de lote y formulario en el mismo trimestre",
      "Reclamo cruzado de Comercial y Taller"
    ],
    "uncertainAtStart": [
      "Contribución de humedad",
      "Sesgo de denuncia por formulario nuevo",
      "Defecto de lote contra error de instalación",
      "Representatividad de testimonios"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "alert",
      "primary": true,
      "competingInterests": "Responder a Dirección vs comprender causas",
      "tradeoffs": "Datos, voces o acusación anticipada",
      "delayedRisk": "Acusación afecta revisión contractual"
    },
    {
      "nodeId": "telemetry",
      "primary": true,
      "competingInterests": "Hallazgo de correlaciones vs comparación justa",
      "tradeoffs": "Cohortes multivariable o ensayo proveedor",
      "delayedRisk": "Confundir lluvia con lote"
    },
    {
      "nodeId": "interviews",
      "primary": false,
      "competingInterests": "Protección del equipo vs experiencias del cliente",
      "tradeoffs": "Observación o muestreo neutral",
      "delayedRisk": "Conclusiones por testimonios aislados"
    },
    {
      "nodeId": "early-claim",
      "primary": true,
      "competingInterests": "Responsabilidad aparente vs integridad de la evidencia",
      "tradeoffs": "Rectificación o disputa",
      "delayedRisk": "Daño reputacional diferido al aparecer fallo"
    },
    {
      "nodeId": "contradictions",
      "primary": true,
      "competingInterests": "Necesidad de una narrativa simple vs pluralidad causal",
      "tradeoffs": "Tres hipótesis o hipótesis focal con refutación",
      "delayedRisk": "Sobreajuste a casos llamativos"
    },
    {
      "nodeId": "dependencies",
      "primary": false,
      "competingInterests": "Evidencia de proveedor vs pruebas independientes",
      "tradeoffs": "Revisión conjunta o test local",
      "delayedRisk": "Sesgo por intereses contractuales"
    },
    {
      "nodeId": "council",
      "primary": true,
      "competingInterests": "Prioridades de ventas, taller y proveedor",
      "tradeoffs": "Triangulación o foco regional",
      "delayedRisk": "No convertir consenso en prueba"
    },
    {
      "nodeId": "experiment",
      "primary": true,
      "competingInterests": "Rapidez operativa vs validez externa",
      "tradeoffs": "Prueba ciega o prueba de campo",
      "delayedRisk": "Muestra pequeña no decide toda región"
    },
    {
      "nodeId": "intervention",
      "primary": true,
      "competingInterests": "Coste, riesgo y confianza en incertidumbre",
      "tradeoffs": "Reemplazo, capacitación o inspección",
      "delayedRisk": "Costes y nuevos hallazgos diferidos"
    },
    {
      "nodeId": "challenge",
      "primary": true,
      "competingInterests": "Plan consistente vs anomalías nuevas",
      "tradeoffs": "Actualizar hipótesis o mantener plan con stop-rule",
      "delayedRisk": "Intervención se debe revisar ante evidencia"
    },
    {
      "nodeId": "review",
      "primary": true,
      "competingInterests": "Recomendación ejecutiva vs límites estadísticos",
      "tradeoffs": "Portafolio de hipótesis o decisión condicionada",
      "delayedRisk": "Cierre sin atribución definitiva"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "evidence-end",
      "outcome": "Hipótesis contrastables sin adjudicar culpables",
      "review": "Examinar selección de muestra, contraejemplos y costes"
    },
    {
      "nodeId": "tradeoff-end",
      "outcome": "Acción reversible con incertidumbre explícita",
      "review": "Revisar regla de suspensión y prueba independiente"
    }
  ],
  "humanReview": {
    "artifact": "Cuaderno de hipótesis: árbol causal tentativo, señales contradictorias, intervención, umbrales y plan de refutación",
    "questions": [
      "¿Qué dato haría abandonar tu hipótesis favorita?",
      "¿Qué intervención fue reversible y cuáles efectos diferidos aceptaste?",
      "¿Cómo influyeron intereses de actores en tus conclusiones?",
      "¿Qué evidencia hace falta antes de atribuir responsabilidades?"
    ],
    "limitations": "Ejercicio ficticio que no define responsables reales ni puntúa habilidades automáticamente."
  }
};
