import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_04: Scenario = {
  "id": "detroid-ch04-root-causes",
  "version": 1,
  "start": "alarm",
  "initial": {
    "trust": 48,
    "capacity": 50,
    "budget": 75,
    "risk": 32,
    "evidence": 12
  },
  "nodes": [
    {
      "id": "alarm",
      "title": "Lumen Salud (proveedor ficticio de servicios administrativos) acumula 340 solicitudes sin resolver. Dirección pide reducir la cola a la mitad; un gerente culpa al equipo remoto.",
      "choices": [
        {
          "id": "map",
          "label": "Mapear el flujo, edades y tipos de caso antes de atribuir responsabilidad",
          "next": "flow",
          "delta": {
            "capacity": -7,
            "evidence": 14,
            "risk": -4
          }
        },
        {
          "id": "people",
          "label": "Entrevistar agentes y supervisores; cuesta tiempo y podría destapar incentivos contradictorios",
          "next": "interviews",
          "delta": {
            "capacity": -6,
            "trust": 5,
            "evidence": 7
          }
        },
        {
          "id": "surge",
          "label": "Exigir horas extra durante dos semanas para reducir la cola sin modificar procesos",
          "next": "quick-fix",
          "delta": {
            "capacity": 8,
            "trust": -7,
            "risk": 10
          },
          "later": [
            {
              "at": "setback",
              "delta": {
                "capacity": -19,
                "trust": -9,
                "risk": 11
              }
            }
          ]
        }
      ]
    },
    {
      "id": "flow",
      "title": "El 60% de los tickets reingresa tras una validación manual; otros esperan autorizaciones externas. La cola total mezcla severidades.",
      "choices": [
        {
          "id": "classify",
          "label": "Separar antigüedad, severidad y reingresos y verificar el cuello de botella",
          "next": "capacity",
          "delta": {
            "evidence": 14,
            "capacity": -7,
            "risk": -5
          }
        },
        {
          "id": "policy",
          "label": "Revisar primero la política de autorizaciones antes de reasignar personas",
          "next": "policy",
          "delta": {
            "evidence": 8,
            "capacity": -5
          }
        }
      ]
    },
    {
      "id": "interviews",
      "title": "Los agentes reciben bonificaciones por tickets cerrados; Calidad reabre casos incompletos. Nadie controla el número real de transferencias.",
      "choices": [
        {
          "id": "observe",
          "label": "Observar casos reabiertos y revisar muestras sin culpar a personas",
          "next": "capacity",
          "delta": {
            "capacity": -7,
            "evidence": 13,
            "trust": 4
          }
        },
        {
          "id": "escalate",
          "label": "Pedir a Calidad y Finanzas que aclaren objetivos de cierre; la negociación será incómoda",
          "next": "policy",
          "delta": {
            "trust": 2,
            "evidence": 6,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "quick-fix",
      "title": "La cola baja los primeros días, pero Calidad reporta crecimiento de reaperturas. La plantilla pide límites de horas extra.",
      "choices": [
        {
          "id": "measure",
          "label": "Reconocer el síntoma enmascarado y solicitar análisis de reaperturas",
          "next": "capacity",
          "delta": {
            "evidence": 8,
            "capacity": -5,
            "trust": 3
          }
        },
        {
          "id": "continue",
          "label": "Mantener intensidad mientras se diseña el cambio posterior",
          "next": "policy",
          "delta": {
            "capacity": 4,
            "trust": -4,
            "risk": 7
          }
        }
      ]
    },
    {
      "id": "capacity",
      "title": "Solo hay dos analistas expertos, pero concentran todos los permisos de validación; una reasignación puede crear errores nuevos.",
      "choices": [
        {
          "id": "cross-train",
          "label": "Proponer entrenamiento cruzado con control de calidad, reduciendo productividad inicial",
          "next": "root",
          "delta": {
            "budget": -8,
            "capacity": -8,
            "evidence": 6,
            "risk": -3
          }
        },
        {
          "id": "protect",
          "label": "Preservar expertos y rediseñar la ruta de escalado sin delegar autorizaciones",
          "next": "negotiation",
          "delta": {
            "capacity": 2,
            "risk": 4,
            "trust": 2
          }
        }
      ]
    },
    {
      "id": "policy",
      "title": "La aprobación exige dos firmas para todos los casos, incluidos los de bajo riesgo. Legal teme flexibilizarla y Finanzas teme crecer nómina.",
      "choices": [
        {
          "id": "segregate",
          "label": "Definir excepciones acotadas por riesgo y proponer auditoría semanal",
          "next": "root",
          "delta": {
            "capacity": -5,
            "evidence": 10,
            "risk": -5
          }
        },
        {
          "id": "uniform",
          "label": "Mantener la política uniforme y solicitar capacidad adicional con justificación de carga",
          "next": "negotiation",
          "delta": {
            "budget": -10,
            "trust": 3,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "root",
      "title": "Los hechos apuntan a causas combinadas: incentivos de cierre, validación indiscriminada y dependencia de expertos. Debes formular un diagnóstico falsable.",
      "choices": [
        {
          "id": "hypotheses",
          "label": "Documentar hipótesis rivales, métricas de reapertura y una prueba escalonada",
          "next": "negotiation",
          "delta": {
            "evidence": 13,
            "capacity": -5,
            "risk": -5
          }
        },
        {
          "id": "single",
          "label": "Priorizar el cuello de validación como explicación principal y registrar las causas no comprobadas",
          "next": "negotiation",
          "delta": {
            "evidence": 4,
            "capacity": 2,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "negotiation",
      "title": "Finanzas ofrece presupuesto limitado; Calidad exige mantener seguridad y Operaciones necesita reducir tiempos. No puedes maximizar los tres objetivos de inmediato.",
      "choices": [
        {
          "id": "staged",
          "label": "Pilotar doble flujo por riesgo con control de reapertura y revisión formal de Legal",
          "next": "setback",
          "delta": {
            "budget": -14,
            "capacity": -9,
            "trust": 5,
            "risk": -3
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "evidence": 12,
                "trust": 4
              }
            }
          ]
        },
        {
          "id": "staff",
          "label": "Contratar refuerzo temporal para estabilizar cola sin cambiar política aún",
          "next": "setback",
          "delta": {
            "budget": -21,
            "capacity": 13,
            "trust": 3,
            "risk": 4
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "budget": -5,
                "risk": 3
              }
            }
          ]
        },
        {
          "id": "rules",
          "label": "Modificar primero los incentivos de cierre y observar efectos antes de tocar aprobaciones",
          "next": "setback",
          "delta": {
            "budget": -4,
            "trust": -3,
            "evidence": 5,
            "risk": 4
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "evidence": 8,
                "capacity": -4
              }
            }
          ]
        }
      ]
    },
    {
      "id": "setback",
      "title": "Un lote urgente llega con documentos incompletos y dispara reaperturas. La intervención escogida no elimina los riesgos residuales.",
      "choices": [
        {
          "id": "contain",
          "label": "Separar casos críticos, registrar excepciones y fijar responsables de corrección",
          "next": "audit",
          "delta": {
            "capacity": -8,
            "trust": 5,
            "risk": -8
          }
        },
        {
          "id": "volume",
          "label": "Sostener volumen operativo y revisar las excepciones al final de la semana",
          "next": "audit",
          "delta": {
            "capacity": 4,
            "trust": -3,
            "risk": 9
          }
        }
      ]
    },
    {
      "id": "audit",
      "title": "Una revisión interna pregunta si bajó la cola por mejores soluciones o solo por cierres rápidos. Debes decidir cómo medir el cambio.",
      "choices": [
        {
          "id": "cohort",
          "label": "Comparar cohortes por tipo, reapertura y tiempo hasta resolución real, con revisión de Calidad",
          "next": "verified-end",
          "delta": {
            "evidence": 12,
            "capacity": -6,
            "trust": 5
          }
        },
        {
          "id": "speed",
          "label": "Presentar velocidad y backlog con advertencias sobre reingresos pendientes",
          "next": "open-end",
          "delta": {
            "capacity": 3,
            "trust": -2,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "verified-end",
      "title": "Cierre diagnóstico provisional: rutas operativas y riesgos documentados; falta comprobar sostenibilidad y validez externa con revisión humana.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "open-end",
      "title": "Cierre de capacidad parcial: la cola aparente puede reducirse sin resolver reaperturas. Define un nuevo ciclo de medición y los controles omitidos.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Editor-only; never serialize into a learner response. */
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
