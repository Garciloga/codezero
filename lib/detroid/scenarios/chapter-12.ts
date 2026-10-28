import type {Scenario} from '../engine.ts';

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
