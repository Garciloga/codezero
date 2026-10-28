// Generated authoring definitions. Server/reviewer use only; never learner props.
import type {ChapterRubricDefinition} from './chapter-rubric-types.ts';
export const CHAPTER_RUBRICS:readonly ChapterRubricDefinition[] = [
  {
    "chapter": 2,
    "title": "Preguntar antes de actuar",
    "activityKey": "detroid-ch02-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch02-discovery",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch02-discovery",
      "rubricVersion": "detroid-ch2-observations-v2",
      "links": [
        {
          "nodeId": "handoff",
          "criterionKey": "ch2-handoff",
          "competencies": [
            "diagnosis",
            "communication",
            "data"
          ]
        },
        {
          "nodeId": "operations",
          "criterionKey": "ch2-operations",
          "competencies": [
            "diagnosis",
            "communication",
            "data"
          ]
        },
        {
          "nodeId": "records",
          "criterionKey": "ch2-records",
          "competencies": [
            "diagnosis",
            "communication",
            "data"
          ]
        },
        {
          "nodeId": "early-pledge",
          "criterionKey": "ch2-early-pledge",
          "competencies": [
            "diagnosis",
            "communication",
            "data"
          ]
        },
        {
          "nodeId": "sponsorship",
          "criterionKey": "ch2-sponsorship",
          "competencies": [
            "diagnosis",
            "communication",
            "data"
          ]
        },
        {
          "nodeId": "proposal",
          "criterionKey": "ch2-proposal",
          "competencies": [
            "diagnosis",
            "communication",
            "data"
          ]
        },
        {
          "nodeId": "incident",
          "criterionKey": "ch2-incident",
          "competencies": [
            "diagnosis",
            "communication",
            "data"
          ]
        },
        {
          "nodeId": "verification",
          "criterionKey": "ch2-verification",
          "competencies": [
            "diagnosis",
            "communication",
            "data"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "handoff",
        "criterionKey": "ch2-handoff",
        "criterion": "Rapidez comercial frente a comprensión de la necesidad",
        "evidenceToReview": [
          "Entrevistar, revisar datos o comunicar una fecha",
          "Una promesa puede comprometer capacidad y confianza"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "operations",
        "criterionKey": "ch2-operations",
        "criterion": "Planta frente a Finanzas",
        "evidenceToReview": [
          "Observación de turno frente a estimación financiera",
          "Una entrevista no confirma causalidad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "records",
        "criterionKey": "ch2-records",
        "criterion": "Precisión de cohortes frente al tiempo de decisión",
        "evidenceToReview": [
          "Muestreo segmentado o piloto con hipótesis incompleta",
          "Datos mezclados conducen a conclusiones frágiles"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "early-pledge",
        "criterionKey": "ch2-early-pledge",
        "criterion": "Proteger reputación personal frente a corregir compromiso",
        "evidenceToReview": [
          "Rectificación o mantener fecha",
          "La promesa inicial origina perjuicio posterior en el incidente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "sponsorship",
        "criterionKey": "ch2-sponsorship",
        "criterion": "Objetivo financiero frente a continuidad operacional",
        "evidenceToReview": [
          "Alineación multiactor o velocidad de patrocinio",
          "Expectativas no resueltas llegan al cierre"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "proposal",
        "criterionKey": "ch2-proposal",
        "criterion": "Cobertura, costes y riesgo operativo",
        "evidenceToReview": [
          "Piloto acotado, despliegue amplio o aplazamiento",
          "Piloto genera evidencia diferida; despliegue amplio genera presión en incidente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "incident",
        "criterionKey": "ch2-incident",
        "criterion": "Continuidad del negocio frente a contención",
        "evidenceToReview": [
          "Detener área o continuar con exposición asumida",
          "Las limitaciones aceptadas afectan la verificación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "verification",
        "criterionKey": "ch2-verification",
        "criterion": "Narrativa comercial frente a precisión y transparencia",
        "evidenceToReview": [
          "Comparación verificable o resumen con reservas",
          "No cerrar como éxito una renovación no aprobada"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "verification",
        "choice": "measured"
      },
      {
        "node": "verification",
        "choice": "headline"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "004b329c724f82cbb83fb3b966a955678c8c0f54cc57df540a76b6f5fe52c40f"
  },
  {
    "chapter": 3,
    "title": "Contrastar información",
    "activityKey": "detroid-ch03-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch03-evidence",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch03-evidence",
      "rubricVersion": "detroid-ch3-observations-v2",
      "links": [
        {
          "nodeId": "signal",
          "criterionKey": "ch3-signal",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "logs",
          "criterionKey": "ch3-logs",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "field",
          "criterionKey": "ch3-field",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "premature",
          "criterionKey": "ch3-premature",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "sample",
          "criterionKey": "ch3-sample",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "stakeholders",
          "criterionKey": "ch3-stakeholders",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "tradeoff",
          "criterionKey": "ch3-tradeoff",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "disruption",
          "criterionKey": "ch3-disruption",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "audit",
          "criterionKey": "ch3-audit",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "signal",
        "criterionKey": "ch3-signal",
        "criterion": "Presión por respuesta frente a fiabilidad",
        "evidenceToReview": [
          "Registros, entrevistas o informe prematuro",
          "Una afirmación temprana falla en auditoría"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "logs",
        "criterionKey": "ch3-logs",
        "criterion": "Definición contractual frente a simple indicador",
        "evidenceToReview": [
          "Muestrear o acordar criterio con áreas",
          "Una exclusión puede alterar aparente desempeño"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "field",
        "criterionKey": "ch3-field",
        "criterion": "Experiencias de turnos diferentes",
        "evidenceToReview": [
          "Contrastar muestra o negociar registros",
          "Testimonios no representativos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "premature",
        "criterionKey": "ch3-premature",
        "criterion": "Proteger mensaje comercial y transparencia",
        "evidenceToReview": [
          "Rectificar o sostener comunicado con reservas",
          "Reputación comprometida en auditoría"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "sample",
        "criterionKey": "ch3-sample",
        "criterion": "Precisión y tiempo de decisión",
        "evidenceToReview": [
          "Segmentación cuantitativa o hipótesis y nueva medición",
          "No confundir correlación con causa"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "stakeholders",
        "criterionKey": "ch3-stakeholders",
        "criterion": "Métricas de Operaciones, Comercial y Finanzas",
        "evidenceToReview": [
          "Criterio común o pluralidad temporal",
          "Seguimiento sin denominador común"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "tradeoff",
        "criterionKey": "ch3-tradeoff",
        "criterion": "Optimización de rutas y habilidades supervisión",
        "evidenceToReview": [
          "Experimento acotado, capacitación o despliegue conjunto",
          "Intervención combinada impide atribución"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "disruption",
        "criterionKey": "ch3-disruption",
        "criterion": "Visibilidad del resultado frente a contexto climático",
        "evidenceToReview": [
          "Ajustar muestra o mantener titular agregado",
          "Explicación causal exagerada"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "audit",
        "criterionKey": "ch3-audit",
        "criterion": "Transparencia metodológica frente a brevedad ejecutiva",
        "evidenceToReview": [
          "Trazabilidad completa o informe condicionado",
          "La evidencia insuficiente no desaparece al cerrar"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "audit",
        "choice": "trace"
      },
      {
        "node": "audit",
        "choice": "summary"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "4084e06a2159e331607988ddb6dbf12f507911bf0abcd8c8f660c79efeeba058"
  },
  {
    "chapter": 4,
    "title": "Síntomas y causas",
    "activityKey": "detroid-ch04-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch04-root-causes",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch04-root-causes",
      "rubricVersion": "detroid-ch4-observations-v2",
      "links": [
        {
          "nodeId": "alarm",
          "criterionKey": "ch4-alarm",
          "competencies": [
            "diagnosis",
            "planning",
            "data"
          ]
        },
        {
          "nodeId": "flow",
          "criterionKey": "ch4-flow",
          "competencies": [
            "diagnosis",
            "planning",
            "data"
          ]
        },
        {
          "nodeId": "interviews",
          "criterionKey": "ch4-interviews",
          "competencies": [
            "diagnosis",
            "planning",
            "data"
          ]
        },
        {
          "nodeId": "quick-fix",
          "criterionKey": "ch4-quick-fix",
          "competencies": [
            "diagnosis",
            "planning",
            "data"
          ]
        },
        {
          "nodeId": "capacity",
          "criterionKey": "ch4-capacity",
          "competencies": [
            "diagnosis",
            "planning",
            "data"
          ]
        },
        {
          "nodeId": "policy",
          "criterionKey": "ch4-policy",
          "competencies": [
            "diagnosis",
            "planning",
            "data"
          ]
        },
        {
          "nodeId": "root",
          "criterionKey": "ch4-root",
          "competencies": [
            "diagnosis",
            "planning",
            "data"
          ]
        },
        {
          "nodeId": "negotiation",
          "criterionKey": "ch4-negotiation",
          "competencies": [
            "diagnosis",
            "planning",
            "data"
          ]
        },
        {
          "nodeId": "setback",
          "criterionKey": "ch4-setback",
          "competencies": [
            "diagnosis",
            "planning",
            "data"
          ]
        },
        {
          "nodeId": "audit",
          "criterionKey": "ch4-audit",
          "competencies": [
            "diagnosis",
            "planning",
            "data"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "alarm",
        "criterionKey": "ch4-alarm",
        "criterion": "Expectativas directivas frente a diagnóstico justo",
        "evidenceToReview": [
          "Flujo, entrevistas o horas extra",
          "Capacidad artificial hoy se transforma en fatiga posterior"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "flow",
        "criterionKey": "ch4-flow",
        "criterion": "Volumen de cola frente a severidad y tiempos reales",
        "evidenceToReview": [
          "Clasificar casos o priorizar política",
          "Cambiar promedios sin entender composición"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "interviews",
        "criterionKey": "ch4-interviews",
        "criterion": "Agentes frente a Calidad",
        "evidenceToReview": [
          "Observación o escalamiento de incentivos",
          "Sesgos y clima laboral"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "quick-fix",
        "criterionKey": "ch4-quick-fix",
        "criterion": "Rendimiento visible frente a carga sostenible",
        "evidenceToReview": [
          "Reabrir diagnóstico o prolongar sobrecarga",
          "Causa de agotamiento reaparece en incidente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "capacity",
        "criterionKey": "ch4-capacity",
        "criterion": "Concentración de expertise frente a continuidad",
        "evidenceToReview": [
          "Formación cruzada o conservar permisos",
          "Delegación sin control crea nuevos errores"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "policy",
        "criterionKey": "ch4-policy",
        "criterion": "Seguridad y flexibilidad por riesgo",
        "evidenceToReview": [
          "Excepciones auditables o más personal",
          "Una norma uniforme cuesta capacidad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "root",
        "criterionKey": "ch4-root",
        "criterion": "Necesidad de causa única frente a multifactorial",
        "evidenceToReview": [
          "Hipótesis rivales o causa priorizada con límites",
          "Atribución falsa"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "negotiation",
        "criterionKey": "ch4-negotiation",
        "criterion": "Finanzas, Operaciones, Calidad y Legal",
        "evidenceToReview": [
          "Piloto, refuerzo o incentivos",
          "Coste y capacidad se revelan en auditoría"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "setback",
        "criterionKey": "ch4-setback",
        "criterion": "Contención de urgentes frente a volumen",
        "evidenceToReview": [
          "Clasificar incidentes o perseguir cifras",
          "Riesgos residuales de la intervención"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "audit",
        "criterionKey": "ch4-audit",
        "criterion": "Métrica de cierres frente a resolución real",
        "evidenceToReview": [
          "Cohortes y reaperturas o reporte con reservas",
          "Sin medición longitudinal no hay causalidad confirmada"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "audit",
        "choice": "cohort"
      },
      {
        "node": "audit",
        "choice": "speed"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "60639e9e3f66542b16be2856a64e337e1582144c451dfafefcfb84f23218ed5a"
  },
  {
    "chapter": 5,
    "title": "Hipótesis alternativas",
    "activityKey": "detroid-ch05-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch05-rival-hypotheses",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch05-rival-hypotheses",
      "rubricVersion": "detroid-ch5-observations-v2",
      "links": [
        {
          "nodeId": "alert",
          "criterionKey": "ch5-alert",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "telemetry",
          "criterionKey": "ch5-telemetry",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "interviews",
          "criterionKey": "ch5-interviews",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "early-claim",
          "criterionKey": "ch5-early-claim",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "contradictions",
          "criterionKey": "ch5-contradictions",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "dependencies",
          "criterionKey": "ch5-dependencies",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "council",
          "criterionKey": "ch5-council",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "experiment",
          "criterionKey": "ch5-experiment",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "intervention",
          "criterionKey": "ch5-intervention",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "challenge",
          "criterionKey": "ch5-challenge",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "review",
          "criterionKey": "ch5-review",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "alert",
        "criterionKey": "ch5-alert",
        "criterion": "Responder a Dirección vs comprender causas",
        "evidenceToReview": [
          "Datos, voces o acusación anticipada",
          "Acusación afecta revisión contractual"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "telemetry",
        "criterionKey": "ch5-telemetry",
        "criterion": "Hallazgo de correlaciones vs comparación justa",
        "evidenceToReview": [
          "Cohortes multivariable o ensayo proveedor",
          "Confundir lluvia con lote"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "interviews",
        "criterionKey": "ch5-interviews",
        "criterion": "Protección del equipo vs experiencias del cliente",
        "evidenceToReview": [
          "Observación o muestreo neutral",
          "Conclusiones por testimonios aislados"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "early-claim",
        "criterionKey": "ch5-early-claim",
        "criterion": "Responsabilidad aparente vs integridad de la evidencia",
        "evidenceToReview": [
          "Rectificación o disputa",
          "Daño reputacional diferido al aparecer fallo"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "contradictions",
        "criterionKey": "ch5-contradictions",
        "criterion": "Necesidad de una narrativa simple vs pluralidad causal",
        "evidenceToReview": [
          "Tres hipótesis o hipótesis focal con refutación",
          "Sobreajuste a casos llamativos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "dependencies",
        "criterionKey": "ch5-dependencies",
        "criterion": "Evidencia de proveedor vs pruebas independientes",
        "evidenceToReview": [
          "Revisión conjunta o test local",
          "Sesgo por intereses contractuales"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "council",
        "criterionKey": "ch5-council",
        "criterion": "Prioridades de ventas, taller y proveedor",
        "evidenceToReview": [
          "Triangulación o foco regional",
          "No convertir consenso en prueba"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "experiment",
        "criterionKey": "ch5-experiment",
        "criterion": "Rapidez operativa vs validez externa",
        "evidenceToReview": [
          "Prueba ciega o prueba de campo",
          "Muestra pequeña no decide toda región"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "intervention",
        "criterionKey": "ch5-intervention",
        "criterion": "Coste, riesgo y confianza en incertidumbre",
        "evidenceToReview": [
          "Reemplazo, capacitación o inspección",
          "Costes y nuevos hallazgos diferidos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "challenge",
        "criterionKey": "ch5-challenge",
        "criterion": "Plan consistente vs anomalías nuevas",
        "evidenceToReview": [
          "Actualizar hipótesis o mantener plan con stop-rule",
          "Intervención se debe revisar ante evidencia"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "review",
        "criterionKey": "ch5-review",
        "criterion": "Recomendación ejecutiva vs límites estadísticos",
        "evidenceToReview": [
          "Portafolio de hipótesis o decisión condicionada",
          "Cierre sin atribución definitiva"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "review",
        "choice": "portfolio"
      },
      {
        "node": "review",
        "choice": "decision"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "91dfdf08fa625235fbbbbf1d074812f7238e42426693e14207ba7aa1892c2f8f"
  },
  {
    "chapter": 6,
    "title": "Comprobar el diagnóstico",
    "activityKey": "detroid-ch06-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch06-diagnostic-test",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch06-diagnostic-test",
      "rubricVersion": "detroid-ch6-observations-v2",
      "links": [
        {
          "nodeId": "dropoff",
          "criterionKey": "ch6-dropoff",
          "competencies": [
            "data",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "funnel",
          "criterionKey": "ch6-funnel",
          "competencies": [
            "data",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "interviews",
          "criterionKey": "ch6-interviews",
          "competencies": [
            "data",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "early-incentive",
          "criterionKey": "ch6-early-incentive",
          "competencies": [
            "data",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "segmentation",
          "criterionKey": "ch6-segmentation",
          "competencies": [
            "data",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "permissions",
          "criterionKey": "ch6-permissions",
          "competencies": [
            "data",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "council",
          "criterionKey": "ch6-council",
          "competencies": [
            "data",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "design",
          "criterionKey": "ch6-design",
          "competencies": [
            "data",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "execution",
          "criterionKey": "ch6-execution",
          "competencies": [
            "data",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "collision",
          "criterionKey": "ch6-collision",
          "competencies": [
            "data",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "readout",
          "criterionKey": "ch6-readout",
          "competencies": [
            "data",
            "technical",
            "documentation"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "dropoff",
        "criterionKey": "ch6-dropoff",
        "criterion": "Urgencia comercial frente a precisión de medición",
        "evidenceToReview": [
          "Instrumentación, usuarios o incentivo",
          "El incentivo altera conducta y complica atribución"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "funnel",
        "criterionKey": "ch6-funnel",
        "criterion": "Datos incompletos frente a seguridad de autenticación",
        "evidenceToReview": [
          "Separar cohortes o investigar SSO",
          "La tasa agregada mezcla poblaciones"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "interviews",
        "criterionKey": "ch6-interviews",
        "criterion": "Voces de usuarios vs representatividad",
        "evidenceToReview": [
          "Observación consentida o revisión de privacidad",
          "Sesgo de muestra en sesiones"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "early-incentive",
        "criterionKey": "ch6-early-incentive",
        "criterion": "Activación superficial frente a uso sostenido",
        "evidenceToReview": [
          "Pausar incentivo o continuar con costes",
          "Coste y confusión emergen en lectura final"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "segmentation",
        "criterionKey": "ch6-segmentation",
        "criterion": "Validez interna vs generalización",
        "evidenceToReview": [
          "Estratos o diagnóstico de clientes SSO",
          "Generalización fuera del alcance"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "permissions",
        "criterionKey": "ch6-permissions",
        "criterion": "Necesidad de evidencia frente a datos privados",
        "evidenceToReview": [
          "Sandbox sintético o encuesta voluntaria",
          "Límites de consentimiento y selección"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "council",
        "criterionKey": "ch6-council",
        "criterion": "Velocidad producto vs Seguridad, Finanzas y Ventas",
        "evidenceToReview": [
          "Protocolo o lanzamiento reversible",
          "Riesgo de experimento mal controlado"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "design",
        "criterionKey": "ch6-design",
        "criterion": "Validez experimental frente a recursos y cobertura",
        "evidenceToReview": [
          "Aleatorización por empresa, oleadas o histórico",
          "Diseño afecta evidencia diferida"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "execution",
        "criterionKey": "ch6-execution",
        "criterion": "Pérdidas muestrales frente a necesidad de decisión",
        "evidenceToReview": [
          "Auditar exclusiones o congelar corte",
          "Atrición sesga la interpretación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "collision",
        "criterionKey": "ch6-collision",
        "criterion": "Cambio externo SSO frente a atribución a intervención",
        "evidenceToReview": [
          "Ajustar estratos o anotar acontecimiento",
          "Confusión por directorio"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "readout",
        "criterionKey": "ch6-readout",
        "criterion": "Comunicar mejoras vs falta de retención longitudinal",
        "evidenceToReview": [
          "Análisis acotado o lanzamiento reversible",
          "No confundir señal temprana con desempeño sostenido"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "readout",
        "choice": "bounded"
      },
      {
        "node": "readout",
        "choice": "decision"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "c8f3ea81ee4bf36abbdd537209e4d9b5749ead4645e91d6783643923eeeca384"
  },
  {
    "chapter": 7,
    "title": "Impacto y urgencia",
    "activityKey": "detroid-ch07-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch07-impact-urgency",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch07-impact-urgency",
      "rubricVersion": "detroid-ch7-observations-v2",
      "links": [
        {
          "nodeId": "morning",
          "criterionKey": "ch7-morning",
          "competencies": [
            "prioritization",
            "planning",
            "communication"
          ]
        },
        {
          "nodeId": "quality",
          "criterionKey": "ch7-quality",
          "competencies": [
            "prioritization",
            "planning",
            "communication"
          ]
        },
        {
          "nodeId": "customer",
          "criterionKey": "ch7-customer",
          "competencies": [
            "prioritization",
            "planning",
            "communication"
          ]
        },
        {
          "nodeId": "operations",
          "criterionKey": "ch7-operations",
          "competencies": [
            "prioritization",
            "planning",
            "communication"
          ]
        },
        {
          "nodeId": "triage",
          "criterionKey": "ch7-triage",
          "competencies": [
            "prioritization",
            "planning",
            "communication"
          ]
        },
        {
          "nodeId": "constraints",
          "criterionKey": "ch7-constraints",
          "competencies": [
            "prioritization",
            "planning",
            "communication"
          ]
        },
        {
          "nodeId": "dependencies",
          "criterionKey": "ch7-dependencies",
          "competencies": [
            "prioritization",
            "planning",
            "communication"
          ]
        },
        {
          "nodeId": "governance",
          "criterionKey": "ch7-governance",
          "competencies": [
            "prioritization",
            "planning",
            "communication"
          ]
        },
        {
          "nodeId": "portfolio",
          "criterionKey": "ch7-portfolio",
          "competencies": [
            "prioritization",
            "planning",
            "communication"
          ]
        },
        {
          "nodeId": "shock",
          "criterionKey": "ch7-shock",
          "competencies": [
            "prioritization",
            "planning",
            "communication"
          ]
        },
        {
          "nodeId": "followup",
          "criterionKey": "ch7-followup",
          "competencies": [
            "prioritization",
            "planning",
            "communication"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "morning",
        "criterionKey": "ch7-morning",
        "criterion": "Calidad, Comercial, personal y urgencia",
        "evidenceToReview": [
          "Aislar, negociar primero o verificar capacidad",
          "Primer foco condiciona confianza y carga"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "quality",
        "criterionKey": "ch7-quality",
        "criterion": "Seguridad obligatoria vs capacidad y coste",
        "evidenceToReview": [
          "Segunda medida o traslado seguro",
          "No liberar sin validación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "customer",
        "criterionKey": "ch7-customer",
        "criterion": "Plazos y contratos vs información cierta",
        "evidenceToReview": [
          "Despacho verificado o renegociación completa",
          "Intereses comerciales difieren de seguridad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "operations",
        "criterionKey": "ch7-operations",
        "criterion": "Fatiga del equipo vs demanda del cliente",
        "evidenceToReview": [
          "Descansos o turno alterno autorizado",
          "Horas extra y continuidad laboral"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "triage",
        "criterionKey": "ch7-triage",
        "criterion": "Diagnóstico real vs cálculo de penalización",
        "evidenceToReview": [
          "Segregar lotes o consultar Legal",
          "Un denominador agregado oculta riesgo"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "constraints",
        "criterionKey": "ch7-constraints",
        "criterion": "Presupuesto y transporte vs continuidad",
        "evidenceToReview": [
          "Comparar escenarios o reservar apoyo",
          "Pérdida de capacidad para otros clientes"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "dependencies",
        "criterionKey": "ch7-dependencies",
        "criterion": "Asignaciones compartidas y efectos colaterales",
        "evidenceToReview": [
          "Matriz o secuencia por plazos",
          "Recursos usados dejan otros compromisos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "governance",
        "criterionKey": "ch7-governance",
        "criterion": "Controles de Calidad vs urgencia y gasto",
        "evidenceToReview": [
          "Acuerdos verificables o plan escalable",
          "Riesgo de compromisos sin firmas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "portfolio",
        "criterionKey": "ch7-portfolio",
        "criterion": "Priorización con costos diferidos y reversibilidad",
        "evidenceToReview": [
          "Inspección, transporte autorizado o pausa",
          "Repercusiones al cierre varían por decisión"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "shock",
        "criterionKey": "ch7-shock",
        "criterion": "Nuevo hallazgo técnico vs conservar flujo seguro",
        "evidenceToReview": [
          "Contención o despacho de lote validado",
          "Reportes adicionales obligan a revisar"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "followup",
        "criterionKey": "ch7-followup",
        "criterion": "Rendir cuentas vs simplificar conclusión",
        "evidenceToReview": [
          "Matriz auditada o plan condicional",
          "Aun al cerrar existen riesgos abiertos"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "followup",
        "choice": "transparent"
      },
      {
        "node": "followup",
        "choice": "conditional"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "172897dd3b28bb5467e582063a8ac96111e2ea7f53a04269a8934242ecd98bb2"
  },
  {
    "chapter": 8,
    "title": "Capacidad y compromisos",
    "activityKey": "detroid-ch08-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch08-capacity-commitments",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch08-capacity-commitments",
      "rubricVersion": "detroid-ch8-observations-v2",
      "links": [
        {
          "nodeId": "backlog",
          "criterionKey": "ch8-backlog",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "capacity-review",
          "criterionKey": "ch8-capacity-review",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "stakeholders",
          "criterionKey": "ch8-stakeholders",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "premature",
          "criterionKey": "ch8-premature",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "skills",
          "criterionKey": "ch8-skills",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "customer-needs",
          "criterionKey": "ch8-customer-needs",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "contracts",
          "criterionKey": "ch8-contracts",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "dependencies",
          "criterionKey": "ch8-dependencies",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "finance",
          "criterionKey": "ch8-finance",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "scenario",
          "criterionKey": "ch8-scenario",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "negotiation",
          "criterionKey": "ch8-negotiation",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "allocation",
          "criterionKey": "ch8-allocation",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "incident",
          "criterionKey": "ch8-incident",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        },
        {
          "nodeId": "audit",
          "criterionKey": "ch8-audit",
          "competencies": [
            "prioritization",
            "planning",
            "collaboration"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "backlog",
        "criterionKey": "ch8-backlog",
        "criterion": "Tres clientes compiten por competencias escasas",
        "evidenceToReview": [
          "Auditoría, entrevistas o promesas tempranas",
          "Promesas sin cálculo producen déficit después"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "capacity-review",
        "criterionKey": "ch8-capacity-review",
        "criterion": "Capacidad nominal frente a trabajo realmente disponible",
        "evidenceToReview": [
          "Inventariar habilidades o reservas",
          "Sobrecarga invisible"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "stakeholders",
        "criterionKey": "ch8-stakeholders",
        "criterion": "Percepción de éxito diferente por contrato",
        "evidenceToReview": [
          "Alcance mínimo o revisión legal",
          "Metas no homologables"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "premature",
        "criterionKey": "ch8-premature",
        "criterion": "Imagen comercial contra sostenibilidad del personal",
        "evidenceToReview": [
          "Renegociar o asumir contingencia incierta",
          "Fatiga y confianza se erosionan en el incidente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "skills",
        "criterionKey": "ch8-skills",
        "criterion": "Tareas delegables frente a dependencia de un especialista",
        "evidenceToReview": [
          "Relevo validado o protección de experto",
          "Falta de continuidad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "customer-needs",
        "criterionKey": "ch8-customer-needs",
        "criterion": "Entrega parcial frente a compromiso inicial",
        "evidenceToReview": [
          "Formalización o secuencia provisional",
          "Se confunde actividad con aceptación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "contracts",
        "criterionKey": "ch8-contracts",
        "criterion": "Requisitos legales frente a flexibilidad de proveedores",
        "evidenceToReview": [
          "Autorización o solución interna",
          "Subcontratación no validada no es equivalente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "dependencies",
        "criterionKey": "ch8-dependencies",
        "criterion": "Cuellos de botella compartidos y plazos",
        "evidenceToReview": [
          "Ruta crítica o calendario concentrado",
          "Un cliente recibe capacidad del otro"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "finance",
        "criterionKey": "ch8-finance",
        "criterion": "Costos ocultos y habilidad no sustituible",
        "evidenceToReview": [
          "Análisis marginal o refuerzo formativo",
          "Costo diferido de proveedor"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "scenario",
        "criterionKey": "ch8-scenario",
        "criterion": "Rutas factibles con concesiones distintas",
        "evidenceToReview": [
          "Comparación o plan provisional",
          "Supuestos no discutidos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "negotiation",
        "criterionKey": "ch8-negotiation",
        "criterion": "Alcance, fecha y coste incompatibles entre sí",
        "evidenceToReview": [
          "Hitos verificados o fecha condicionada",
          "Acuerdos incompletos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "allocation",
        "criterionKey": "ch8-allocation",
        "criterion": "Distribución de esfuerzos bajo incertidumbre",
        "evidenceToReview": [
          "Balance, tercero o foco",
          "Consecuencias de recursos en auditoría"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "incident",
        "criterionKey": "ch8-incident",
        "criterion": "Ausencia imprevista y calidad de soporte",
        "evidenceToReview": [
          "Reprogramar o consumir reserva",
          "Dependencia crítica reaparece"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "audit",
        "criterionKey": "ch8-audit",
        "criterion": "Responsabilidad por promesas y datos de capacidad",
        "evidenceToReview": [
          "Ledger o informe condicionado",
          "No confundir plan con éxito"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "audit",
        "choice": "ledger"
      },
      {
        "node": "audit",
        "choice": "conditional"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "574b3a5dd7e54eb6be6aa8f93627c8f067c62f67bb5946a750cf53c9e3bb7145"
  },
  {
    "chapter": 9,
    "title": "Plan defendible",
    "activityKey": "detroid-ch09-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch09-defensible-plan",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch09-defensible-plan",
      "rubricVersion": "detroid-ch9-observations-v2",
      "links": [
        {
          "nodeId": "mandate",
          "criterionKey": "ch9-mandate",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        },
        {
          "nodeId": "evidence",
          "criterionKey": "ch9-evidence",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        },
        {
          "nodeId": "actors",
          "criterionKey": "ch9-actors",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        },
        {
          "nodeId": "early-plan",
          "criterionKey": "ch9-early-plan",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        },
        {
          "nodeId": "constraints",
          "criterionKey": "ch9-constraints",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        },
        {
          "nodeId": "risks",
          "criterionKey": "ch9-risks",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        },
        {
          "nodeId": "economics",
          "criterionKey": "ch9-economics",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        },
        {
          "nodeId": "options",
          "criterionKey": "ch9-options",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        },
        {
          "nodeId": "tradeoffs",
          "criterionKey": "ch9-tradeoffs",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        },
        {
          "nodeId": "governance",
          "criterionKey": "ch9-governance",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        },
        {
          "nodeId": "pilot",
          "criterionKey": "ch9-pilot",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        },
        {
          "nodeId": "challenge",
          "criterionKey": "ch9-challenge",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        },
        {
          "nodeId": "review",
          "criterionKey": "ch9-review",
          "competencies": [
            "planning",
            "data",
            "negotiation"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "mandate",
        "criterionKey": "ch9-mandate",
        "criterion": "Presión de Directorio frente a evidencia limitada",
        "evidenceToReview": [
          "Datos, entrevistas o gasto inmediato",
          "Gasto prematuro penaliza revisión"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "evidence",
        "criterionKey": "ch9-evidence",
        "criterion": "Causas de devoluciones y denominadores cambiantes",
        "evidenceToReview": [
          "Segmentar o hipótesis contrastable",
          "No atribuir causalidad por coincidencia"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "actors",
        "criterionKey": "ch9-actors",
        "criterion": "Logística, tiendas, clientes y Finanzas",
        "evidenceToReview": [
          "Criterios comunes o patrocinio rápido",
          "Apoyo aparente puede fallar durante operación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "early-plan",
        "criterionKey": "ch9-early-plan",
        "criterion": "Proveedor vende urgencia frente a seguridad",
        "evidenceToReview": [
          "Pausa o opción contractual costosa",
          "Presupuesto retenido y crisis posterior"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "constraints",
        "criterionKey": "ch9-constraints",
        "criterion": "Privacidad y compatibilidad frente a velocidad comercial",
        "evidenceToReview": [
          "Piloto agregado o proceso paralelo",
          "Datos de personas requieren permisos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "risks",
        "criterionKey": "ch9-risks",
        "criterion": "Riesgos de marca, continuidad y dependencia",
        "evidenceToReview": [
          "Dueños y umbrales o reserva",
          "Reserva no sustituye mitigación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "economics",
        "criterionKey": "ch9-economics",
        "criterion": "Presión por ROI vs ahorros no demostrados",
        "evidenceToReview": [
          "Sensibilidad o equilibrio financiero",
          "Precios omiten costos de operación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "options",
        "criterionKey": "ch9-options",
        "criterion": "Tres intervenciones con efectos distintos",
        "evidenceToReview": [
          "Matriz de alternativas o camino reversible",
          "No hay solución única universal"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "tradeoffs",
        "criterionKey": "ch9-tradeoffs",
        "criterion": "Equipo y capital limitados",
        "evidenceToReview": [
          "Fases o piloto corto",
          "La muestra puede no representar tiendas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "governance",
        "criterionKey": "ch9-governance",
        "criterion": "Responsabilidad financiera y permiso",
        "evidenceToReview": [
          "RACI o aprobación condicionada",
          "Aprobación insuficiente bloquea despliegue"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "pilot",
        "criterionKey": "ch9-pilot",
        "criterion": "Fidelidad comercial, calidad de atención y datos",
        "evidenceToReview": [
          "Formación, sistema o política",
          "Resultados diferidos dependen del diseño"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "challenge",
        "criterionKey": "ch9-challenge",
        "criterion": "Evento externo y variación de denominadores",
        "evidenceToReview": [
          "Rebasar o mantener con advertencia",
          "Atribución equivocada"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "review",
        "criterionKey": "ch9-review",
        "criterion": "Defensa ejecutiva con incertidumbre",
        "evidenceToReview": [
          "Plan y puertas de control o alcance limitado",
          "No confundir simulación con ahorro"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "review",
        "choice": "defend"
      },
      {
        "node": "review",
        "choice": "conditional"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "a828df14857e38e39eba7fc4623837742c70da779c32bd97afd435d3475627b5"
  },
  {
    "chapter": 10,
    "title": "Preparar la solución",
    "activityKey": "detroid-ch10-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch10-solution-readiness",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch10-solution-readiness",
      "rubricVersion": "detroid-ch10-observations-v2",
      "links": [
        {
          "nodeId": "kickoff",
          "criterionKey": "ch10-kickoff",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "requirements",
          "criterionKey": "ch10-requirements",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "inventory",
          "criterionKey": "ch10-inventory",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "shortcut",
          "criterionKey": "ch10-shortcut",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "privacy",
          "criterionKey": "ch10-privacy",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "data-mapping",
          "criterionKey": "ch10-data-mapping",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "integration",
          "criterionKey": "ch10-integration",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "architecture",
          "criterionKey": "ch10-architecture",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "risk-register",
          "criterionKey": "ch10-risk-register",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "scope",
          "criterionKey": "ch10-scope",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "readiness",
          "criterionKey": "ch10-readiness",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "test-lab",
          "criterionKey": "ch10-test-lab",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "failure",
          "criterionKey": "ch10-failure",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        },
        {
          "nodeId": "handoff",
          "criterionKey": "ch10-handoff",
          "competencies": [
            "technical",
            "planning",
            "documentation"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "kickoff",
        "criterionKey": "ch10-kickoff",
        "criterion": "Fecha de negocio frente a privacidad y calidad histórica",
        "evidenceToReview": [
          "Descubrimiento, inventario o fecha prematura",
          "Promesa temprana agrava incidente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "requirements",
        "criterionKey": "ch10-requirements",
        "criterion": "Personas, líderes y TI tienen objetivos incompatibles",
        "evidenceToReview": [
          "Acceso por rol o valor funcional",
          "Criterios incompletos no habilitan datos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "inventory",
        "criterionKey": "ch10-inventory",
        "criterion": "Datos históricos con duplicidad frente a urgencia",
        "evidenceToReview": [
          "Conciliación o muestra sintética",
          "Autoasignar dudosos distorsiona historial"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "shortcut",
        "criterionKey": "ch10-shortcut",
        "criterion": "Visibilidad ejecutiva vs preparación real",
        "evidenceToReview": [
          "Rectificar o prototipar aislado",
          "Falsa disponibilidad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "privacy",
        "criterionKey": "ch10-privacy",
        "criterion": "Permisos individuales y líderes corporativos",
        "evidenceToReview": [
          "Pruebas tenant o lectura mínima",
          "Revelar otro equipo es inaceptable"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "data-mapping",
        "criterionKey": "ch10-data-mapping",
        "criterion": "Completitud del histórico vs exactitud",
        "evidenceToReview": [
          "Cuarentena o importación incremental",
          "Registro ambiguo nunca se fusiona automáticamente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "integration",
        "criterionKey": "ch10-integration",
        "criterion": "Automatización total vs fragilidad del legado",
        "evidenceToReview": [
          "Contratos idempotentes o adaptador limitado",
          "Reintentos y notificaciones no validados"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "architecture",
        "criterionKey": "ch10-architecture",
        "criterion": "Rollout homogéneo vs control de daños",
        "evidenceToReview": [
          "Cohortes o sandbox lectura mínima",
          "Blast radius diferente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "risk-register",
        "criterionKey": "ch10-risk-register",
        "criterion": "Ejecutores y dueños de riesgo distintos",
        "evidenceToReview": [
          "Responsables de mitigación o reserva",
          "Reserva no equivale a pruebas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "scope",
        "criterionKey": "ch10-scope",
        "criterion": "Velocidad frente a viabilidad y acreditación",
        "evidenceToReview": [
          "Vertical validable o fases separadas",
          "No marcar como terminado lo no verificado"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "readiness",
        "criterionKey": "ch10-readiness",
        "criterion": "Urgencia comercial vs bloqueos de QA",
        "evidenceToReview": [
          "Gates o piloto sintético",
          "Pruebas críticas no superadas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "test-lab",
        "criterionKey": "ch10-test-lab",
        "criterion": "Defecto observado y fecha prometida",
        "evidenceToReview": [
          "Bloquear o mantener sandbox aislado",
          "No activar sistema con fuga de permisos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "failure",
        "criterionKey": "ch10-failure",
        "criterion": "Exportación solicitada fuera de alcance",
        "evidenceToReview": [
          "Negar y verificar o desactivar globalmente",
          "No permitir filtraciones narrativas ni de datos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "handoff",
        "criterionKey": "ch10-handoff",
        "criterion": "Evidencia real de preparación vs relato de entrega",
        "evidenceToReview": [
          "Dossier de release o piloto limitado",
          "Aprobación y QA son externas al caso"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "handoff",
        "choice": "release-dossier"
      },
      {
        "node": "handoff",
        "choice": "limited-handoff"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "48fca63914705c72e94507cf20b0d5ead73a0886dd4b583ebca63dd2e62ad483"
  },
  {
    "chapter": 11,
    "title": "Entregar con calidad",
    "activityKey": "detroid-ch11-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch11-quality-delivery",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch11-quality-delivery",
      "rubricVersion": "detroid-ch11-observations-v2",
      "links": [
        {
          "nodeId": "delivery",
          "criterionKey": "ch11-delivery",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "defects",
          "criterionKey": "ch11-defects",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "criteria",
          "criterionKey": "ch11-criteria",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "premature",
          "criterionKey": "ch11-premature",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "data-review",
          "criterionKey": "ch11-data-review",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "resources",
          "criterionKey": "ch11-resources",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "scope",
          "criterionKey": "ch11-scope",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "risk-review",
          "criterionKey": "ch11-risk-review",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "contract",
          "criterionKey": "ch11-contract",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "plan",
          "criterionKey": "ch11-plan",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "incident",
          "criterionKey": "ch11-incident",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "reconciliation",
          "criterionKey": "ch11-reconciliation",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "handoff",
          "criterionKey": "ch11-handoff",
          "competencies": [
            "technical",
            "documentation",
            "collaboration"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "delivery",
        "criterionKey": "ch11-delivery",
        "criterion": "Presión comercial y calidad del inventario",
        "evidenceToReview": [
          "Triage, aceptación o comunicación temprana",
          "Promesas repercuten tras reconciliación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "defects",
        "criterionKey": "ch11-defects",
        "criterion": "Severidad real frente a conteos agregados de tickets",
        "evidenceToReview": [
          "Reproducción o clasificación",
          "Sin datos no hay atribución"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "criteria",
        "criterionKey": "ch11-criteria",
        "criterion": "Aceptación contractual frente a entrega aparente",
        "evidenceToReview": [
          "Acuerdo formal o alcance parcial",
          "Aceptación requiere responsable"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "premature",
        "criterionKey": "ch11-premature",
        "criterion": "Imagen comercial frente a defectos de stock",
        "evidenceToReview": [
          "Rectificar o aislar demostración",
          "Consecuencia reputacional"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "data-review",
        "criterionKey": "ch11-data-review",
        "criterion": "Origen histórico frente a reintentos de red",
        "evidenceToReview": [
          "Linaje o muestreo",
          "Salidas no conciliadas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "resources",
        "criterionKey": "ch11-resources",
        "criterion": "Especialista único y carga de QA",
        "evidenceToReview": [
          "Pairing o concentración de esfuerzo",
          "Dependencia técnica"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "scope",
        "criterionKey": "ch11-scope",
        "criterion": "Valor parcial frente a integridad y control",
        "evidenceToReview": [
          "Exclusiones o nueva muestra",
          "No reemplazar fuente de verdad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "risk-review",
        "criterionKey": "ch11-risk-review",
        "criterion": "Acceso e idempotencia frente a plazos",
        "evidenceToReview": [
          "Pruebas negativas o modo lectura",
          "Sin gates no hay activación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "contract",
        "criterionKey": "ch11-contract",
        "criterion": "Compromisos versus criterios verificables",
        "evidenceToReview": [
          "Aceptación por fases o calendario condicional",
          "Aprobación no implícita"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "plan",
        "criterionKey": "ch11-plan",
        "criterion": "Escrituras confiables, costes y tiempos",
        "evidenceToReview": [
          "Corrección raíz, sólo lectura o piloto ampliado",
          "Tradeoffs económicos y de evidencia"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "incident",
        "criterionKey": "ch11-incident",
        "criterion": "Ordenes urgentes vs trazabilidad",
        "evidenceToReview": [
          "Cuarentena o excepción autorizada",
          "Ninguna opción permite borrar historial"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "reconciliation",
        "criterionKey": "ch11-reconciliation",
        "criterion": "Recuperar confianza vs reconocer defectos",
        "evidenceToReview": [
          "Reprobar o informe acotado",
          "Resultado simulado no certifica calidad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "handoff",
        "criterionKey": "ch11-handoff",
        "criterion": "Documentar lo ejecutado y lo pendiente",
        "evidenceToReview": [
          "Evidencia o piloto restringido",
          "Firma y QA no son automáticas"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "handoff",
        "choice": "evidence-pack"
      },
      {
        "node": "handoff",
        "choice": "limited-pack"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "9497e8451d63346f4e4a722f507e1000324d15ba740816a2c25f695a5f7f957a"
  },
  {
    "chapter": 12,
    "title": "Verificar resultados",
    "activityKey": "detroid-ch12-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch12-verify-results",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch12-verify-results",
      "rubricVersion": "detroid-ch12-observations-v2",
      "links": [
        {
          "nodeId": "headline",
          "criterionKey": "ch12-headline",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "definitions",
          "criterionKey": "ch12-definitions",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "field",
          "criterionKey": "ch12-field",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "premature",
          "criterionKey": "ch12-premature",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "cohorts",
          "criterionKey": "ch12-cohorts",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "outcomes",
          "criterionKey": "ch12-outcomes",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "governance",
          "criterionKey": "ch12-governance",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "economics",
          "criterionKey": "ch12-economics",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "instrument",
          "criterionKey": "ch12-instrument",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "evaluation",
          "criterionKey": "ch12-evaluation",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "confounder",
          "criterionKey": "ch12-confounder",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "readout",
          "criterionKey": "ch12-readout",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        },
        {
          "nodeId": "review",
          "criterionKey": "ch12-review",
          "competencies": [
            "data",
            "diagnosis",
            "documentation"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "headline",
        "criterionKey": "ch12-headline",
        "criterion": "Éxito aparente frente a causalidad",
        "evidenceToReview": [
          "Auditoría, entrevistas o anuncio",
          "Atribución adelantada daña credibilidad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "definitions",
        "criterionKey": "ch12-definitions",
        "criterion": "Cambio de denominador vs mejora real",
        "evidenceToReview": [
          "Línea base o hipótesis provisional",
          "Duplicados alteran la métrica"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "field",
        "criterionKey": "ch12-field",
        "criterion": "Experiencia de alumnos frente a desempeño observable",
        "evidenceToReview": [
          "Observación o evaluación por tareas",
          "Satisfacción no demuestra transferencia"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "premature",
        "criterionKey": "ch12-premature",
        "criterion": "Narrativa comercial frente a finanzas verificables",
        "evidenceToReview": [
          "Rectificación o acotación",
          "Promesa reaparece en revisión"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "cohorts",
        "criterionKey": "ch12-cohorts",
        "criterion": "Selección de alumnos y grupos no equivalentes",
        "evidenceToReview": [
          "Segmentación o nueva muestra",
          "Sesgo de atribución"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "outcomes",
        "criterionKey": "ch12-outcomes",
        "criterion": "Actividad educativa y desempeño real",
        "evidenceToReview": [
          "Casos humanos o proxy descriptivo",
          "Ausencia de observación independientes"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "governance",
        "criterionKey": "ch12-governance",
        "criterion": "Finanzas, Comercial y Academia no miden lo mismo",
        "evidenceToReview": [
          "Métricas separadas o informe preliminar",
          "No se puede promediar aprendizaje y gasto"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "economics",
        "criterionKey": "ch12-economics",
        "criterion": "Menos tickets pero mayor costo unitario",
        "evidenceToReview": [
          "Costo completo o intervalo",
          "ROI sin denominadores"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "instrument",
        "criterionKey": "ch12-instrument",
        "criterion": "Medición de memoria vs transferencia",
        "evidenceToReview": [
          "Caso nuevo, muestra observada o repetición",
          "Independencia y ayuda afectan evidencia"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "evaluation",
        "criterionKey": "ch12-evaluation",
        "criterion": "Progresos heterogéneos entre áreas",
        "evidenceToReview": [
          "Estratificar o informar límites",
          "No construir ranking de personas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "confounder",
        "criterionKey": "ch12-confounder",
        "criterion": "Cambios externos simultáneos",
        "evidenceToReview": [
          "Triangulación o reporte con reservas",
          "La mejora no tiene fuente única"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "readout",
        "criterionKey": "ch12-readout",
        "criterion": "Ampliar formación vs conservar incertidumbre",
        "evidenceToReview": [
          "Informe validable o expansión controlada",
          "Efecto no demostrado no es ROI"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "review",
        "criterionKey": "ch12-review",
        "criterion": "Conclusión analítica y decisión comercial",
        "evidenceToReview": [
          "Revisión metodológica o nuevo periodo",
          "No atribuir nivel ni certificación"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "review",
        "choice": "method"
      },
      {
        "node": "review",
        "choice": "future"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "452af26779f015df6dacf741d9188cfd122bfbb3d14596b554d0614c71d56dee"
  },
  {
    "chapter": 13,
    "title": "Dependencias",
    "activityKey": "detroid-ch13-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch13-dependencies",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch13-dependencies",
      "rubricVersion": "detroid-ch13-observations-v2",
      "links": [
        {
          "nodeId": "dependency-map",
          "criterionKey": "ch13-dependency-map",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "map",
          "criterionKey": "ch13-map",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "stakeholders",
          "criterionKey": "ch13-stakeholders",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "premature",
          "criterionKey": "ch13-premature",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "interfaces",
          "criterionKey": "ch13-interfaces",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "supplier",
          "criterionKey": "ch13-supplier",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "approvals",
          "criterionKey": "ch13-approvals",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "capacity",
          "criterionKey": "ch13-capacity",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "planning",
          "criterionKey": "ch13-planning",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "negotiation",
          "criterionKey": "ch13-negotiation",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "handoffs",
          "criterionKey": "ch13-handoffs",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "execution",
          "criterionKey": "ch13-execution",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "disruption",
          "criterionKey": "ch13-disruption",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        },
        {
          "nodeId": "review",
          "criterionKey": "ch13-review",
          "competencies": [
            "collaboration",
            "planning",
            "prioritization"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "dependency-map",
        "criterionKey": "ch13-dependency-map",
        "criterion": "Tres áreas y proveedor sin control único",
        "evidenceToReview": [
          "Mapear, entrevistar o prometer",
          "Calendario sin interfaces provoca bloqueo"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "map",
        "criterionKey": "ch13-map",
        "criterion": "Fechas nominales frente a ruta crítica",
        "evidenceToReview": [
          "Secuencia o escenarios alternos",
          "Firmware y ventana se encadenan"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "stakeholders",
        "criterionKey": "ch13-stakeholders",
        "criterion": "Objetivos y autorizaciones heterogéneas",
        "evidenceToReview": [
          "RACI o escalamiento",
          "Ejecutor no equivale a aprobador"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "premature",
        "criterionKey": "ch13-premature",
        "criterion": "Promesa ejecutiva frente a liberación segura",
        "evidenceToReview": [
          "Rectificar o aislar",
          "Compromiso genera perjuicio diferido"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "interfaces",
        "criterionKey": "ch13-interfaces",
        "criterion": "Compatibilidad y calidad de datos",
        "evidenceToReview": [
          "Contrato o adaptador sintético",
          "Revisión de protocolo inválida"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "supplier",
        "criterionKey": "ch13-supplier",
        "criterion": "Plazo proveedor frente a firmware firmado",
        "evidenceToReview": [
          "Esperar o preparar aislado",
          "Hardware recibido no es apto para conectar"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "approvals",
        "criterionKey": "ch13-approvals",
        "criterion": "Seguridad, Operaciones y Finanzas",
        "evidenceToReview": [
          "Gates o alcance físico",
          "No se puede saltar bloqueo de permisos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "capacity",
        "criterionKey": "ch13-capacity",
        "criterion": "Especialistas y turnos compartidos",
        "evidenceToReview": [
          "Reserva o secuencia",
          "Tiempo nominal no representa disponibilidad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "planning",
        "criterionKey": "ch13-planning",
        "criterion": "Rapidez, costo y riesgo entre equipos",
        "evidenceToReview": [
          "Comparar o avance aislado",
          "Retraso se transfiere a terceros"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "negotiation",
        "criterionKey": "ch13-negotiation",
        "criterion": "Intereses cruzados entre proveedores",
        "evidenceToReview": [
          "Acuerdo o comité",
          "Firma pendiente y veto de seguridad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "handoffs",
        "criterionKey": "ch13-handoffs",
        "criterion": "Trazabilidad de integración",
        "evidenceToReview": [
          "Paquete formal o checkpoints",
          "Responsabilidad difusa crea incertidumbre"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "execution",
        "criterionKey": "ch13-execution",
        "criterion": "Ejecución escalonada vs coordinación",
        "evidenceToReview": [
          "Esperar, aislar o tercerizar autorizado",
          "Costos y controles diferidos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "disruption",
        "criterionKey": "ch13-disruption",
        "criterion": "Revisión de versión cambia supuestos",
        "evidenceToReview": [
          "Revalidar o mantener aislamiento",
          "Aprobaciones pueden caducar"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "review",
        "criterionKey": "ch13-review",
        "criterion": "Lo entregado vs lo prometido",
        "evidenceToReview": [
          "Grafo auditable o protocolo condicionado",
          "No confundir simulación con sistema activo"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "review",
        "choice": "audit"
      },
      {
        "node": "review",
        "choice": "bounded"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "4fc5c914f4ee5d61316cd8eeb3e86cc5c72b24fbd361d8d6a368025045836cdd"
  },
  {
    "chapter": 14,
    "title": "Negociar alcance",
    "activityKey": "detroid-ch14-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch14-scope-negotiation",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch14-scope-negotiation",
      "rubricVersion": "detroid-ch14-observations-v2",
      "links": [
        {
          "nodeId": "request",
          "criterionKey": "ch14-request",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "needs",
          "criterionKey": "ch14-needs",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "baseline",
          "criterionKey": "ch14-baseline",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "promise",
          "criterionKey": "ch14-promise",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "data",
          "criterionKey": "ch14-data",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "authority",
          "criterionKey": "ch14-authority",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "finance",
          "criterionKey": "ch14-finance",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "alternatives",
          "criterionKey": "ch14-alternatives",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "tradeoffs",
          "criterionKey": "ch14-tradeoffs",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "governance",
          "criterionKey": "ch14-governance",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "negotiation",
          "criterionKey": "ch14-negotiation",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "proposal",
          "criterionKey": "ch14-proposal",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "setback",
          "criterionKey": "ch14-setback",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        },
        {
          "nodeId": "audit",
          "criterionKey": "ch14-audit",
          "competencies": [
            "negotiation",
            "communication",
            "planning"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "request",
        "criterionKey": "ch14-request",
        "criterion": "Plazo y confianza frente a solicitud no presupuestada",
        "evidenceToReview": [
          "Descubrir, revisar o prometer",
          "La aceptación informal genera deuda posterior"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "needs",
        "criterionKey": "ch14-needs",
        "criterion": "Valor operativo frente a uso de datos del personal",
        "evidenceToReview": [
          "Objetivos agregados o consulta a afectados",
          "No inferir desempeño individual"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "baseline",
        "criterionKey": "ch14-baseline",
        "criterion": "Alcance contractual frente a urgencia",
        "evidenceToReview": [
          "Control de cambio u opciones",
          "Reserva gastada previamente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "promise",
        "criterionKey": "ch14-promise",
        "criterion": "Credibilidad comercial frente a compromisos inválidos",
        "evidenceToReview": [
          "Rectificar o estudio sintético",
          "Promesa temprana repercute en auditoría"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "data",
        "criterionKey": "ch14-data",
        "criterion": "Precisión deseada frente a muestras insuficientes",
        "evidenceToReview": [
          "Viabilidad o mejora por reglas",
          "No prometer capacidad predictiva"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "authority",
        "criterionKey": "ch14-authority",
        "criterion": "Solicitante no equivale a titular/autorizador",
        "evidenceToReview": [
          "Responsables o límites de tratamiento",
          "Dato personal exige base válida"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "finance",
        "criterionKey": "ch14-finance",
        "criterion": "Presupuesto fijo y beneficio incierto",
        "evidenceToReview": [
          "Costo completo o reducción de alcance",
          "Efecto sobre otras plantas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "alternatives",
        "criterionKey": "ch14-alternatives",
        "criterion": "Tres objetivos que requieren concesiones",
        "evidenceToReview": [
          "Matriz o piloto limitado",
          "Una hipótesis no equivale a producto"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "tradeoffs",
        "criterionKey": "ch14-tradeoffs",
        "criterion": "Valor, tiempo y protección de datos",
        "evidenceToReview": [
          "Fases o sustitución de entregable",
          "Alcance y cronograma deben aceptarse"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "governance",
        "criterionKey": "ch14-governance",
        "criterion": "Firma y criterio de suspensión",
        "evidenceToReview": [
          "Reglas o carta condicional",
          "Consentimiento y gates pendientes"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "negotiation",
        "criterionKey": "ch14-negotiation",
        "criterion": "Concesiones frente a alcance inicial",
        "evidenceToReview": [
          "Fases o coste extra",
          "No prometer precisión ni violar permisos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "proposal",
        "criterionKey": "ch14-proposal",
        "criterion": "Alcance acotado, estudio o reprogramación",
        "evidenceToReview": [
          "Tres propuestas defendibles",
          "Costos y confianza diferidos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "setback",
        "criterionKey": "ch14-setback",
        "criterion": "Nueva planta sin base contractual",
        "evidenceToReview": [
          "Congelar o estudiar solicitud",
          "Ampliación no implícita"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "audit",
        "criterionKey": "ch14-audit",
        "criterion": "Transparencia documental frente a cierre comercial",
        "evidenceToReview": [
          "Acta o log de opciones",
          "No asumir firma automática"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "audit",
        "choice": "ledger"
      },
      {
        "node": "audit",
        "choice": "option-log"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "2d349b733a7022eadea6a50737a0ff073b7d5d7e66234f03ace92d80a6e83dca"
  },
  {
    "chapter": 15,
    "title": "Comunicar acuerdos",
    "activityKey": "detroid-ch15-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch15-communicate-agreements",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch15-communicate-agreements",
      "rubricVersion": "detroid-ch15-observations-v2",
      "links": [
        {
          "nodeId": "handoff",
          "criterionKey": "ch15-handoff",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "records",
          "criterionKey": "ch15-records",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "stakeholders",
          "criterionKey": "ch15-stakeholders",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "premature",
          "criterionKey": "ch15-premature",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "alignment",
          "criterionKey": "ch15-alignment",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "privacy",
          "criterionKey": "ch15-privacy",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "operations",
          "criterionKey": "ch15-operations",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "escalation",
          "criterionKey": "ch15-escalation",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "reviewers",
          "criterionKey": "ch15-reviewers",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "versioning",
          "criterionKey": "ch15-versioning",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "distribution",
          "criterionKey": "ch15-distribution",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "incident",
          "criterionKey": "ch15-incident",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "feedback",
          "criterionKey": "ch15-feedback",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        },
        {
          "nodeId": "audit",
          "criterionKey": "ch15-audit",
          "competencies": [
            "communication",
            "documentation",
            "collaboration"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "handoff",
        "criterionKey": "ch15-handoff",
        "criterion": "Dirección, TI y clínicas entienden distintas fechas",
        "evidenceToReview": [
          "Auditar, escuchar o difundir",
          "Difusión prematura llega a pacientes"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "records",
        "criterionKey": "ch15-records",
        "criterion": "Acta existente vs expectativas derivadas",
        "evidenceToReview": [
          "Registro de decisiones o alcance mínimo",
          "Acuerdo verbal no autoriza tratamiento"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "stakeholders",
        "criterionKey": "ch15-stakeholders",
        "criterion": "Necesidad clínica frente a soporte y privacidad",
        "evidenceToReview": [
          "Taller o definición de propietarios",
          "No confundir expectativa con compromiso"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "premature",
        "criterionKey": "ch15-premature",
        "criterion": "Confianza pública frente a privacidad",
        "evidenceToReview": [
          "Rectificación o contención",
          "Costo reputacional diferido"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "alignment",
        "criterionKey": "ch15-alignment",
        "criterion": "Meta, validación técnica e instrucción operativa",
        "evidenceToReview": [
          "Matriz de mensajes o acta",
          "Distintos niveles de autoridad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "privacy",
        "criterionKey": "ch15-privacy",
        "criterion": "Comunicaciones por canal y destinatario",
        "evidenceToReview": [
          "Aprobación por canal o solo personal",
          "No SMS externos sin base válida"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "operations",
        "criterionKey": "ch15-operations",
        "criterion": "Información suficiente vs brevedad para turnos",
        "evidenceToReview": [
          "Playbook o nota resumida",
          "Mala contingencia afecta continuidad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "escalation",
        "criterionKey": "ch15-escalation",
        "criterion": "Poder de detención y responsabilidades",
        "evidenceToReview": [
          "RACI o escalación condicionada",
          "Silencio no equivale a consentimiento"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "reviewers",
        "criterionKey": "ch15-reviewers",
        "criterion": "Resumen legible vs excepciones críticas",
        "evidenceToReview": [
          "Revisión trazable o versiones por rol",
          "No ocultar limitaciones"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "versioning",
        "criterionKey": "ch15-versioning",
        "criterion": "Fuente vigente frente a actas dispersas",
        "evidenceToReview": [
          "Fuente única o anexo",
          "Duplicación de instrucciones"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "distribution",
        "criterionKey": "ch15-distribution",
        "criterion": "Cobertura por audiencia y recursos disponibles",
        "evidenceToReview": [
          "Segmentado, general o interno",
          "Acuse no garantiza comprensión"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "incident",
        "criterionKey": "ch15-incident",
        "criterion": "Prácticas reales frente a mensajes entregados",
        "evidenceToReview": [
          "Verificación o bloqueo",
          "Uso de versión antigua"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "feedback",
        "criterionKey": "ch15-feedback",
        "criterion": "Instrucciones incompletas para incidentes",
        "evidenceToReview": [
          "Guía de caso o anexo condicionado",
          "Comprensión sin evidencia"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "audit",
        "criterionKey": "ch15-audit",
        "criterion": "Entrega de mensajes frente a entendimiento",
        "evidenceToReview": [
          "Trazabilidad o alcance limitado",
          "No afirmar efectividad certificada"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "audit",
        "choice": "traceable"
      },
      {
        "node": "audit",
        "choice": "bounded"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "f05773f72ecf7b6fac3b6986853ef08b0bf48a66f61a2999d99d52a1fc026df5"
  },
  {
    "chapter": 16,
    "title": "Identificar impactos",
    "activityKey": "detroid-ch16-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch16-impact-identification",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch16-impact-identification",
      "rubricVersion": "detroid-ch16-observations-v2",
      "links": [
        {
          "nodeId": "after-launch",
          "criterionKey": "ch16-after-launch",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "signals",
          "criterionKey": "ch16-signals",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "voices",
          "criterionKey": "ch16-voices",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "premature",
          "criterionKey": "ch16-premature",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "distribution",
          "criterionKey": "ch16-distribution",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "measurement",
          "criterionKey": "ch16-measurement",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "stakeholders",
          "criterionKey": "ch16-stakeholders",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "safety",
          "criterionKey": "ch16-safety",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "economics",
          "criterionKey": "ch16-economics",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "options",
          "criterionKey": "ch16-options",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "governance",
          "criterionKey": "ch16-governance",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "mitigation",
          "criterionKey": "ch16-mitigation",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "shock",
          "criterionKey": "ch16-shock",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "review",
          "criterionKey": "ch16-review",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "audit",
          "criterionKey": "ch16-audit",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "after-launch",
        "criterionKey": "ch16-after-launch",
        "criterion": "Promedio favorable y grupos afectados",
        "evidenceToReview": [
          "Señales, entrevistas o anuncio",
          "Triunfalismo genera daño reputacional"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "signals",
        "criterionKey": "ch16-signals",
        "criterion": "Indicadores y denominadores desiguales",
        "evidenceToReview": [
          "Segmentar o auditar captura",
          "Sesgo de casos reportados"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "voices",
        "criterionKey": "ch16-voices",
        "criterion": "Poder del diseñador y efectos en terceros",
        "evidenceToReview": [
          "Entrevistas protegidas o representación",
          "Riesgo de represalias"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "premature",
        "criterionKey": "ch16-premature",
        "criterion": "Mensaje comercial frente a seguridad",
        "evidenceToReview": [
          "Rectificar o suspender publicidad",
          "Quejas reales emergen"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "distribution",
        "criterionKey": "ch16-distribution",
        "criterion": "Beneficio agregado frente a inequidad local",
        "evidenceToReview": [
          "Mapa distributivo o umbrales por grupo",
          "El promedio oculta perjuicios"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "measurement",
        "criterionKey": "ch16-measurement",
        "criterion": "Percepción, datos, tiempo y descansos",
        "evidenceToReview": [
          "Triangular o línea base",
          "No atribuir efecto causal único"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "stakeholders",
        "criterionKey": "ch16-stakeholders",
        "criterion": "Costos cruzados e intereses dispares",
        "evidenceToReview": [
          "Consejo o contraste independiente",
          "Ausencia de voz de afectados"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "safety",
        "criterionKey": "ch16-safety",
        "criterion": "Optimización frente a descansos seguros",
        "evidenceToReview": [
          "Parar ruta o desactivar recomendación",
          "Ninguna opción acepta ruta insegura"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "economics",
        "criterionKey": "ch16-economics",
        "criterion": "Ahorros y costos transferidos",
        "evidenceToReview": [
          "Costeo total o presupuesto condicionado",
          "No confundir compensación y prevención"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "options",
        "criterionKey": "ch16-options",
        "criterion": "Riesgo severo versus cobertura del remedio",
        "evidenceToReview": [
          "Portafolio o foco",
          "Quedan grupos sin atención"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "governance",
        "criterionKey": "ch16-governance",
        "criterion": "Responsabilidades, seguridad y costos",
        "evidenceToReview": [
          "Dueños o escalación",
          "Datos personales no son sanción"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "mitigation",
        "criterionKey": "ch16-mitigation",
        "criterion": "Seguridad, atención y presupuesto",
        "evidenceToReview": [
          "Equilibrio, capacidad o limitar automatización",
          "Efectos diferidos por actores"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "shock",
        "criterionKey": "ch16-shock",
        "criterion": "Proveedor y demanda cambian supuestos",
        "evidenceToReview": [
          "Actualizar o contener",
          "Ahorro original ya no equivale al real"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "review",
        "criterionKey": "ch16-review",
        "criterion": "Síntesis global frente a heterogeneidad",
        "evidenceToReview": [
          "Registro o informe limitado",
          "No declarar que todos ganaron"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "audit",
        "criterionKey": "ch16-audit",
        "criterion": "Impactos de segundo orden y revisión",
        "evidenceToReview": [
          "Matriz o seguimiento",
          "Sin reparaciones automáticas"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "audit",
        "choice": "human-review"
      },
      {
        "node": "audit",
        "choice": "ongoing-review"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "1c86f5a2d948622b710c1a40f22e078d4f94fb9fb155ef0da9608489572f1952"
  },
  {
    "chapter": 17,
    "title": "Recuperar la situación",
    "activityKey": "detroid-ch17-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch17-recovery",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch17-recovery",
      "rubricVersion": "detroid-ch17-observations-v2",
      "links": [
        {
          "nodeId": "incident",
          "criterionKey": "ch17-incident",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        },
        {
          "nodeId": "containment",
          "criterionKey": "ch17-containment",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        },
        {
          "nodeId": "forensics",
          "criterionKey": "ch17-forensics",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        },
        {
          "nodeId": "premature",
          "criterionKey": "ch17-premature",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        },
        {
          "nodeId": "triage",
          "criterionKey": "ch17-triage",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        },
        {
          "nodeId": "contract",
          "criterionKey": "ch17-contract",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        },
        {
          "nodeId": "stakeholders",
          "criterionKey": "ch17-stakeholders",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        },
        {
          "nodeId": "resources",
          "criterionKey": "ch17-resources",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        },
        {
          "nodeId": "dependencies",
          "criterionKey": "ch17-dependencies",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        },
        {
          "nodeId": "options",
          "criterionKey": "ch17-options",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        },
        {
          "nodeId": "recovery-plan",
          "criterionKey": "ch17-recovery-plan",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        },
        {
          "nodeId": "setback",
          "criterionKey": "ch17-setback",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        },
        {
          "nodeId": "audit",
          "criterionKey": "ch17-audit",
          "competencies": [
            "diagnosis",
            "deescalation",
            "planning"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "incident",
        "criterionKey": "ch17-incident",
        "criterion": "Servicio y confianza frente a causa desconocida",
        "evidenceToReview": [
          "Contención, forense o promesa temprana",
          "Plazo arbitrario crea perjuicios"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "containment",
        "criterionKey": "ch17-containment",
        "criterion": "Disponibilidad y derechos del equipo",
        "evidenceToReview": [
          "Turnos seguros o límite de canal",
          "Ninguna opción exige trabajo indebido"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "forensics",
        "criterionKey": "ch17-forensics",
        "criterion": "Datos incompletos y cambio de sistema",
        "evidenceToReview": [
          "Cronología o grupos comparables",
          "No atribuir todos los incidentes a automatización"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "premature",
        "criterionKey": "ch17-premature",
        "criterion": "Narrativa comercial frente a evidencia",
        "evidenceToReview": [
          "Rectificar o revisar",
          "Promesa desmentida erosiona confianza"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "triage",
        "criterionKey": "ch17-triage",
        "criterion": "Casos de alto daño y volumen agregado",
        "evidenceToReview": [
          "Severidad o cola sencilla",
          "Afectados minoritarios podrían quedar atrás"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "contract",
        "criterionKey": "ch17-contract",
        "criterion": "SLA distintos y compensación no autorizada",
        "evidenceToReview": [
          "Revisar o solicitar oferta",
          "No inventar pago ni firmar acuerdos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "stakeholders",
        "criterionKey": "ch17-stakeholders",
        "criterion": "Clientes, técnicos y coordinación",
        "evidenceToReview": [
          "Puente colectivo o responsable único",
          "No sancionar sin evidencia"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "resources",
        "criterionKey": "ch17-resources",
        "criterion": "Especialista y costo del apoyo",
        "evidenceToReview": [
          "Prioridad o tercero autorizado",
          "Externalidad de dependencia"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "dependencies",
        "criterionKey": "ch17-dependencies",
        "criterion": "Criterios de recuperación por cuenta",
        "evidenceToReview": [
          "Gates o alcance parcial",
          "Una métrica no prueba reparación total"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "options",
        "criterionKey": "ch17-options",
        "criterion": "Alternativas de reparación reversibles",
        "evidenceToReview": [
          "Corregir, manual o aislar",
          "No tocar origen sin trazabilidad"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "recovery-plan",
        "criterionKey": "ch17-recovery-plan",
        "criterion": "Velocidad, sostenibilidad y costo",
        "evidenceToReview": [
          "Fases, contingencia o apoyo externo",
          "Resultados diferidos en auditoría"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "setback",
        "criterionKey": "ch17-setback",
        "criterion": "Recaída y daño fuera del tablero",
        "evidenceToReview": [
          "Verificar o mantener contención",
          "No compensar sin investigación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "audit",
        "criterionKey": "ch17-audit",
        "criterion": "Resultados reales vs promesas",
        "evidenceToReview": [
          "Dossier o continuación",
          "Sin aprobación automática"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "audit",
        "choice": "verified"
      },
      {
        "node": "audit",
        "choice": "conditional"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "696b2ae2f9b6ea0d8f018f5d003801372cb4be53a7c351b2677fc602fe5afeb4"
  },
  {
    "chapter": 18,
    "title": "Cambiar el proceso",
    "activityKey": "detroid-ch18-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch18-change-process",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch18-change-process",
      "rubricVersion": "detroid-ch18-observations-v2",
      "links": [
        {
          "nodeId": "repeat",
          "criterionKey": "ch18-repeat",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "mapping",
          "criterionKey": "ch18-mapping",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "people",
          "criterionKey": "ch18-people",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "shortcut",
          "criterionKey": "ch18-shortcut",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "causes",
          "criterionKey": "ch18-causes",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "data",
          "criterionKey": "ch18-data",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "governance",
          "criterionKey": "ch18-governance",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "options",
          "criterionKey": "ch18-options",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "capacity",
          "criterionKey": "ch18-capacity",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "pilot",
          "criterionKey": "ch18-pilot",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "measurement",
          "criterionKey": "ch18-measurement",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "implementation",
          "criterionKey": "ch18-implementation",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "stress",
          "criterionKey": "ch18-stress",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        },
        {
          "nodeId": "audit",
          "criterionKey": "ch18-audit",
          "competencies": [
            "diagnosis",
            "technical",
            "documentation"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "repeat",
        "criterionKey": "ch18-repeat",
        "criterion": "Recurrencia después de contención",
        "evidenceToReview": [
          "Mapeo, voces o regla unilateral",
          "Sin diagnóstico reaparece problema"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "mapping",
        "criterionKey": "ch18-mapping",
        "criterion": "Procedimiento escrito frente al trabajo real",
        "evidenceToReview": [
          "Separar causas o observar",
          "Falta de herramientas se oculta"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "people",
        "criterionKey": "ch18-people",
        "criterion": "Incentivos y responsabilidades laborales",
        "evidenceToReview": [
          "Revisar incentivos o capacitar",
          "No sancionar personas sin prueba"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "shortcut",
        "criterionKey": "ch18-shortcut",
        "criterion": "Mensaje de control sin recursos",
        "evidenceToReview": [
          "Rectificar o ensayar aislado",
          "La regla no elimina causa"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "causes",
        "criterionKey": "ch18-causes",
        "criterion": "Tres mecanismos sistémicos concurren",
        "evidenceToReview": [
          "Controles o priorizar retención",
          "Causa única es insuficiente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "data",
        "criterionKey": "ch18-data",
        "criterion": "Datos incompletos y grupos heterogéneos",
        "evidenceToReview": [
          "Estratos o prueba acotada",
          "Denominadores no comparables"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "governance",
        "criterionKey": "ch18-governance",
        "criterion": "Calidad y velocidad de operación",
        "evidenceToReview": [
          "Acordar controles o propietario",
          "No desplazar daños a turnos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "options",
        "criterionKey": "ch18-options",
        "criterion": "Controles técnicos, humanos e incentivos",
        "evidenceToReview": [
          "Comparar o limitar daños",
          "Conservar stop-rule"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "capacity",
        "criterionKey": "ch18-capacity",
        "criterion": "Tiempo de aprendizaje y compra",
        "evidenceToReview": [
          "Fases o financiamiento",
          "Equipo no da seguridad automáticamente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "pilot",
        "criterionKey": "ch18-pilot",
        "criterion": "Prueba segura y calidad de evidencia",
        "evidenceToReview": [
          "Sandbox, sombra o registro",
          "Ninguna ruta libera lote dudoso"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "measurement",
        "criterionKey": "ch18-measurement",
        "criterion": "Sesgos de volumen y seguridad",
        "evidenceToReview": [
          "Medición múltiple o límites",
          "No prometer eficacia causal"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "implementation",
        "criterionKey": "ch18-implementation",
        "criterion": "Intervenciones con costos diferidos",
        "evidenceToReview": [
          "Tecnología, revisión o incentivo",
          "Efectos solo son sintéticos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "stress",
        "criterionKey": "ch18-stress",
        "criterion": "Fallo recurrente bajo conectividad limitada",
        "evidenceToReview": [
          "Regresión o fallback",
          "No declarar validación prematura"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "audit",
        "criterionKey": "ch18-audit",
        "criterion": "Control documentado vs control probado",
        "evidenceToReview": [
          "Dossier o piloto",
          "No afirmar implantación"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "audit",
        "choice": "sustain"
      },
      {
        "node": "audit",
        "choice": "staged"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "c11de23a6feddac6e3ea43ff93338d75dcf7c9c0eeb7ec1ee81a5f6262dd7477"
  },
  {
    "chapter": 19,
    "title": "Intereses y evidencia",
    "activityKey": "detroid-ch19-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch19-interests-evidence",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch19-interests-evidence",
      "rubricVersion": "detroid-ch19-observations-v2",
      "links": [
        {
          "nodeId": "reflection",
          "criterionKey": "ch19-reflection",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "portfolio",
          "criterionKey": "ch19-portfolio",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "role-mapping",
          "criterionKey": "ch19-role-mapping",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "premature",
          "criterionKey": "ch19-premature",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "evidence-audit",
          "criterionKey": "ch19-evidence-audit",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "interviews",
          "criterionKey": "ch19-interviews",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "gap-map",
          "criterionKey": "ch19-gap-map",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "task-sample",
          "criterionKey": "ch19-task-sample",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "mentor-review",
          "criterionKey": "ch19-mentor-review",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "practice",
          "criterionKey": "ch19-practice",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "support",
          "criterionKey": "ch19-support",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "options",
          "criterionKey": "ch19-options",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "governance",
          "criterionKey": "ch19-governance",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "challenge",
          "criterionKey": "ch19-challenge",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "review",
          "criterionKey": "ch19-review",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "reflection",
        "criterionKey": "ch19-reflection",
        "criterion": "Afinidades personales y evidencias incompletas",
        "evidenceToReview": [
          "Portafolio, roles o autoafirmación",
          "Interés no constituye acreditación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "portfolio",
        "criterionKey": "ch19-portfolio",
        "criterion": "Trabajo de equipo frente a contribución individual",
        "evidenceToReview": [
          "Procedencia o patrones",
          "Denominadores cambiaron"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "role-mapping",
        "criterionKey": "ch19-role-mapping",
        "criterion": "Responsabilidades distintas por posición",
        "evidenceToReview": [
          "Tareas o mentoría",
          "Evitar títulos genéricos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "premature",
        "criterionKey": "ch19-premature",
        "criterion": "Autoevaluación frente a evidencia revisada",
        "evidenceToReview": [
          "Rectificar o practicar",
          "No conferir niveles"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "evidence-audit",
        "criterionKey": "ch19-evidence-audit",
        "criterion": "Documentos asistidos y atribución correcta",
        "evidenceToReview": [
          "Etiquetar o revisión",
          "Procedencia incompleta"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "interviews",
        "criterionKey": "ch19-interviews",
        "criterion": "Interés y realidad cotidiana de roles",
        "evidenceToReview": [
          "Contrastar u observar",
          "Prestigio no mide ajuste"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "gap-map",
        "criterionKey": "ch19-gap-map",
        "criterion": "Mapa de habilidades con evidencia desigual",
        "evidenceToReview": [
          "Priorizar brechas o explorar",
          "No sumar métricas de juego como aptitud"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "task-sample",
        "criterionKey": "ch19-task-sample",
        "criterion": "Tres tareas reales simuladas",
        "evidenceToReview": [
          "Analítica, proyectos o aprendizaje",
          "Elección no es selección laboral"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "mentor-review",
        "criterionKey": "ch19-mentor-review",
        "criterion": "Autonomía y consentimiento",
        "evidenceToReview": [
          "Rúbrica o preguntas",
          "Privacidad del participante"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "practice",
        "criterionKey": "ch19-practice",
        "criterion": "Señales de fortaleza y necesidad de ayuda",
        "evidenceToReview": [
          "Reflexión o práctica guiada",
          "Memoria no es transferencia"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "support",
        "criterionKey": "ch19-support",
        "criterion": "Capacidad de acompañamiento y gastos",
        "evidenceToReview": [
          "Ruta progresiva o pares",
          "No imponer cargas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "options",
        "criterionKey": "ch19-options",
        "criterion": "Tres trayectorias sin ranking absoluto",
        "evidenceToReview": [
          "Elegir práctica por preferencia",
          "Retroalimentación diferida"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "governance",
        "criterionKey": "ch19-governance",
        "criterion": "Privacidad y exposición del portafolio",
        "evidenceToReview": [
          "Privado o consentimiento",
          "No publicar niveles no aprobados"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "challenge",
        "criterionKey": "ch19-challenge",
        "criterion": "Caso nuevo y cambio de preferencias",
        "evidenceToReview": [
          "Triangular o mantener hipótesis",
          "Necesidad de contexto independiente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "review",
        "criterionKey": "ch19-review",
        "criterion": "Intereses, experiencia y futuro",
        "evidenceToReview": [
          "Portafolio provisional o nuevos pasos",
          "Sin cambio de puesto ni certificado"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "review",
        "choice": "passport"
      },
      {
        "node": "review",
        "choice": "next-step"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "cdff4cb4125c67cabfb32b5818f5c9b870b2f694d4698fa0965e5cc3c8cb5306"
  },
  {
    "chapter": 20,
    "title": "Caso puente",
    "activityKey": "detroid-ch20-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch20-bridge-case",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch20-bridge-case",
      "rubricVersion": "detroid-ch20-observations-v2",
      "links": [
        {
          "nodeId": "transfer",
          "criterionKey": "ch20-transfer",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "discovery",
          "criterionKey": "ch20-discovery",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "analytics",
          "criterionKey": "ch20-analytics",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "early",
          "criterionKey": "ch20-early",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "segments",
          "criterionKey": "ch20-segments",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "requirements",
          "criterionKey": "ch20-requirements",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "privacy",
          "criterionKey": "ch20-privacy",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "economics",
          "criterionKey": "ch20-economics",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "role-boundary",
          "criterionKey": "ch20-role-boundary",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "proposal",
          "criterionKey": "ch20-proposal",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "negotiation",
          "criterionKey": "ch20-negotiation",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "handoff",
          "criterionKey": "ch20-handoff",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "execution",
          "criterionKey": "ch20-execution",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "setback",
          "criterionKey": "ch20-setback",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        },
        {
          "nodeId": "audit",
          "criterionKey": "ch20-audit",
          "competencies": [
            "communication",
            "diagnosis",
            "negotiation"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "transfer",
        "criterionKey": "ch20-transfer",
        "criterion": "Roles superpuestos y valor no demostrado",
        "evidenceToReview": [
          "Investigar, analizar o vender",
          "Oferta basada en clicks perjudica la confianza"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "discovery",
        "criterionKey": "ch20-discovery",
        "criterion": "Necesidades desiguales de tres áreas",
        "evidenceToReview": [
          "Mapear funciones o caso de trabajo",
          "No extrapolar entrevistas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "analytics",
        "criterionKey": "ch20-analytics",
        "criterion": "Datos y denominadores incompatibles",
        "evidenceToReview": [
          "Cohortes o hipótesis",
          "No deducir valor de eventos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "early",
        "criterionKey": "ch20-early",
        "criterion": "Presión por ingresos y restricciones de cliente",
        "evidenceToReview": [
          "Retirar o condicionar",
          "Costo diferido de promesa"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "segments",
        "criterionKey": "ch20-segments",
        "criterion": "Responsabilidad y acceso por unidad",
        "evidenceToReview": [
          "Matriz o piloto autorizado",
          "Riesgo de cruzar datos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "requirements",
        "criterionKey": "ch20-requirements",
        "criterion": "Indicadores de éxito y presupuesto",
        "evidenceToReview": [
          "Criterios o continuidad",
          "No confundir entrenamiento y retorno"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "privacy",
        "criterionKey": "ch20-privacy",
        "criterion": "Segregación corporativa y privacidad",
        "evidenceToReview": [
          "Agregados o área voluntaria",
          "No rankear personas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "economics",
        "criterionKey": "ch20-economics",
        "criterion": "Renovación vs valor incremental incierto",
        "evidenceToReview": [
          "Escenarios o umbral",
          "Retorno no atribuible"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "role-boundary",
        "criterionKey": "ch20-role-boundary",
        "criterion": "Tres trabajos y una única práctica",
        "evidenceToReview": [
          "Tres artefactos o foco",
          "Una simulación no certifica tres roles"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "proposal",
        "criterionKey": "ch20-proposal",
        "criterion": "Prueba limitada y presupuesto",
        "evidenceToReview": [
          "Piloto reversible u ofertas",
          "Acuerdo no vinculante"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "negotiation",
        "criterionKey": "ch20-negotiation",
        "criterion": "Patrocinador, seguridad y operación",
        "evidenceToReview": [
          "Concesiones o intención",
          "Necesidad de firmas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "handoff",
        "criterionKey": "ch20-handoff",
        "criterion": "Traspasos de diagnóstico, cuenta y analítica",
        "evidenceToReview": [
          "RACI o control reducido",
          "Denominador variable"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "execution",
        "criterionKey": "ch20-execution",
        "criterion": "Tres tipos de práctica profesional",
        "evidenceToReview": [
          "Adopción, cuenta o métricas",
          "Revisión diferida y ayudas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "setback",
        "criterionKey": "ch20-setback",
        "criterion": "Reorganización invalida comparación simple",
        "evidenceToReview": [
          "Rebasar o posponer",
          "No dar por firmado"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "audit",
        "criterionKey": "ch20-audit",
        "criterion": "Competencias observadas con límites",
        "evidenceToReview": [
          "Portafolio o exploración",
          "No contratación ni certificación"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "audit",
        "choice": "portfolio"
      },
      {
        "node": "audit",
        "choice": "explore"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "5fae4c163435833c4f28d6e6cb045200c1de6d8315d82271dbab9efb23349463"
  },
  {
    "chapter": 21,
    "title": "Revisar la exploración",
    "activityKey": "detroid-ch21-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch21-review-exploration",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch21-review-exploration",
      "rubricVersion": "detroid-ch21-observations-v2",
      "links": [
        {
          "nodeId": "review-request",
          "criterionKey": "ch21-review-request",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "governance",
          "criterionKey": "ch21-governance",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "portfolio",
          "criterionKey": "ch21-portfolio",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "ranking",
          "criterionKey": "ch21-ranking",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "comparability",
          "criterionKey": "ch21-comparability",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "representativeness",
          "criterionKey": "ch21-representativeness",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "bias-review",
          "criterionKey": "ch21-bias-review",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "representation",
          "criterionKey": "ch21-representation",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "mentor",
          "criterionKey": "ch21-mentor",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "preferences",
          "criterionKey": "ch21-preferences",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "options",
          "criterionKey": "ch21-options",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "plan",
          "criterionKey": "ch21-plan",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "communication",
          "criterionKey": "ch21-communication",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "setback",
          "criterionKey": "ch21-setback",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        },
        {
          "nodeId": "audit",
          "criterionKey": "ch21-audit",
          "competencies": [
            "diagnosis",
            "documentation",
            "planning"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "review-request",
        "criterionKey": "ch21-review-request",
        "criterion": "Pedir ranking sin evidencia comparable",
        "evidenceToReview": [
          "Límites o clasificación inmediata",
          "Daño por clasificación prematura"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "governance",
        "criterionKey": "ch21-governance",
        "criterion": "Propósito del uso de datos y permiso",
        "evidenceToReview": [
          "Consentimiento o reporte agregado",
          "Distribución no autorizada"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "portfolio",
        "criterionKey": "ch21-portfolio",
        "criterion": "Autonomía y procedencia de ejemplos",
        "evidenceToReview": [
          "Etiquetar o planear evidencia",
          "No atribuir trabajo ajeno"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "ranking",
        "criterionKey": "ch21-ranking",
        "criterion": "Afirmaciones sin consentimiento",
        "evidenceToReview": [
          "Retirar o limitar",
          "Confianza y privacidad diferidas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "comparability",
        "criterionKey": "ch21-comparability",
        "criterion": "Repetición guiada frente a caso nuevo",
        "evidenceToReview": [
          "Criterios o nueva prueba",
          "Familiaridad no es transferencia"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "representativeness",
        "criterionKey": "ch21-representativeness",
        "criterion": "Acceso desigual a práctica y accesibilidad",
        "evidenceToReview": [
          "Ajustes o segunda oportunidad",
          "No castigar apoyos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "bias-review",
        "criterionKey": "ch21-bias-review",
        "criterion": "Resultados llamativos frente a criterios múltiples",
        "evidenceToReview": [
          "Varios revisores o incertidumbre",
          "Sesgo de confirmación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "representation",
        "criterionKey": "ch21-representation",
        "criterion": "Responsabilidades distintas por función",
        "evidenceToReview": [
          "Tarea específica o puente",
          "Escalas genéricas desinforman"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "mentor",
        "criterionKey": "ch21-mentor",
        "criterion": "Revisores con criterios contrapuestos",
        "evidenceToReview": [
          "Calibrar o solicitar segunda opinión",
          "Disenso no es fallo automático"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "preferences",
        "criterionKey": "ch21-preferences",
        "criterion": "Autonomía y cambios de interés",
        "evidenceToReview": [
          "Agencia o hipótesis revisable",
          "Ascenso no es objetivo universal"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "options",
        "criterionKey": "ch21-options",
        "criterion": "Práctica nueva, mentoría o no cambio",
        "evidenceToReview": [
          "Experimentos, acompañamiento o elección",
          "Sin imposición de rutas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "plan",
        "criterionKey": "ch21-plan",
        "criterion": "Presupuesto y acceso justo",
        "evidenceToReview": [
          "Criterios o piloto limitado",
          "Sesgo en selección de práctica"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "communication",
        "criterionKey": "ch21-communication",
        "criterion": "Información precisa y privacidad",
        "evidenceToReview": [
          "Devolución privada o resumen",
          "Feedback no equivale a certificado"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "setback",
        "criterionKey": "ch21-setback",
        "criterion": "Revocación de consentimiento",
        "evidenceToReview": [
          "Revisar acceso o restringir",
          "No conservar exposición indebida"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "audit",
        "criterionKey": "ch21-audit",
        "criterion": "Resultados metodológicos del programa",
        "evidenceToReview": [
          "Revisión o resultados provisionales",
          "No ranking automático"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "audit",
        "choice": "reviewed"
      },
      {
        "node": "audit",
        "choice": "provisional"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "3256f7c7120e7d6743a3e88129a84894dc289f919a3be79e7990ea2f26c57e9b"
  },
  {
    "chapter": 22,
    "title": "Proyecto integrador",
    "activityKey": "detroid-ch22-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch22-integrative-project",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch22-integrative-project",
      "rubricVersion": "detroid-ch22-observations-v2",
      "links": [
        {
          "nodeId": "mandate",
          "criterionKey": "ch22-mandate",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "discovery",
          "criterionKey": "ch22-discovery",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "measurement",
          "criterionKey": "ch22-measurement",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "premature",
          "criterionKey": "ch22-premature",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "stakeholders",
          "criterionKey": "ch22-stakeholders",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "privacy",
          "criterionKey": "ch22-privacy",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "diagnosis",
          "criterionKey": "ch22-diagnosis",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "dependencies",
          "criterionKey": "ch22-dependencies",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "resources",
          "criterionKey": "ch22-resources",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "options",
          "criterionKey": "ch22-options",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "negotiation",
          "criterionKey": "ch22-negotiation",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "plan",
          "criterionKey": "ch22-plan",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "architecture",
          "criterionKey": "ch22-architecture",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "execution",
          "criterionKey": "ch22-execution",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "shock",
          "criterionKey": "ch22-shock",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "review",
          "criterionKey": "ch22-review",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        },
        {
          "nodeId": "audit",
          "criterionKey": "ch22-audit",
          "competencies": [
            "planning",
            "technical",
            "collaboration"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "mandate",
        "criterionKey": "ch22-mandate",
        "criterion": "Plazo y tres clientes independientes",
        "evidenceToReview": [
          "Alcance, baseline o promesa",
          "Compromiso excesivo impacta más tarde"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "discovery",
        "criterionKey": "ch22-discovery",
        "criterion": "Objetivos diferentes por cliente",
        "evidenceToReview": [
          "Entrevista o criterios",
          "Uso no equivale a resultado"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "measurement",
        "criterionKey": "ch22-measurement",
        "criterion": "Denominadores distintos y duplicación",
        "evidenceToReview": [
          "Recalcular o limitar",
          "Métricas engañosas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "premature",
        "criterionKey": "ch22-premature",
        "criterion": "Mensaje y acceso indebido",
        "evidenceToReview": [
          "Retirar o sandbox",
          "No permitir filtración de tenants"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "stakeholders",
        "criterionKey": "ch22-stakeholders",
        "criterion": "Prioridades técnicas y comerciales incompatibles",
        "evidenceToReview": [
          "Criterios o foco",
          "Promesas sin evidencia"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "privacy",
        "criterionKey": "ch22-privacy",
        "criterion": "Acceso por tenant y empleado",
        "evidenceToReview": [
          "Matriz o agregados",
          "No exponer datos de terceros"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "diagnosis",
        "criterionKey": "ch22-diagnosis",
        "criterion": "Varias causas compiten",
        "evidenceToReview": [
          "Contrastar o riesgo crítico",
          "No acreditar aprendizaje"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "dependencies",
        "criterionKey": "ch22-dependencies",
        "criterion": "Integración, QA y autorizaciones",
        "evidenceToReview": [
          "Grafo o un cliente",
          "No operar sin gates"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "resources",
        "criterionKey": "ch22-resources",
        "criterion": "Personas escasas y costo recurrente",
        "evidenceToReview": [
          "Mapa o reserva",
          "Capacidad no nominal"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "options",
        "criterionKey": "ch22-options",
        "criterion": "Automatización, trazabilidad y formación",
        "evidenceToReview": [
          "Comparar o mínimo",
          "No hay opción universal"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "negotiation",
        "criterionKey": "ch22-negotiation",
        "criterion": "Fechas comunes con aprobaciones diferentes",
        "evidenceToReview": [
          "Hitos o condiciones",
          "No hay firma automática"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "plan",
        "criterionKey": "ch22-plan",
        "criterion": "Calidad frente a tiempo comercial",
        "evidenceToReview": [
          "Gates o piloto",
          "Escrituras reales bloqueadas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "architecture",
        "criterionKey": "ch22-architecture",
        "criterion": "Idempotencia y claves por tenant",
        "evidenceToReview": [
          "Aislar o lectura",
          "Riesgo de atribución errónea"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "execution",
        "criterionKey": "ch22-execution",
        "criterion": "Tres modos de demostrar razonamiento",
        "evidenceToReview": [
          "Flujo, academia o tablero",
          "Efecto en auditoría"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "shock",
        "criterionKey": "ch22-shock",
        "criterion": "Proveedor, política y denominador cambiantes",
        "evidenceToReview": [
          "Contener o limitar",
          "No declarar retorno causal"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "review",
        "criterionKey": "ch22-review",
        "criterion": "Seis etapas integradas con ayuda",
        "evidenceToReview": [
          "Matriz o pruebas futuras",
          "Un caso no certifica"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "audit",
        "criterionKey": "ch22-audit",
        "criterion": "Portafolio con límites y QA pendiente",
        "evidenceToReview": [
          "Revisión humana o seguimiento",
          "Sin liberar producción"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "audit",
        "choice": "human-gate"
      },
      {
        "node": "audit",
        "choice": "followup"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "b2d19dc318ae8b2e8053fb48d5a450f26b4333d05185a450dba8a0861a861dc4"
  },
  {
    "chapter": 23,
    "title": "Caso nuevo",
    "activityKey": "detroid-ch23-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch23-unseen-transfer-case",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch23-unseen-transfer-case",
      "rubricVersion": "detroid-ch23-observations-v2",
      "links": [
        {
          "nodeId": "handoff",
          "criterionKey": "ch23-handoff",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "evidence",
          "criterionKey": "ch23-evidence",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "actors",
          "criterionKey": "ch23-actors",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "premature",
          "criterionKey": "ch23-premature",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "constraints",
          "criterionKey": "ch23-constraints",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "demand",
          "criterionKey": "ch23-demand",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "permissions",
          "criterionKey": "ch23-permissions",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "economics",
          "criterionKey": "ch23-economics",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "tradeoffs",
          "criterionKey": "ch23-tradeoffs",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "handover",
          "criterionKey": "ch23-handover",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "plan",
          "criterionKey": "ch23-plan",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "disruption",
          "criterionKey": "ch23-disruption",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "reversal",
          "criterionKey": "ch23-reversal",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        },
        {
          "nodeId": "audit",
          "criterionKey": "ch23-audit",
          "competencies": [
            "diagnosis",
            "data",
            "planning"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "handoff",
        "criterionKey": "ch23-handoff",
        "criterion": "Promesa pública y tres cadenas operativas",
        "evidenceToReview": [
          "Investigación, actores o anuncio",
          "Prometer no crea autorizaciones"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "evidence",
        "criterionKey": "ch23-evidence",
        "criterion": "Entradas y solicitudes no son contratos",
        "evidenceToReview": [
          "Revisar procedencia o segmentar",
          "Duplicados ocultos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "actors",
        "criterionKey": "ch23-actors",
        "criterion": "Intereses divergentes y privacidad",
        "evidenceToReview": [
          "Escucha y responsables",
          "No difundir necesidades personales"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "premature",
        "criterionKey": "ch23-premature",
        "criterion": "Urgencia comercial vs capacidad",
        "evidenceToReview": [
          "Rectificación o aclaración",
          "Daños al incumplir"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "constraints",
        "criterionKey": "ch23-constraints",
        "criterion": "Aforo, ascensor y accesibilidad",
        "evidenceToReview": [
          "Verificación o límite",
          "Certificación externa pendiente"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "demand",
        "criterionKey": "ch23-demand",
        "criterion": "Distintas franjas y tipos de contrato",
        "evidenceToReview": [
          "Segmentar o mínimo",
          "Métricas incomparables"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "permissions",
        "criterionKey": "ch23-permissions",
        "criterion": "Permisos diferenciados",
        "evidenceToReview": [
          "Mínimo acceso o simulación",
          "El contrato no está firmado"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "economics",
        "criterionKey": "ch23-economics",
        "criterion": "Costos y penalizaciones inciertos",
        "evidenceToReview": [
          "Comparación o reserva",
          "Evitar orden de compra"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "tradeoffs",
        "criterionKey": "ch23-tradeoffs",
        "criterion": "Aforo, accesibilidad y costo",
        "evidenceToReview": [
          "Matriz o fase reducida",
          "No todo beneficio es simultáneo"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "handover",
        "criterionKey": "ch23-handover",
        "criterion": "Recepción y proveedor usan claves distintas",
        "evidenceToReview": [
          "Identificador único o control manual",
          "Duplicidad de servicios"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "plan",
        "criterionKey": "ch23-plan",
        "criterion": "Ensayar tarea novedosa y limitada",
        "evidenceToReview": [
          "Integridad, accesibilidad o traslado",
          "Tres consecuencias diferidas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "disruption",
        "criterionKey": "ch23-disruption",
        "criterion": "Cambian condiciones críticas",
        "evidenceToReview": [
          "Replantear o bloquear",
          "Seguridad no puede omitirse"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "reversal",
        "criterionKey": "ch23-reversal",
        "criterion": "Aforo y costos siguen inciertos",
        "evidenceToReview": [
          "Revisión o estimación",
          "No generar factura real"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "audit",
        "criterionKey": "ch23-audit",
        "criterion": "Transferencia a un contexto nuevo",
        "evidenceToReview": [
          "Portafolio o nueva práctica",
          "No convertir ejercicio en credencial"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "audit",
        "choice": "novel-review"
      },
      {
        "node": "audit",
        "choice": "another-case"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "ba7962f6eaf518e37b3dc97d544c30925b358a86fc95fe39aa98c5a805c48f54"
  },
  {
    "chapter": 24,
    "title": "Plan de desarrollo",
    "activityKey": "detroid-ch24-evidence-v2",
    "mapping": {
      "scenarioId": "detroid-ch24-development-plan",
      "scenarioVersion": 2,
      "caseFamilyKey": "detroid-ch24-development-plan",
      "rubricVersion": "detroid-ch24-observations-v2",
      "links": [
        {
          "nodeId": "planning-request",
          "criterionKey": "ch24-planning-request",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "evidence-review",
          "criterionKey": "ch24-evidence-review",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "preferences",
          "criterionKey": "ch24-preferences",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "premature",
          "criterionKey": "ch24-premature",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "constraints",
          "criterionKey": "ch24-constraints",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "support",
          "criterionKey": "ch24-support",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "baseline",
          "criterionKey": "ch24-baseline",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "priorities",
          "criterionKey": "ch24-priorities",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "design",
          "criterionKey": "ch24-design",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "reviewer",
          "criterionKey": "ch24-reviewer",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "measurement",
          "criterionKey": "ch24-measurement",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "resources",
          "criterionKey": "ch24-resources",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "options",
          "criterionKey": "ch24-options",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "checkpoint",
          "criterionKey": "ch24-checkpoint",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "transfer",
          "criterionKey": "ch24-transfer",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        },
        {
          "nodeId": "review",
          "criterionKey": "ch24-review",
          "competencies": [
            "planning",
            "documentation",
            "communication"
          ]
        }
      ]
    },
    "criteria": [
      {
        "nodeId": "planning-request",
        "criterionKey": "ch24-planning-request",
        "criterion": "Métricas ficticias frente a desarrollo real",
        "evidenceToReview": [
          "Revisar, escuchar o calificar",
          "La autocalificación destruye confianza"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "evidence-review",
        "criterionKey": "ch24-evidence-review",
        "criterion": "Atribución asistida y tareas conocidas",
        "evidenceToReview": [
          "Rastreo o casos nuevos",
          "Sin evidencia diversa no hay nivel"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "preferences",
        "criterionKey": "ch24-preferences",
        "criterion": "Intereses frente a condiciones de trabajo",
        "evidenceToReview": [
          "Objetivos o entrevistas",
          "No confundir promoción con éxito"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "premature",
        "criterionKey": "ch24-premature",
        "criterion": "Privacidad y recomendación desautorizada",
        "evidenceToReview": [
          "Retractar o restringir",
          "Reparar acceso indebido"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "constraints",
        "criterionKey": "ch24-constraints",
        "criterion": "Cuatro horas por semana y turnos variables",
        "evidenceToReview": [
          "30/60/90 o mínimo",
          "No imponer horas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "support",
        "criterionKey": "ch24-support",
        "criterion": "Mentoría y consentimiento",
        "evidenceToReview": [
          "Control de datos o apoyo entre pares",
          "No compartir expedientes"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "baseline",
        "criterionKey": "ch24-baseline",
        "criterion": "Tareas y resultados observables",
        "evidenceToReview": [
          "Outcome o materiales",
          "Horas de curso no equivalen a transferencia"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "priorities",
        "criterionKey": "ch24-priorities",
        "criterion": "Tiempo escaso y habilidades comunes",
        "evidenceToReview": [
          "Prioridad o foco",
          "Brechas desconocidas"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "design",
        "criterionKey": "ch24-design",
        "criterion": "Aprendizaje espiral frente a repetición",
        "evidenceToReview": [
          "Caso nuevo o micropráctica",
          "No evaluar memorizar"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "reviewer",
        "criterionKey": "ch24-reviewer",
        "criterion": "Revisores con dominio limitado",
        "evidenceToReview": [
          "Rúbricas o reflexión",
          "No recomendar promoción"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "measurement",
        "criterionKey": "ch24-measurement",
        "criterion": "Competencias observables y esfuerzo",
        "evidenceToReview": [
          "Transferencia o bitácora",
          "Progreso no es certificación"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "resources",
        "criterionKey": "ch24-resources",
        "criterion": "Costo de revisión y autorizaciones",
        "evidenceToReview": [
          "Mentoría focal o recursos existentes",
          "No usar datos reales"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "options",
        "criterionKey": "ch24-options",
        "criterion": "Tres trayectorias con concesiones",
        "evidenceToReview": [
          "Analítica, coordinación o híbrida",
          "Efectos diferidos sintéticos"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "checkpoint",
        "criterionKey": "ch24-checkpoint",
        "criterion": "Cambio de turno y mentoría ausente",
        "evidenceToReview": [
          "Adaptar o pausar",
          "Consentimiento y tiempo real"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "transfer",
        "criterionKey": "ch24-transfer",
        "criterion": "Caso nuevo todavía no revisado",
        "evidenceToReview": [
          "Revisión o límites",
          "No dar resultados por aprobados"
        ],
        "requiresHumanReview": true
      },
      {
        "nodeId": "review",
        "criterionKey": "ch24-review",
        "criterion": "Autonomía de la participante",
        "evidenceToReview": [
          "Plan completo o acotado",
          "No asignar puesto, nivel o credencial"
        ],
        "requiresHumanReview": true
      }
    ],
    "terminalPairs": [
      {
        "node": "review",
        "choice": "individual-plan"
      },
      {
        "node": "review",
        "choice": "reversible-plan"
      }
    ],
    "reviewStatus": "pending_human_approval",
    "bindingHash": "fbac04f970d12bb337c2ecf9abc99256f3a9ca85d7c184df7425062b975c8ed2"
  }
];
