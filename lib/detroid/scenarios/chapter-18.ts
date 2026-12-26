import type {Scenario} from '../engine.ts';

export const CHAPTER_18: Scenario = {
  "id": "detroid-ch18-change-process",
  "version": 1,
  "start": "repeat",
  "initial": {
    "trust": 49,
    "capacity": 61,
    "budget": 126,
    "risk": 31,
    "evidence": 18
  },
  "nodes": [
    {
      "id": "repeat",
      "title": "Marea Alimentos (distribuidora ficticia de productos refrigerados) sufrió por tercera vez errores de trazabilidad en despacho. La última crisis se contuvo, pero las correcciones manuales, los incentivos de rapidez y la falta de controles entre turnos siguen presentes.",
      "choices": [
        {
          "id": "process-map",
          "label": "Reconstruir cómo funciona realmente el despacho, incluidas excepciones y traspasos, antes de redactar un nuevo procedimiento",
          "next": "mapping",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "voices",
          "label": "Escuchar a conductores, calidad, almacén y clientes afectados para localizar atajos y fricciones no documentados",
          "next": "people",
          "delta": {
            "capacity": -7,
            "trust": 6,
            "evidence": 9
          }
        },
        {
          "id": "memo",
          "label": "Publicar una nueva regla de 'cero errores' sin revisar incentivos ni capacidad, suponiendo que la advertencia cambiará conductas",
          "next": "shortcut",
          "delta": {
            "capacity": 4,
            "trust": 4,
            "risk": 12
          },
          "later": [
            {
              "at": "stress",
              "delta": {
                "trust": -14,
                "capacity": -9,
                "risk": 11
              }
            }
          ]
        }
      ]
    },
    {
      "id": "mapping",
      "title": "El procedimiento exige escaneo doble, pero el turno de noche no dispone de lectores suficientes y el sistema reintenta entradas sin identificar duplicados. El papel cubre excepciones fuera de la telemetría.",
      "choices": [
        {
          "id": "constraints",
          "label": "Separar falla de herramientas, secuencia y carga laboral; documentar dónde aparecen correcciones no verificadas",
          "next": "causes",
          "delta": {
            "capacity": -10,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "samples",
          "label": "Observar una muestra por turno con consentimiento y comparar registro digital contra guía física sin alterar movimientos reales",
          "next": "data",
          "delta": {
            "capacity": -8,
            "evidence": 12,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "people",
      "title": "El personal explica que recibe bonificaciones por rapidez y pierde tiempo al detener entregas dudosas. Un cliente detectó etiquetas correctas asociadas a lote equivocado.",
      "choices": [
        {
          "id": "incentives",
          "label": "Revisar indicadores de volumen frente a calidad y seguridad, evitando atribuir errores automáticamente a trabajadores",
          "next": "causes",
          "delta": {
            "capacity": -8,
            "trust": 7,
            "evidence": 12,
            "risk": -7
          }
        },
        {
          "id": "training",
          "label": "Proponer capacitación focalizada y verificación de herramientas, declarando que formar no elimina fallos de diseño",
          "next": "data",
          "delta": {
            "capacity": -6,
            "budget": -5,
            "evidence": 8,
            "risk": 1
          }
        }
      ]
    },
    {
      "id": "shortcut",
      "title": "Supervisores repiten la regla nueva, pero un turno carece de lectores y los registros manuales crecen. Calidad reporta que una sanción individual no corregiría la ausencia de controles.",
      "choices": [
        {
          "id": "retract",
          "label": "Retirar la acusación implícita, solicitar evidencia y revisar condiciones materiales antes de publicar instrucciones definitivas",
          "next": "causes",
          "delta": {
            "trust": -5,
            "evidence": 10,
            "risk": -6
          }
        },
        {
          "id": "sandbox",
          "label": "Preparar una propuesta de prueba offline en entorno sintético y suspender sanciones por el fallo del proceso",
          "next": "governance",
          "delta": {
            "capacity": -5,
            "evidence": 7,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "causes",
      "title": "Se identifican tres causas que interactúan: infraestructura incompleta, incentivos que premian volumen y excepción manual sin revisión. Ninguna explica por sí sola todos los incidentes.",
      "choices": [
        {
          "id": "systemic",
          "label": "Dibujar controles preventivos y detectivos para cada causa, con propietarios y criterio de fallo seguro",
          "next": "data",
          "delta": {
            "capacity": -9,
            "evidence": 16,
            "risk": -8
          }
        },
        {
          "id": "priority",
          "label": "Empezar por bloquear despachos con identidad de lote ambigua, sin afirmar que eso resuelve incentivos y carga",
          "next": "options",
          "delta": {
            "capacity": -5,
            "evidence": 8,
            "risk": -6
          }
        }
      ]
    },
    {
      "id": "data",
      "title": "Los datos históricos tienen huecos y los tiempos de operación cambiaron tras el último incidente. Hay sucursales con volúmenes muy distintos; el indicador global confunde comparaciones.",
      "choices": [
        {
          "id": "stratify",
          "label": "Construir línea base por turno, sucursal y calidad de registros, conservando casos excluidos",
          "next": "governance",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "control",
          "label": "Elegir una prueba limitada con controles de comparabilidad y documentar qué no puede observarse aún",
          "next": "options",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "governance",
      "title": "Calidad exige retención de lotes no verificables. Operaciones desea evitar cuellos de botella y representantes del turno piden criterios claros antes de aceptar una nueva tarea.",
      "choices": [
        {
          "id": "joint",
          "label": "Definir responsabilidades, cargas, aprobaciones y stop-rule con personal afectado y el área de calidad",
          "next": "options",
          "delta": {
            "capacity": -9,
            "trust": 6,
            "evidence": 13,
            "risk": -8
          }
        },
        {
          "id": "owner",
          "label": "Designar propietario de proceso y reunir excepciones no resueltas para un piloto acotado",
          "next": "capacity",
          "delta": {
            "capacity": -4,
            "evidence": 7,
            "trust": 2,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "options",
      "title": "Existen tres cambios compatibles con seguridad: escaneo idempotente y equipos suficientes, doble verificación humana o revisión de incentivos con alertas de excepción.",
      "choices": [
        {
          "id": "design",
          "label": "Comparar costo y modo de fallo de cada alternativa, diseñando redundancia cuando una herramienta se cae",
          "next": "capacity",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "minimal",
          "label": "Proponer una regla temporal de retener registros dudosos y registrar todas las excepciones mientras se prepara infraestructura",
          "next": "pilot",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "trust": -3,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "capacity",
      "title": "El turno nocturno solo admite capacitación breve. Compras puede adquirir lectores adicionales, pero no están disponibles antes de dos semanas. El sistema actual permite prueba en sandbox.",
      "choices": [
        {
          "id": "phases",
          "label": "Separar mitigación inmediata de rediseño duradero y fijar criterios de aceptación por turno",
          "next": "pilot",
          "delta": {
            "capacity": -9,
            "evidence": 13,
            "trust": 4,
            "risk": -6
          }
        },
        {
          "id": "fund",
          "label": "Reservar presupuesto para equipos y pruebas, sin asumir que la compra eliminará errores de identificación",
          "next": "measurement",
          "delta": {
            "budget": -14,
            "capacity": -4,
            "evidence": 8,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "pilot",
      "title": "Diseñas un piloto que no debe poner en circulación producto dudoso. Debes optar por pruebas offline, ensayo supervisado de controles o revisión de proceso con datos sintéticos.",
      "choices": [
        {
          "id": "sandbox",
          "label": "Simular idempotencia de escaneo y pérdida de conectividad con datos sintéticos, sin soltar inventario no verificado",
          "next": "measurement",
          "delta": {
            "capacity": -11,
            "budget": -10,
            "evidence": 16,
            "risk": -8
          }
        },
        {
          "id": "shadow",
          "label": "Probar la doble revisión en paralelo a controles vigentes sin sustituirlos y medir carga adicional",
          "next": "measurement",
          "delta": {
            "capacity": -10,
            "budget": -7,
            "evidence": 12,
            "risk": -5
          }
        },
        {
          "id": "review",
          "label": "Ensayar registro de excepciones y capacitación con ejemplos sintéticos, reportando qué controles siguen sin validar",
          "next": "measurement",
          "delta": {
            "capacity": -7,
            "evidence": 10,
            "trust": 4,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "measurement",
      "title": "La mejora observada podría deberse al menor volumen en el turno piloto. Auditoría recuerda que el objetivo no es solo acelerar: debe reducirse la trazabilidad dudosa sin degradar seguridad.",
      "choices": [
        {
          "id": "fair",
          "label": "Medir errores por unidad verificable, carga laboral, excepciones, reintentos y desempeño de la regla de bloqueo",
          "next": "implementation",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "limits",
          "label": "Presentar señales descriptivas y proponer una segunda fase comparable antes de recomendar expansión",
          "next": "implementation",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "implementation",
      "title": "El plan debe especificar qué cambio proponer para un ensayo posterior a autorizaciones: hardware y reintentos, verificación asistida o reequilibrio de incentivos y excepciones.",
      "choices": [
        {
          "id": "technical",
          "label": "Priorizar idempotencia y escáneres autorizados con control de excepciones y reversión",
          "next": "stress",
          "delta": {
            "capacity": -12,
            "budget": -18,
            "evidence": 13,
            "risk": -7
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "evidence": 12,
                "budget": -6
              }
            }
          ]
        },
        {
          "id": "human",
          "label": "Definir revisión humana dual en registros dudosos y turnos seguros, con costo operativo explícito",
          "next": "stress",
          "delta": {
            "capacity": -13,
            "budget": -9,
            "trust": 5,
            "risk": -6
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": 6,
                "capacity": -5
              }
            }
          ]
        },
        {
          "id": "incentives",
          "label": "Revisar indicadores de supervisión y formar en verificación, sin retirar controles de retención vigentes",
          "next": "stress",
          "delta": {
            "capacity": -9,
            "budget": -8,
            "trust": 7,
            "evidence": 7,
            "risk": -5
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "evidence": 10,
                "trust": 4
              }
            }
          ]
        }
      ]
    },
    {
      "id": "stress",
      "title": "Una interrupción de conectividad simulada vuelve a generar registros en cola, y un lote sin etiqueta precisa debe permanecer retenido. El diseño no se considera probado hasta repetir regresiones.",
      "choices": [
        {
          "id": "regression",
          "label": "Registrar la falla, revisar reintentos y crear pruebas negativas por turno antes de solicitar validación",
          "next": "audit",
          "delta": {
            "capacity": -10,
            "evidence": 14,
            "risk": -8
          }
        },
        {
          "id": "fallback",
          "label": "Mantener excepción en cuarentena y plan manual autorizado, con nueva ventana de ensayo y controles explícitos",
          "next": "audit",
          "delta": {
            "capacity": -5,
            "trust": -2,
            "evidence": 9,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "audit",
      "title": "El comité de proceso compara procedimientos antiguos, incentivos, capacitación, riesgos y fallos de piloto. Un documento puede estar aprobado editorialmente sin haber certificado el nuevo control.",
      "choices": [
        {
          "id": "sustain",
          "label": "Entregar mapa de controles, responsables, evidencias, indicadores, capacitación y gates para revisión humana",
          "next": "controlled-end",
          "delta": {
            "capacity": -7,
            "evidence": 15,
            "trust": 5
          }
        },
        {
          "id": "staged",
          "label": "Proponer fase limitada y seguimiento de excepciones, conservando bloqueada cualquier operación no validada",
          "next": "pending-end",
          "delta": {
            "capacity": 3,
            "evidence": 8,
            "trust": -3,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "controlled-end",
      "title": "Cierre de rediseño documentado: cambios propuestos sujetos a aprobación, pruebas de seguridad y revisión humana; no consta implantación real.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "pending-end",
      "title": "Cierre de proceso en revisión: la contención permanece y las causas estructurales necesitan evidencia adicional.",
      "terminal": true,
      "choices": []
    }
  ]
};
