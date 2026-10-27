import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_07: Scenario = {
  "id": "detroid-ch07-impact-urgency",
  "version": 1,
  "start": "morning",
  "initial": {
    "trust": 52,
    "capacity": 56,
    "budget": 125,
    "risk": 24,
    "evidence": 18
  },
  "nodes": [
    {
      "id": "morning",
      "title": "Litoral Frío (operador logístico ficticio) enfrenta tres frentes en ocho horas: un sensor muestra temperatura anómala en un almacén, un cliente exige 160 entregas y un proveedor anuncia una penalización. Solo hay un equipo técnico de guardia.",
      "choices": [
        {
          "id": "safety-first",
          "label": "Pedir trazabilidad y aislar temporalmente producto del almacén señalado antes de reprogramar, aunque se acumulan entregas",
          "next": "quality",
          "delta": {
            "capacity": -8,
            "trust": -3,
            "risk": -7,
            "evidence": 8
          }
        },
        {
          "id": "customer-first",
          "label": "Acordar primero con el cliente ventanas de entrega y validar que solo salga inventario con controles vigentes",
          "next": "customer",
          "delta": {
            "capacity": -6,
            "trust": 6,
            "evidence": 4,
            "risk": 2
          }
        },
        {
          "id": "workforce-first",
          "label": "Confirmar personal, turnos y capacidad real de emergencia antes de anunciar prioridades definitivas",
          "next": "operations",
          "delta": {
            "capacity": -6,
            "evidence": 9,
            "trust": 3
          }
        }
      ]
    },
    {
      "id": "quality",
      "title": "Calidad indica que el sensor podría estar descalibrado, pero el historial de la cámara tiene un vacío de dos horas. No puede liberar ese producto sin comprobación.",
      "choices": [
        {
          "id": "trace",
          "label": "Solicitar segunda medición independiente e inventario por lote con retención preventiva hasta verificar",
          "next": "triage",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -8,
            "budget": -6
          }
        },
        {
          "id": "relocate",
          "label": "Trasladar producto retenido a otra cámara controlada sin liberar mercancía, a costa de presupuesto y capacidad",
          "next": "constraints",
          "delta": {
            "capacity": -11,
            "budget": -12,
            "trust": 3,
            "risk": -6
          }
        }
      ]
    },
    {
      "id": "customer",
      "title": "El cliente acepta modificar el orden de rutas, pero su equipo necesita saber cuáles envíos tienen trazabilidad completa. Comercial teme una penalización por demora.",
      "choices": [
        {
          "id": "split",
          "label": "Negociar despachar inventario ya verificado y retener el incierto, documentando el alcance",
          "next": "triage",
          "delta": {
            "capacity": -7,
            "trust": 6,
            "budget": -4,
            "risk": -3
          }
        },
        {
          "id": "renegotiate",
          "label": "Proponer reprogramación completa del tramo afectado con revisión a cuatro horas y coste contractual explícito",
          "next": "constraints",
          "delta": {
            "trust": -4,
            "capacity": 2,
            "budget": -8,
            "risk": -6
          }
        }
      ]
    },
    {
      "id": "operations",
      "title": "El turno tiene dos especialistas exhaustos y un externo disponible mañana. Operaciones puede reordenar rutas, pero necesita coordinación de calidad y proveedor.",
      "choices": [
        {
          "id": "rest",
          "label": "Proteger descansos y acotar operación a inventario verificado, desplazando compromisos secundarios",
          "next": "constraints",
          "delta": {
            "capacity": -5,
            "trust": 2,
            "risk": -6,
            "budget": -4
          }
        },
        {
          "id": "rotate",
          "label": "Movilizar turno alterno con compensación y acompañamiento de Calidad, sin horas extra no autorizadas",
          "next": "triage",
          "delta": {
            "budget": -9,
            "capacity": 5,
            "trust": 3,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "triage",
      "title": "La última lectura indica un sensor inestable. Parte del inventario está documentado como seguro, pero el resto debe permanecer retenido. No se ha acordado un denominador de entrega a tiempo.",
      "choices": [
        {
          "id": "separate",
          "label": "Separar inventario verificado y retenido; construir métricas por lote y destino",
          "next": "dependencies",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "trust": 3,
            "risk": -4
          }
        },
        {
          "id": "contract",
          "label": "Solicitar a Legal interpretación de penalizaciones mientras Calidad verifica sensores",
          "next": "governance",
          "delta": {
            "capacity": -5,
            "budget": -3,
            "evidence": 6,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "constraints",
      "title": "Finanzas puede habilitar transporte refrigerado externo o aceptar una penalización parcial. El soporte técnico no llegará antes de tres horas y otro cliente tiene entregas críticas.",
      "choices": [
        {
          "id": "simulate",
          "label": "Comparar coste de logística externa con incumplimiento y afectación de clientes, sin olvidar límites de seguridad",
          "next": "dependencies",
          "delta": {
            "capacity": -7,
            "evidence": 12,
            "budget": -3,
            "risk": -2
          }
        },
        {
          "id": "conserve",
          "label": "Reservar el transporte externo para cargas verificadas de máxima criticidad, manteniendo otra mercancía retenida",
          "next": "governance",
          "delta": {
            "budget": -8,
            "capacity": -4,
            "trust": 3,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "dependencies",
      "title": "Hay una sola unidad de transporte de respaldo y un inspector disponible al mediodía. Tu plan para un cliente puede desplazar recursos de otro.",
      "choices": [
        {
          "id": "matrix",
          "label": "Ordenar compromisos por daño potencial, reversibilidad, dependencia y evidencia; explicar los criterios",
          "next": "governance",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "trust": 4,
            "risk": -5
          }
        },
        {
          "id": "deadline",
          "label": "Priorizar plazos contractuales de entregas verificadas y registrar lo que quedará sin atender",
          "next": "portfolio",
          "delta": {
            "capacity": -3,
            "budget": 3,
            "trust": -3,
            "risk": 6
          }
        }
      ]
    },
    {
      "id": "governance",
      "title": "Calidad solo aprueba movimientos seguros, Finanzas quiere tope de gasto y Comercial exige visibilidad. Debes dar prioridad sin sacrificar controles obligatorios.",
      "choices": [
        {
          "id": "agreement",
          "label": "Acordar umbrales de liberación de inventario verificado, gasto autorizado y comunicación a ambos clientes",
          "next": "portfolio",
          "delta": {
            "capacity": -7,
            "evidence": 10,
            "trust": 6,
            "risk": -4
          }
        },
        {
          "id": "limited",
          "label": "Definir un plan mínimo reversible y elevar a comité el conflicto presupuestal restante",
          "next": "portfolio",
          "delta": {
            "capacity": 2,
            "budget": 3,
            "trust": -2,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "portfolio",
      "title": "Tienes tres medidas factibles: inspección ampliada con entregas escalonadas, camión externo para inventario verificado o pausa contractual temporal del lote afectado.",
      "choices": [
        {
          "id": "inspect",
          "label": "Ampliar inspección y coordinar ruta escalonada; preserva evidencia pero consume horas y margen",
          "next": "shock",
          "delta": {
            "budget": -16,
            "capacity": -12,
            "evidence": 12,
            "risk": -6
          },
          "later": [
            {
              "at": "followup",
              "delta": {
                "evidence": 9,
                "trust": 4
              }
            }
          ]
        },
        {
          "id": "external",
          "label": "Contratar transporte externo para stock autorizado y mantener en cuarentena el incierto; evita parte de la demora a mayor coste",
          "next": "shock",
          "delta": {
            "budget": -26,
            "capacity": -6,
            "trust": 7,
            "risk": -4
          },
          "later": [
            {
              "at": "followup",
              "delta": {
                "budget": -8,
                "risk": 2
              }
            }
          ]
        },
        {
          "id": "freeze",
          "label": "Suspender el tramo no verificado y pactar reprogramación, reservando capacidad para incidentes adicionales",
          "next": "shock",
          "delta": {
            "budget": -9,
            "capacity": 6,
            "trust": -6,
            "risk": -8
          },
          "later": [
            {
              "at": "followup",
              "delta": {
                "trust": -5,
                "evidence": 6
              }
            }
          ]
        }
      ]
    },
    {
      "id": "shock",
      "title": "Un segundo sensor reporta una anomalía breve. El inspector confirma algunos lotes estables, pero no puede garantizar todo el inventario y un cliente amenaza con rescindir.",
      "choices": [
        {
          "id": "isolate",
          "label": "Contener el nuevo grupo dudoso, activar cadena de comunicación por cliente y revisar el plan con datos disponibles",
          "next": "followup",
          "delta": {
            "capacity": -9,
            "evidence": 12,
            "trust": 4,
            "risk": -8
          }
        },
        {
          "id": "sequence",
          "label": "Mantener despachos de lotes verificados y calendarizar inspección independiente de los nuevos reportes",
          "next": "followup",
          "delta": {
            "capacity": -5,
            "budget": -4,
            "trust": 2,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "followup",
      "title": "Cierra la jornada. Debes justificar por qué protegiste determinadas tareas, qué no realizaste y qué criterios permitirán reordenar mañana.",
      "choices": [
        {
          "id": "transparent",
          "label": "Entregar matriz de riesgo y oportunidad, pendientes por cliente, costos y revisión conjunta de Calidad",
          "next": "reviewed-end",
          "delta": {
            "evidence": 13,
            "capacity": -5,
            "trust": 5
          }
        },
        {
          "id": "conditional",
          "label": "Presentar plan ejecutivo de continuidad con límites y condiciones de liberación y escalamiento aún por resolver",
          "next": "limited-end",
          "delta": {
            "capacity": 3,
            "budget": 3,
            "trust": 2,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "reviewed-end",
      "title": "Cierre de priorización trazable: se protegió el inventario sin validación y se hicieron concesiones. Se requiere verificación real y revisión del responsable.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "limited-end",
      "title": "Cierre condicionado: los compromisos están definidos para lotes controlados, pero el coste y los riesgos de mañana exigen una nueva priorización.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Editor-only dossier: exclude from serialized participant responses. */
export const CHAPTER_07_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 7,
  "stageId": "prioritize",
  "title": "Impacto y urgencia",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Gerente de operaciones y continuidad",
    "competencyKeys": [
      "prioritization",
      "planning",
      "communication",
      "collaboration",
      "data"
    ]
  },
  "company": {
    "name": "Litoral Frío",
    "sector": "Cadena de frío logística ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Ocho horas para reorganizar",
      "Un solo equipo técnico de guardia",
      "Mercancía no verificada siempre retenida",
      "Presupuesto y transporte externo limitados",
      "Dos clientes con intereses distintos"
    ]
  },
  "context": "Un sensor de almacén genera duda sobre un subconjunto de inventario mientras convergen compromisos comerciales, recursos limitados y una posible penalización.",
  "problem": "Priorizar tareas interdependientes por impacto, reversibilidad, evidencia y urgencia sin confundir plazo contractual con riesgo de seguridad ni liberar inventario sin aprobación.",
  "actors": [
    {
      "name": "Mariela, jefa de Calidad",
      "objective": "Resguardar trazabilidad y control de lotes",
      "constraint": "Prohíbe liberar mercancía sin verificación"
    },
    {
      "name": "Pablo, gestor de grandes cuentas",
      "objective": "Conservar 160 entregas y confianza comercial",
      "constraint": "El cliente exige hora de comunicación"
    },
    {
      "name": "Sergio, líder de almacén",
      "objective": "Proteger descanso y carga de turno",
      "constraint": "Dos técnicos fatigados"
    },
    {
      "name": "Nadia, directora financiera",
      "objective": "Limitar gasto de contingencia",
      "constraint": "Presupuesto externo acotado"
    },
    {
      "name": "Elisa, responsable de transporte",
      "objective": "Planificar rutas verificadas",
      "constraint": "Una sola unidad alternativa"
    }
  ],
  "information": {
    "knownAtStart": [
      "Lectura anómala",
      "160 entregas en riesgo",
      "Una cámara y equipo de guardia afectados"
    ],
    "uncertainAtStart": [
      "Veracidad del sensor",
      "Qué lotes afectados tienen trazabilidad",
      "Impactos secundarios sobre otros clientes",
      "Coste real de reprogramación"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "morning",
      "primary": true,
      "competingInterests": "Calidad, Comercial, personal y urgencia",
      "tradeoffs": "Aislar, negociar primero o verificar capacidad",
      "delayedRisk": "Primer foco condiciona confianza y carga"
    },
    {
      "nodeId": "quality",
      "primary": true,
      "competingInterests": "Seguridad obligatoria vs capacidad y coste",
      "tradeoffs": "Segunda medida o traslado seguro",
      "delayedRisk": "No liberar sin validación"
    },
    {
      "nodeId": "customer",
      "primary": false,
      "competingInterests": "Plazos y contratos vs información cierta",
      "tradeoffs": "Despacho verificado o renegociación completa",
      "delayedRisk": "Intereses comerciales difieren de seguridad"
    },
    {
      "nodeId": "operations",
      "primary": false,
      "competingInterests": "Fatiga del equipo vs demanda del cliente",
      "tradeoffs": "Descansos o turno alterno autorizado",
      "delayedRisk": "Horas extra y continuidad laboral"
    },
    {
      "nodeId": "triage",
      "primary": true,
      "competingInterests": "Diagnóstico real vs cálculo de penalización",
      "tradeoffs": "Segregar lotes o consultar Legal",
      "delayedRisk": "Un denominador agregado oculta riesgo"
    },
    {
      "nodeId": "constraints",
      "primary": true,
      "competingInterests": "Presupuesto y transporte vs continuidad",
      "tradeoffs": "Comparar escenarios o reservar apoyo",
      "delayedRisk": "Pérdida de capacidad para otros clientes"
    },
    {
      "nodeId": "dependencies",
      "primary": true,
      "competingInterests": "Asignaciones compartidas y efectos colaterales",
      "tradeoffs": "Matriz o secuencia por plazos",
      "delayedRisk": "Recursos usados dejan otros compromisos"
    },
    {
      "nodeId": "governance",
      "primary": true,
      "competingInterests": "Controles de Calidad vs urgencia y gasto",
      "tradeoffs": "Acuerdos verificables o plan escalable",
      "delayedRisk": "Riesgo de compromisos sin firmas"
    },
    {
      "nodeId": "portfolio",
      "primary": true,
      "competingInterests": "Priorización con costos diferidos y reversibilidad",
      "tradeoffs": "Inspección, transporte autorizado o pausa",
      "delayedRisk": "Repercusiones al cierre varían por decisión"
    },
    {
      "nodeId": "shock",
      "primary": true,
      "competingInterests": "Nuevo hallazgo técnico vs conservar flujo seguro",
      "tradeoffs": "Contención o despacho de lote validado",
      "delayedRisk": "Reportes adicionales obligan a revisar"
    },
    {
      "nodeId": "followup",
      "primary": true,
      "competingInterests": "Rendir cuentas vs simplificar conclusión",
      "tradeoffs": "Matriz auditada o plan condicional",
      "delayedRisk": "Aun al cerrar existen riesgos abiertos"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "reviewed-end",
      "outcome": "Plan de impacto y urgencia trazable con riesgo residual explícito",
      "review": "Revisar lotes, costos, decisiones y consentimiento de áreas"
    },
    {
      "nodeId": "limited-end",
      "outcome": "Plan sujeto a requisitos de seguridad y revisión siguiente turno",
      "review": "Comprobar criterios de mañana y conflictos interdependientes"
    }
  ],
  "humanReview": {
    "artifact": "Matriz de prioridad por daño, urgencia, dependencia, evidencia, reversibilidad y coste; acuerdos de liberación por Calidad",
    "questions": [
      "¿Qué criterios priorizaron seguridad, cliente y sostenibilidad del equipo?",
      "¿Qué trabajo quedó sin realizar y a quién perjudica?",
      "¿Cuál decisión creó coste o ventaja diferida?",
      "¿Qué evidencia nueva cambiaría el plan sin violar controles obligatorios?"
    ],
    "limitations": "La empresa, lotes e impactos son simulados; no constituye autorización de liberar alimentos, certificación de seguridad ni evaluación laboral."
  }
};
