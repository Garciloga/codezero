import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_03: Scenario = {
  "id": "detroid-ch03-evidence",
  "version": 1,
  "start": "signal",
  "initial": {
    "trust": 50,
    "capacity": 65,
    "budget": 70,
    "risk": 25,
    "evidence": 20
  },
  "nodes": [
    {
      "id": "signal",
      "title": "Puerto Nexo (operador logístico ficticio) reporta una caída del cumplimiento de entregas. Un tablero muestra 71%, otro 88%. Dirección exige una causa antes del lunes.",
      "choices": [
        {
          "id": "logs",
          "label": "Auditar cortes, definiciones y exclusiones de ambos tableros; consume parte del plazo",
          "next": "logs",
          "delta": {
            "capacity": -7,
            "evidence": 12
          }
        },
        {
          "id": "drivers",
          "label": "Escuchar a repartidores y coordinadores de turno; aporta contexto pero no una muestra representativa",
          "next": "field",
          "delta": {
            "capacity": -6,
            "trust": 4,
            "evidence": 5
          }
        },
        {
          "id": "patch",
          "label": "Priorizar el tablero favorable para comunicar tranquilidad y corregir datos después",
          "next": "premature",
          "delta": {
            "trust": 6,
            "risk": 10
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": -14,
                "risk": 7
              }
            }
          ]
        }
      ]
    },
    {
      "id": "logs",
      "title": "El indicador alto excluye pedidos reprogramados. El bajo incluye fallas por cierres de vías; aún no hay criterio de exclusión aprobado.",
      "choices": [
        {
          "id": "cohorts",
          "label": "Recalcular por rutas, ventanas y pedidos reprogramados; sacrifica velocidad de entrega del informe",
          "next": "sample",
          "delta": {
            "capacity": -9,
            "evidence": 16,
            "risk": -6
          }
        },
        {
          "id": "consult",
          "label": "Pedir a Legal y Operaciones el criterio contractual antes de filtrar",
          "next": "stakeholders",
          "delta": {
            "capacity": -5,
            "trust": 3,
            "evidence": 8
          }
        }
      ]
    },
    {
      "id": "field",
      "title": "El turno nocturno denuncia despachos tardíos, mientras el diurno atribuye desvíos a cierres viales. Los testimonios son útiles, pero sesgados.",
      "choices": [
        {
          "id": "crosscheck",
          "label": "Muestrear órdenes de ambos turnos y verificar marcas de tiempo",
          "next": "sample",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "risk": -3
          }
        },
        {
          "id": "workshop",
          "label": "Reunir responsables para resolver definiciones y conseguir registros adicionales",
          "next": "stakeholders",
          "delta": {
            "capacity": -5,
            "trust": 5,
            "evidence": 5
          }
        }
      ]
    },
    {
      "id": "premature",
      "title": "Comercial anuncia que la operación va bien. Un cliente estratégico pregunta por los pedidos omitidos en el tablero optimista.",
      "choices": [
        {
          "id": "retract",
          "label": "Corregir públicamente el criterio y rehacer el resumen; se deteriora la confianza a corto plazo",
          "next": "stakeholders",
          "delta": {
            "trust": -5,
            "evidence": 7,
            "risk": -5
          }
        },
        {
          "id": "caveat",
          "label": "Entregar el tablero con advertencias y reabrir el alcance cuando termine el trimestre",
          "next": "stakeholders",
          "delta": {
            "budget": 4,
            "trust": -4,
            "risk": 8
          }
        }
      ]
    },
    {
      "id": "sample",
      "title": "El muestreo identifica un sesgo de selección y un retraso real en dos rutas. No sabes todavía cuánto explica cada causa.",
      "choices": [
        {
          "id": "weight",
          "label": "Construir intervalos descriptivos por cohortes con supuestos explícitos",
          "next": "stakeholders",
          "delta": {
            "capacity": -6,
            "evidence": 12,
            "risk": -3
          }
        },
        {
          "id": "qualitative",
          "label": "Presentar el hallazgo como hipótesis y pedir medición adicional",
          "next": "stakeholders",
          "delta": {
            "capacity": -2,
            "trust": 3,
            "evidence": 5
          }
        }
      ]
    },
    {
      "id": "stakeholders",
      "title": "Operaciones quiere personal adicional, Finanzas pide contención de costes y Comercial necesita explicar la variación al cliente.",
      "choices": [
        {
          "id": "shared",
          "label": "Definir una métrica provisional común y responsables de cada hipótesis antes de actuar",
          "next": "tradeoff",
          "delta": {
            "trust": 6,
            "capacity": -6,
            "evidence": 7,
            "risk": -4
          }
        },
        {
          "id": "local",
          "label": "Permitir que cada área conserve su indicador y pactar una revisión posterior",
          "next": "tradeoff",
          "delta": {
            "capacity": 3,
            "budget": 3,
            "risk": 7
          }
        }
      ]
    },
    {
      "id": "tradeoff",
      "title": "Solo existe presupuesto para optimizar dos rutas o capacitar a supervisores. Una intervención general sería más visible, pero difícil de atribuir.",
      "choices": [
        {
          "id": "routes",
          "label": "Hacer experimento acotado de rutas con grupo de comparación",
          "next": "disruption",
          "delta": {
            "budget": -13,
            "capacity": -7,
            "evidence": 4
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "evidence": 14,
                "risk": -4
              }
            }
          ]
        },
        {
          "id": "training",
          "label": "Capacitar supervisores con medición previa/posterior, aceptando contaminación entre equipos",
          "next": "disruption",
          "delta": {
            "budget": -10,
            "trust": 5,
            "capacity": -5
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "evidence": 9,
                "trust": 2
              }
            }
          ]
        },
        {
          "id": "both",
          "label": "Desplegar ambos cambios en toda la red y medir solo el resultado agregado",
          "next": "disruption",
          "delta": {
            "budget": -22,
            "trust": 5,
            "risk": 8
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "risk": 8,
                "evidence": -3
              }
            }
          ]
        }
      ]
    },
    {
      "id": "disruption",
      "title": "Una tormenta modifica la mezcla de rutas durante la intervención. El indicador mejora, pero ya no puedes atribuir todo el cambio a tu propuesta.",
      "choices": [
        {
          "id": "adjust",
          "label": "Separar las rutas afectadas, conservar trazabilidad y reconocer la limitación causal",
          "next": "audit",
          "delta": {
            "capacity": -5,
            "evidence": 8,
            "trust": 4
          }
        },
        {
          "id": "headline",
          "label": "Informar de la mejora agregada con cautelas metodológicas al pie",
          "next": "audit",
          "delta": {
            "trust": 2,
            "risk": 7
          }
        }
      ]
    },
    {
      "id": "audit",
      "title": "Auditoría solicita distinguir hechos, hipótesis, sesgos y costes. Debes decidir qué soporte entregar a Dirección.",
      "choices": [
        {
          "id": "trace",
          "label": "Entregar metodología, denominadores, contraejemplos y plan de nueva medición",
          "next": "traceable-end",
          "delta": {
            "evidence": 10,
            "capacity": -4,
            "trust": 5
          }
        },
        {
          "id": "summary",
          "label": "Enviar decisión ejecutiva provisional con métricas limitadas y riesgos abiertos",
          "next": "provisional-end",
          "delta": {
            "capacity": 3,
            "trust": -2,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "traceable-end",
      "title": "Cierre con inferencia limitada: la intervención es plausible, no prueba causal concluyente. Solicita revisión metodológica y próxima muestra.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "provisional-end",
      "title": "Cierre ejecutivo provisional: no se resolvió la atribución completa. Explica incertidumbre y controles pendientes, sin inventar certeza.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Editor-only; never serialize into a learner response. */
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
