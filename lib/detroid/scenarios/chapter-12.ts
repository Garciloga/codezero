import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_12: Scenario = {
  "id": "detroid-ch12-verify-results",
  "version": 1,
  "start": "headline",
  "initial": {
    "trust": 48,
    "capacity": 65,
    "budget": 105,
    "risk": 28,
    "evidence": 18
  },
  "nodes": [
    {
      "id": "headline",
      "title": "Mirador Formación (empresa ficticia) reporta que tras un nuevo programa de aprendizaje los tickets de soporte disminuyeron 22%. Dirección quiere anunciar éxito, pero simultáneamente cambió la mezcla de clientes y se introdujo un filtro de tickets duplicados.",
      "choices": [
        {
          "id": "definitions",
          "label": "Auditar definición de ticket, usuarios expuestos y ventana anterior antes de atribuir el cambio al programa",
          "next": "definitions",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -7
          }
        },
        {
          "id": "interview",
          "label": "Hablar con alumnos, supervisores y Soporte para entender usos reales y consecuencias no medidas",
          "next": "field",
          "delta": {
            "capacity": -7,
            "trust": 5,
            "evidence": 8
          }
        },
        {
          "id": "claim",
          "label": "Enviar el 22% como impacto del programa sin advertir que el sistema de tickets cambió",
          "next": "premature",
          "delta": {
            "trust": 7,
            "risk": 12
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "trust": -15,
                "evidence": -7,
                "risk": 10
              }
            }
          ]
        }
      ]
    },
    {
      "id": "definitions",
      "title": "El indicador antes incluía tickets repetidos y después los agrupa. Además la base de usuarios creció y se incorporaron cuentas con productos menos complejos.",
      "choices": [
        {
          "id": "recalculate",
          "label": "Reconstruir una línea base comparable por cliente, volumen de uso y tipo de problema",
          "next": "cohorts",
          "delta": {
            "capacity": -10,
            "evidence": 16,
            "risk": -7
          }
        },
        {
          "id": "limitations",
          "label": "Redactar una hipótesis provisional de mejora y pedir datos históricos que puedan contradecirla",
          "next": "governance",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "field",
      "title": "Soporte observa menos errores básicos, pero más escalaciones complejas. Los alumnos valoran el curso y otros declaran que prefieren apoyo presencial; satisfacción no confirma transferencia.",
      "choices": [
        {
          "id": "observe",
          "label": "Revisar una muestra consentida de casos reales y comparar errores de tarea, ayudas y tiempo de resolución",
          "next": "cohorts",
          "delta": {
            "capacity": -9,
            "evidence": 13,
            "trust": 4,
            "risk": -4
          }
        },
        {
          "id": "ask",
          "label": "Acordar con responsables una evaluación de transferencia por tarea y comprobar sesgo de selección",
          "next": "outcomes",
          "delta": {
            "capacity": -7,
            "evidence": 10,
            "trust": 3
          }
        }
      ]
    },
    {
      "id": "premature",
      "title": "Comercial publica internamente el porcentaje como ahorro. Finanzas encuentra que el gasto de soporte se mantuvo y las escalaciones de alta complejidad aumentaron.",
      "choices": [
        {
          "id": "correct",
          "label": "Rectificar atribución y explicar que el 22% no está ajustado por duplicados ni por complejidad",
          "next": "governance",
          "delta": {
            "trust": -6,
            "evidence": 9,
            "risk": -7
          }
        },
        {
          "id": "qualify",
          "label": "Sostener que existe una señal provisional y acordar un estudio de costos y resultados antes de afirmar beneficio",
          "next": "economics",
          "delta": {
            "capacity": -4,
            "trust": 2,
            "evidence": 6,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "cohorts",
      "title": "Los usuarios del programa fueron elegidos por líderes y tenían mayor experiencia inicial. Una cohorte de comparación tuvo alta rotación y usó productos diferentes.",
      "choices": [
        {
          "id": "matching",
          "label": "Definir límites de comparabilidad, segmentar exposición y experiencia previa y documentar muestras excluidas",
          "next": "outcomes",
          "delta": {
            "capacity": -9,
            "evidence": 16,
            "risk": -6
          }
        },
        {
          "id": "new-window",
          "label": "Declarar insuficiencia de comparabilidad y proponer nueva ventana de medición controlada",
          "next": "governance",
          "delta": {
            "capacity": -5,
            "evidence": 11,
            "trust": 3,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "outcomes",
      "title": "El responsable académico solicita medir comportamiento: ejecución independiente de tareas, errores críticos y mantenimiento tras treinta días. Solo existe una encuesta de satisfacción y registros de soporte.",
      "choices": [
        {
          "id": "tasks",
          "label": "Diseñar evaluación de transferencia con rúbrica humana, casos nuevos y registro de ayuda utilizada",
          "next": "economics",
          "delta": {
            "capacity": -11,
            "evidence": 14,
            "risk": -5
          }
        },
        {
          "id": "proxy",
          "label": "Utilizar registros de soporte como proxy descriptivo con advertencia sobre cobertura incompleta",
          "next": "instrument",
          "delta": {
            "capacity": -5,
            "evidence": 8,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "governance",
      "title": "Aprendizaje, Comercial y Finanzas discrepan sobre qué indicador justifica invertir otra vez. El área de privacidad solo admite datos agregados y revisión de evidencia autorizada.",
      "choices": [
        {
          "id": "shared",
          "label": "Acordar dimensiones separadas: uso, desempeño observado, costo, transferencia y limitaciones",
          "next": "economics",
          "delta": {
            "capacity": -7,
            "trust": 6,
            "evidence": 12,
            "risk": -5
          }
        },
        {
          "id": "pilot-report",
          "label": "Publicar un resumen exploratorio sin identificar personas, junto con una nueva solicitud de evaluación",
          "next": "instrument",
          "delta": {
            "capacity": -4,
            "trust": 3,
            "evidence": 7,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "economics",
      "title": "El volumen de tickets aparentemente bajó, pero la duración media creció. Un proveedor elevó el costo del soporte especializado y la capacitación tiene un costo de oportunidad.",
      "choices": [
        {
          "id": "total-cost",
          "label": "Comparar costos completos de soporte y formación por cohorte, evitando convertir reducción de volumen en ahorro",
          "next": "instrument",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "risk": -6
          }
        },
        {
          "id": "ranges",
          "label": "Presentar banda cualitativa de escenarios de costos y pedir facturas verificadas antes de estimar retorno",
          "next": "evaluation",
          "delta": {
            "capacity": -5,
            "evidence": 8,
            "budget": -4,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "instrument",
      "title": "La evaluación futura podría ser una repetición del mismo examen, casos de transferencia distintos o revisión de entregables reales. El tiempo del personal es limitado.",
      "choices": [
        {
          "id": "new-case",
          "label": "Preparar casos nuevos con revisión humana y registrar independencia, asistencia y riesgos críticos",
          "next": "evaluation",
          "delta": {
            "capacity": -10,
            "budget": -9,
            "evidence": 14,
            "risk": -5
          },
          "later": [
            {
              "at": "readout",
              "delta": {
                "evidence": 11,
                "trust": 4
              }
            }
          ]
        },
        {
          "id": "operational",
          "label": "Muestrear trabajo observado con consentimientos y criterios claros de anonimización y revisión",
          "next": "evaluation",
          "delta": {
            "capacity": -9,
            "budget": -6,
            "evidence": 10,
            "trust": 5
          },
          "later": [
            {
              "at": "readout",
              "delta": {
                "evidence": 8,
                "budget": -5
              }
            }
          ]
        },
        {
          "id": "repeat",
          "label": "Repetir la prueba de conocimiento actual con advertencia de que la memoria no demuestra transferencia",
          "next": "evaluation",
          "delta": {
            "capacity": -5,
            "budget": -3,
            "evidence": 4,
            "risk": 6
          },
          "later": [
            {
              "at": "readout",
              "delta": {
                "evidence": 2,
                "risk": 6
              }
            }
          ]
        }
      ]
    },
    {
      "id": "evaluation",
      "title": "Tras un mes simulado aparecen datos incompletos: un equipo mejoró la velocidad, otro la precisión y algunos participantes recibieron mucha ayuda. No debes sumar todo en una única calificación.",
      "choices": [
        {
          "id": "stratify",
          "label": "Separar por tarea, asistencia, revisión y exposición sin crear ranking de personas",
          "next": "confounder",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "limits",
          "label": "Informar señales por equipo y calidad de datos, sin inferir rendimiento de personas sin evidencia",
          "next": "confounder",
          "delta": {
            "capacity": 3,
            "evidence": 7,
            "trust": 2,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "confounder",
      "title": "Se detecta que hubo un cambio de producto y un equipo recibió mentoría externa durante el periodo. La mejora observada puede tener múltiples causas.",
      "choices": [
        {
          "id": "triangulate",
          "label": "Distinguir mentoría, complejidad del producto y entrenamiento antes de sostener causalidad",
          "next": "readout",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "risk": -6
          }
        },
        {
          "id": "bounded",
          "label": "Conservar estimación descriptiva, listar causas rivales y proponer nuevas observaciones independientes",
          "next": "readout",
          "delta": {
            "capacity": -4,
            "evidence": 8,
            "trust": 3,
            "risk": 1
          }
        }
      ]
    },
    {
      "id": "readout",
      "title": "La dirección quiere decidir si extender la formación. Los resultados son heterogéneos y todavía no existe evidencia sostenida de mejora o reducción de gastos atribuible al programa.",
      "choices": [
        {
          "id": "reviewed",
          "label": "Entregar resultados por dimensión, limitaciones, evidencia trazable y plan de revisión independiente",
          "next": "review",
          "delta": {
            "capacity": -8,
            "trust": 5,
            "evidence": 13,
            "risk": -6
          }
        },
        {
          "id": "conditional",
          "label": "Recomendar expansión limitada con umbrales de revisión y decisión revocable, sin prometer retorno",
          "next": "review",
          "delta": {
            "capacity": -4,
            "budget": -7,
            "trust": 2,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "review",
      "title": "El comité exige una conclusión defendible: qué cambió, qué falta comprobar, cómo validar habilidades sin premiar repeticiones y si procede otra inversión.",
      "choices": [
        {
          "id": "method",
          "label": "Registrar inferencias soportadas, señales no probadas, propuesta de caso nuevo y revisión humana antes de escalar",
          "next": "method-end",
          "delta": {
            "capacity": -5,
            "evidence": 14,
            "trust": 5
          }
        },
        {
          "id": "future",
          "label": "Conservar el programa como piloto condicionado y solicitar datos comparables de un periodo adicional",
          "next": "future-end",
          "delta": {
            "capacity": 3,
            "trust": -3,
            "evidence": 7,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "method-end",
      "title": "Cierre con verificación limitada y trazable: no existe evidencia suficiente para adjudicar causalidad general, ahorro o competencia validada automáticamente.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "future-end",
      "title": "Cierre de seguimiento: la inversión futura sigue condicionada a medición comparable y revisión humana, no a un único porcentaje promocional.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Dossier editor-only: no se publica con el recorrido. */
export const CHAPTER_12_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 12,
  "stageId": "execute",
  "title": "Verificar resultados",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "customer_success",
    "title": "Responsable de valor y resultados de aprendizaje",
    "competencyKeys": [
      "data",
      "diagnosis",
      "planning",
      "documentation",
      "communication",
      "collaboration"
    ]
  },
  "company": {
    "name": "Mirador Formación",
    "sector": "Aprendizaje corporativo B2B ficticio",
    "fictional": true,
    "operatingConstraints": [
      "Reducción aparente de tickets 22%",
      "Cambio simultáneo de registro y productos",
      "Ausencia de cohorte equivalente",
      "Reglas de revisión y privacidad por persona"
    ]
  },
  "context": "Un programa de capacitación parece producir menos incidentes mientras cambiaron simultáneamente las herramientas de medición, los productos y la composición de participantes.",
  "problem": "Diferenciar resultados descriptivos, transferencia observada, costo real y atribución causal evitando señales infladas o certificación automática.",
  "actors": [
    {
      "name": "Julia, dirección general",
      "objective": "Comunicar un beneficio cuantificado",
      "constraint": "Decisión anual de inversión próxima"
    },
    {
      "name": "Eduardo, soporte",
      "objective": "Reducir carga de errores sin ocultar complejidad",
      "constraint": "Duración promedio de casos subió"
    },
    {
      "name": "Alicia, responsable académica",
      "objective": "Demostrar transferencia a nuevas tareas",
      "constraint": "Solo posee satisfacción y asistencia"
    },
    {
      "name": "Esteban, finanzas",
      "objective": "Contrastar coste marginal y oportunidad",
      "constraint": "Gastos especializados no disminuyeron"
    },
    {
      "name": "Carolina, privacidad",
      "objective": "Revisar solo datos permitidos",
      "constraint": "No autoriza ranking ni exposición personal"
    }
  ],
  "information": {
    "knownAtStart": [
      "Reporte de tickets -22%",
      "Nueva forma de deduplicación de casos",
      "Programa de capacitación reciente"
    ],
    "uncertainAtStart": [
      "Costos equivalentes de soporte",
      "Composición de usuarios antes/después",
      "Autonomía real del personal",
      "Confusión por mentoría y cambio de producto"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "headline",
      "primary": true,
      "competingInterests": "Éxito aparente frente a causalidad",
      "tradeoffs": "Auditoría, entrevistas o anuncio",
      "delayedRisk": "Atribución adelantada daña credibilidad"
    },
    {
      "nodeId": "definitions",
      "primary": true,
      "competingInterests": "Cambio de denominador vs mejora real",
      "tradeoffs": "Línea base o hipótesis provisional",
      "delayedRisk": "Duplicados alteran la métrica"
    },
    {
      "nodeId": "field",
      "primary": false,
      "competingInterests": "Experiencia de alumnos frente a desempeño observable",
      "tradeoffs": "Observación o evaluación por tareas",
      "delayedRisk": "Satisfacción no demuestra transferencia"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Narrativa comercial frente a finanzas verificables",
      "tradeoffs": "Rectificación o acotación",
      "delayedRisk": "Promesa reaparece en revisión"
    },
    {
      "nodeId": "cohorts",
      "primary": true,
      "competingInterests": "Selección de alumnos y grupos no equivalentes",
      "tradeoffs": "Segmentación o nueva muestra",
      "delayedRisk": "Sesgo de atribución"
    },
    {
      "nodeId": "outcomes",
      "primary": true,
      "competingInterests": "Actividad educativa y desempeño real",
      "tradeoffs": "Casos humanos o proxy descriptivo",
      "delayedRisk": "Ausencia de observación independientes"
    },
    {
      "nodeId": "governance",
      "primary": true,
      "competingInterests": "Finanzas, Comercial y Academia no miden lo mismo",
      "tradeoffs": "Métricas separadas o informe preliminar",
      "delayedRisk": "No se puede promediar aprendizaje y gasto"
    },
    {
      "nodeId": "economics",
      "primary": true,
      "competingInterests": "Menos tickets pero mayor costo unitario",
      "tradeoffs": "Costo completo o intervalo",
      "delayedRisk": "ROI sin denominadores"
    },
    {
      "nodeId": "instrument",
      "primary": true,
      "competingInterests": "Medición de memoria vs transferencia",
      "tradeoffs": "Caso nuevo, muestra observada o repetición",
      "delayedRisk": "Independencia y ayuda afectan evidencia"
    },
    {
      "nodeId": "evaluation",
      "primary": true,
      "competingInterests": "Progresos heterogéneos entre áreas",
      "tradeoffs": "Estratificar o informar límites",
      "delayedRisk": "No construir ranking de personas"
    },
    {
      "nodeId": "confounder",
      "primary": true,
      "competingInterests": "Cambios externos simultáneos",
      "tradeoffs": "Triangulación o reporte con reservas",
      "delayedRisk": "La mejora no tiene fuente única"
    },
    {
      "nodeId": "readout",
      "primary": true,
      "competingInterests": "Ampliar formación vs conservar incertidumbre",
      "tradeoffs": "Informe validable o expansión controlada",
      "delayedRisk": "Efecto no demostrado no es ROI"
    },
    {
      "nodeId": "review",
      "primary": true,
      "competingInterests": "Conclusión analítica y decisión comercial",
      "tradeoffs": "Revisión metodológica o nuevo periodo",
      "delayedRisk": "No atribuir nivel ni certificación"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "method-end",
      "outcome": "Medición multidimensional con límites y trazabilidad",
      "review": "Evaluar casos independientes, ayudas, costos y revisión humana"
    },
    {
      "nodeId": "future-end",
      "outcome": "Hipótesis de mejora aún no suficiente para aprobar escala",
      "review": "Acordar segunda muestra y evaluación de transferencia"
    }
  ],
  "humanReview": {
    "artifact": "Informe de resultados: definiciones, baseline, confusores, costos, evidencias observadas, limitaciones y revisión humana",
    "questions": [
      "¿Por qué 22% menos tickets no implica un 22% de ahorro?",
      "¿Qué información sería necesaria para atribuir cambios al programa?",
      "¿Cómo distingues repetición guiada de transferencia independiente?",
      "¿Qué recomendación sería reversible si el siguiente caso contradice el resultado?"
    ],
    "limitations": "Resultados ficticios y no atribuibles a personas reales; no conceden niveles, certificados ni retorno financiero garantizado."
  }
};
