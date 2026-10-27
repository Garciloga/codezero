import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_08: Scenario = {
  "id": "detroid-ch08-capacity-commitments",
  "version": 1,
  "start": "backlog",
  "initial": {
    "trust": 51,
    "capacity": 58,
    "budget": 112,
    "risk": 25,
    "evidence": 20
  },
  "nodes": [
    {
      "id": "backlog",
      "title": "Nébula Servicios (empresa ficticia de implementación SaaS) tiene tres compromisos en doce días: migrar a un cliente regulado, cerrar incidencias de otro y capacitar a una tercera cuenta. Dos especialistas son indispensables para más de una entrega.",
      "choices": [
        {
          "id": "load-map",
          "label": "Reconstruir horas efectivas, habilidades y tareas bloqueantes antes de negociar fechas; retrasa la primera respuesta comercial",
          "next": "capacity-review",
          "delta": {
            "capacity": -7,
            "evidence": 12,
            "risk": -4
          }
        },
        {
          "id": "client-voices",
          "label": "Preguntar a los tres responsables qué entregables son indispensables y cuáles podrían diferirse sin dañar valor",
          "next": "stakeholders",
          "delta": {
            "capacity": -6,
            "trust": 5,
            "evidence": 6
          }
        },
        {
          "id": "all-dates",
          "label": "Confirmar las tres fechas y confiar en horas extraordinarias autorizables, aun sin conocer ausencias ni ventanas reales",
          "next": "premature",
          "delta": {
            "trust": 6,
            "risk": 11
          },
          "later": [
            {
              "at": "incident",
              "delta": {
                "capacity": -16,
                "trust": -11,
                "risk": 12
              }
            }
          ]
        }
      ]
    },
    {
      "id": "capacity-review",
      "title": "La agenda nominal ofrece 160 horas, pero solo 98 son utilizables: soporte reactivo, controles de seguridad y ausencias limitan la capacidad. Nadie ha calculado la carga por competencia.",
      "choices": [
        {
          "id": "skills",
          "label": "Separar perfiles críticos y trabajo transferible, verificando quién puede cubrir cada tarea sin reducir controles",
          "next": "skills",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "risk": -5
          }
        },
        {
          "id": "buffers",
          "label": "Calcular reservas para imprevistos y comprobar condiciones de proveedores temporales antes de repartir horas",
          "next": "contracts",
          "delta": {
            "capacity": -5,
            "evidence": 10,
            "budget": -3
          }
        }
      ]
    },
    {
      "id": "stakeholders",
      "title": "La cuenta regulada exige trazabilidad; el cliente de soporte prioriza tres fallas concretas; la capacitación puede realizarse por grupos. Los responsables no comparten criterio de éxito.",
      "choices": [
        {
          "id": "minimum",
          "label": "Proponer entregables mínimos comprobables para cada cliente, aunque Comercial tema parecer poco ambicioso",
          "next": "customer-needs",
          "delta": {
            "capacity": -7,
            "trust": 7,
            "evidence": 11
          }
        },
        {
          "id": "terms",
          "label": "Preguntar a Legal y al responsable de cumplimiento qué hitos no pueden moverse ni subcontratarse",
          "next": "contracts",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "premature",
      "title": "Ventas ya anunció las fechas y el equipo pide jornadas extendidas. Dos especialistas reportan fatiga y la cuenta regulada prohíbe sustituciones sin validación.",
      "choices": [
        {
          "id": "reopen",
          "label": "Reconocer la estimación apresurada y reabrir compromisos con criterios de aceptación por cliente",
          "next": "customer-needs",
          "delta": {
            "trust": -5,
            "risk": -4,
            "evidence": 7
          }
        },
        {
          "id": "contingent",
          "label": "Conservar públicamente las fechas, pero negociar capacidad adicional sujeta a contratos y revisión de seguridad",
          "next": "finance",
          "delta": {
            "budget": -7,
            "risk": 8,
            "capacity": -4
          }
        }
      ]
    },
    {
      "id": "skills",
      "title": "Solo una persona domina la migración del cliente regulado. La capacitación admite un formador externo, pero necesitará tiempo de preparación y revisión de contenido.",
      "choices": [
        {
          "id": "transfer",
          "label": "Separar tareas de especialidad y preparar un segundo operador autorizado, sacrificando avance temprano",
          "next": "dependencies",
          "delta": {
            "capacity": -10,
            "budget": -5,
            "evidence": 11,
            "risk": -5
          }
        },
        {
          "id": "protect",
          "label": "Reservar la persona crítica para la migración y desplazar trabajo de soporte no urgente con comunicación explícita",
          "next": "finance",
          "delta": {
            "capacity": 3,
            "trust": -3,
            "evidence": 6,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "customer-needs",
      "title": "El cliente de soporte admite aplazar solicitudes menores si se resuelven tres errores repetidos; el de formación acepta cohortes y el regulado no puede saltarse su revisión.",
      "choices": [
        {
          "id": "scopes",
          "label": "Formalizar alcance ajustado y métricas de aceptación por contrato, aunque haya que elevar el cambio de fechas",
          "next": "dependencies",
          "delta": {
            "capacity": -7,
            "evidence": 13,
            "trust": 5,
            "risk": -4
          }
        },
        {
          "id": "quick-plan",
          "label": "Redactar una programación provisional con hipótesis abiertas, reservando negociación detallada para después",
          "next": "scenario",
          "delta": {
            "capacity": -3,
            "trust": 2,
            "evidence": 5,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "contracts",
      "title": "Legal permite un instructor externo con cláusulas y consentimiento. La migración regulada necesita doble revisión; otra tarea se puede dividir en dos entregas.",
      "choices": [
        {
          "id": "approve",
          "label": "Solicitar autorizaciones específicas y distinguir trabajo delegable del no delegable antes de usar proveedores",
          "next": "dependencies",
          "delta": {
            "budget": -6,
            "capacity": -7,
            "evidence": 12,
            "risk": -5
          }
        },
        {
          "id": "internal",
          "label": "Evitar terceros y replanear solo con recursos internos, aceptando renegociar alcance y posibles penalizaciones",
          "next": "scenario",
          "delta": {
            "capacity": 3,
            "budget": 3,
            "trust": -3,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "dependencies",
      "title": "El calendario revela una misma persona responsable de migración y de validar incidentes. Una decisión sobre el primer cliente afecta el tiempo de respuesta del segundo.",
      "choices": [
        {
          "id": "critical-path",
          "label": "Dibujar ruta crítica, relevo autorizado y colchón de incidencias por contrato antes de asumir fechas",
          "next": "negotiation",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "risk": -5
          }
        },
        {
          "id": "sequence",
          "label": "Dar prioridad a la migración y reservar una franja limitada para soporte, dejando abierto el tiempo de formación",
          "next": "allocation",
          "delta": {
            "capacity": 4,
            "trust": -5,
            "evidence": 5,
            "risk": 7
          }
        }
      ]
    },
    {
      "id": "finance",
      "title": "Finanzas compara un instructor externo, horas extendidas y penalizaciones de atraso. Las horas extra no crean capacidad técnica en el recurso más escaso.",
      "choices": [
        {
          "id": "marginal",
          "label": "Estimar coste marginal y riesgo de cada sustitución, separando disponibilidad nominal de habilidad autorizada",
          "next": "negotiation",
          "delta": {
            "capacity": -6,
            "budget": -4,
            "evidence": 11,
            "risk": -4
          }
        },
        {
          "id": "buy",
          "label": "Contratar apoyo de formación sujeto a aprobación y reservar especialistas internos para dependencias críticas",
          "next": "allocation",
          "delta": {
            "budget": -15,
            "capacity": 7,
            "trust": 3,
            "risk": 3
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "budget": -5,
                "evidence": 6
              }
            }
          ]
        }
      ]
    },
    {
      "id": "scenario",
      "title": "Debes comparar al menos dos planes: priorizar la migración y dividir capacitación, o resolver incidentes primero y mover el cierre regulado. Ambos impactan compromisos distintos.",
      "choices": [
        {
          "id": "compare",
          "label": "Contrastar escenarios por carga, riesgo de incumplimiento, replanificación y ventana de verificación",
          "next": "negotiation",
          "delta": {
            "capacity": -7,
            "evidence": 14,
            "risk": -5
          }
        },
        {
          "id": "simple",
          "label": "Presentar una secuencia rápida con margen operativo limitado y supuestos en una nota visible",
          "next": "allocation",
          "delta": {
            "capacity": 3,
            "evidence": 5,
            "risk": 6
          }
        }
      ]
    },
    {
      "id": "negotiation",
      "title": "Tres responsables esperan una respuesta. El plan técnicamente factible requiere ceder algo: alcance, fecha o coste. No puedes prometer las tres mejoras simultáneamente.",
      "choices": [
        {
          "id": "trade",
          "label": "Acordar hitos verificables distintos y responsables de cada concesión, conservando revisión del cliente regulado",
          "next": "allocation",
          "delta": {
            "capacity": -7,
            "trust": 7,
            "evidence": 11,
            "risk": -5
          }
        },
        {
          "id": "option",
          "label": "Presentar una fecha objetivo acompañada de condiciones y opción de reducir alcance si la capacidad falla",
          "next": "allocation",
          "delta": {
            "capacity": -3,
            "trust": 3,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "allocation",
      "title": "Debes reservar capacidad escasa: dividir entregas de soporte y formación, usar apoyo externo autorizado o concentrar esfuerzo en migración y renegociar lo demás.",
      "choices": [
        {
          "id": "balanced",
          "label": "Asignar especialistas con colchón y usar entregas parciales aprobadas; aumenta coordinación y coste",
          "next": "incident",
          "delta": {
            "capacity": -12,
            "budget": -11,
            "trust": 6,
            "risk": -6
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": 5,
                "evidence": 9
              }
            }
          ]
        },
        {
          "id": "external",
          "label": "Delegar formación a proveedor validado y concentrar experiencia interna en migración y soporte esencial",
          "next": "incident",
          "delta": {
            "budget": -19,
            "capacity": 5,
            "trust": 3,
            "risk": 3
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "budget": -7,
                "evidence": 7
              }
            }
          ]
        },
        {
          "id": "focus",
          "label": "Proteger la migración regulada y comunicar formalmente las tareas aplazadas a otras cuentas",
          "next": "incident",
          "delta": {
            "capacity": 5,
            "trust": -8,
            "budget": 3,
            "risk": -4
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": -4,
                "evidence": 6
              }
            }
          ]
        }
      ]
    },
    {
      "id": "incident",
      "title": "A mitad de la ejecución simulada, el especialista de migración se ausenta un día y soporte informa una regresión. Aumentar horas no recupera por sí solo la habilidad faltante.",
      "choices": [
        {
          "id": "replan",
          "label": "Activar relevo autorizado o reprogramación y comunicar consecuencias antes de incumplir un control",
          "next": "audit",
          "delta": {
            "capacity": -8,
            "trust": 5,
            "evidence": 10,
            "risk": -6
          }
        },
        {
          "id": "reserve",
          "label": "Usar capacidad de contingencia y mantener solo compromisos comprobables, documentando el trabajo pospuesto",
          "next": "audit",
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
      "id": "audit",
      "title": "Debes rendir cuentas sobre compromisos prometidos, capacidad real usada, trabajo diferido y costo de cada concesión. Nada de ello prueba por sí solo desempeño futuro.",
      "choices": [
        {
          "id": "ledger",
          "label": "Entregar libro de capacidad, acuerdos firmados, supuestos, excepciones y criterios de revisión por cliente",
          "next": "audited-end",
          "delta": {
            "capacity": -5,
            "trust": 5,
            "evidence": 12
          }
        },
        {
          "id": "conditional",
          "label": "Presentar la secuencia prioritaria y registrar acciones pendientes para validar capacidad en el siguiente ciclo",
          "next": "conditional-end",
          "delta": {
            "capacity": 4,
            "trust": -3,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "audited-end",
      "title": "Cierre con compromisos trazables: cada fecha depende de capacidad autorizada y evidencia de aceptación; requiere revisión humana antes de tratarlo como plan cumplido.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "conditional-end",
      "title": "Cierre provisional: se protegieron ciertos hitos, pero las concesiones y el riesgo de saturación siguen abiertos y requieren renegociación verificable.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Solo para revisión editorial; no serializar al participante. */
export const CHAPTER_08_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 8,
  "stageId": "prioritize",
  "title": "Capacidad y compromisos",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Gerente de implantación y recursos",
    "competencyKeys": [
      "prioritization",
      "planning",
      "collaboration",
      "negotiation",
      "data"
    ]
  },
  "company": {
    "name": "Nébula Servicios",
    "sector": "Implementación empresarial ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Doce días para tres entregas",
      "Solo 98 de 160 horas utilizables",
      "Especialista único y requisitos regulatorios",
      "Subcontratación y horas extra requieren autorización"
    ]
  },
  "context": "Tres cuentas con contratos heterogéneos necesitan capacidades que se solapan mientras dirección comercial espera fechas inequívocas.",
  "problem": "Comprometer un plan viable con capacidad, habilidades, aprobaciones y riesgos interdependientes, sin fingir que disponibilidad nominal equivale a capacidad útil.",
  "actors": [
    {
      "name": "Mariana, ejecutiva comercial",
      "objective": "Conservar los tres compromisos",
      "constraint": "Ya prometió fechas sin confirmar habilidades"
    },
    {
      "name": "León, migración regulada",
      "objective": "Cumplir trazabilidad y doble revisión",
      "constraint": "Una sola persona posee acceso especializado"
    },
    {
      "name": "Nadia, líder de soporte",
      "objective": "Resolver tres incidentes críticos",
      "constraint": "No puede reasignar técnicos sin relevo"
    },
    {
      "name": "Olga, capacitación",
      "objective": "Formar usuarios por cohortes",
      "constraint": "Instructores requieren validación de contenido"
    },
    {
      "name": "Pablo, Finanzas",
      "objective": "Controlar horas extra y terceros",
      "constraint": "Reserva financiera estricta"
    }
  ],
  "information": {
    "knownAtStart": [
      "Tres compromisos en doce días",
      "Dos especialistas con dependencias compartidas",
      "Promesa comercial sin análisis de carga"
    ],
    "uncertainAtStart": [
      "Horas netas por habilidad",
      "Excepciones contractuales",
      "Disponibilidad de proveedor acreditado",
      "Impacto de ausencias y regresiones"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "backlog",
      "primary": true,
      "competingInterests": "Tres clientes compiten por competencias escasas",
      "tradeoffs": "Auditoría, entrevistas o promesas tempranas",
      "delayedRisk": "Promesas sin cálculo producen déficit después"
    },
    {
      "nodeId": "capacity-review",
      "primary": true,
      "competingInterests": "Capacidad nominal frente a trabajo realmente disponible",
      "tradeoffs": "Inventariar habilidades o reservas",
      "delayedRisk": "Sobrecarga invisible"
    },
    {
      "nodeId": "stakeholders",
      "primary": false,
      "competingInterests": "Percepción de éxito diferente por contrato",
      "tradeoffs": "Alcance mínimo o revisión legal",
      "delayedRisk": "Metas no homologables"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Imagen comercial contra sostenibilidad del personal",
      "tradeoffs": "Renegociar o asumir contingencia incierta",
      "delayedRisk": "Fatiga y confianza se erosionan en el incidente"
    },
    {
      "nodeId": "skills",
      "primary": true,
      "competingInterests": "Tareas delegables frente a dependencia de un especialista",
      "tradeoffs": "Relevo validado o protección de experto",
      "delayedRisk": "Falta de continuidad"
    },
    {
      "nodeId": "customer-needs",
      "primary": false,
      "competingInterests": "Entrega parcial frente a compromiso inicial",
      "tradeoffs": "Formalización o secuencia provisional",
      "delayedRisk": "Se confunde actividad con aceptación"
    },
    {
      "nodeId": "contracts",
      "primary": false,
      "competingInterests": "Requisitos legales frente a flexibilidad de proveedores",
      "tradeoffs": "Autorización o solución interna",
      "delayedRisk": "Subcontratación no validada no es equivalente"
    },
    {
      "nodeId": "dependencies",
      "primary": true,
      "competingInterests": "Cuellos de botella compartidos y plazos",
      "tradeoffs": "Ruta crítica o calendario concentrado",
      "delayedRisk": "Un cliente recibe capacidad del otro"
    },
    {
      "nodeId": "finance",
      "primary": true,
      "competingInterests": "Costos ocultos y habilidad no sustituible",
      "tradeoffs": "Análisis marginal o refuerzo formativo",
      "delayedRisk": "Costo diferido de proveedor"
    },
    {
      "nodeId": "scenario",
      "primary": true,
      "competingInterests": "Rutas factibles con concesiones distintas",
      "tradeoffs": "Comparación o plan provisional",
      "delayedRisk": "Supuestos no discutidos"
    },
    {
      "nodeId": "negotiation",
      "primary": true,
      "competingInterests": "Alcance, fecha y coste incompatibles entre sí",
      "tradeoffs": "Hitos verificados o fecha condicionada",
      "delayedRisk": "Acuerdos incompletos"
    },
    {
      "nodeId": "allocation",
      "primary": true,
      "competingInterests": "Distribución de esfuerzos bajo incertidumbre",
      "tradeoffs": "Balance, tercero o foco",
      "delayedRisk": "Consecuencias de recursos en auditoría"
    },
    {
      "nodeId": "incident",
      "primary": true,
      "competingInterests": "Ausencia imprevista y calidad de soporte",
      "tradeoffs": "Reprogramar o consumir reserva",
      "delayedRisk": "Dependencia crítica reaparece"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Responsabilidad por promesas y datos de capacidad",
      "tradeoffs": "Ledger o informe condicionado",
      "delayedRisk": "No confundir plan con éxito"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "audited-end",
      "outcome": "Acuerdos y reservas trazables, no rendimiento certificado",
      "review": "Auditar hitos aprobados, supuesto de disponibilidad y desviaciones"
    },
    {
      "nodeId": "conditional-end",
      "outcome": "Secuencia provisional con compromisos aún por revisar",
      "review": "Contrastar carga y documentación de concesiones"
    }
  ],
  "humanReview": {
    "artifact": "Plan de capacidad por habilidad y cliente; matriz de dependencias, concesiones, costos y reservas",
    "questions": [
      "¿Qué compromisos dependen de personas únicas?",
      "¿Qué cliente absorbe el costo de cada ajuste?",
      "¿Qué cambió tras la ausencia y cuáles medidas eran reversibles?",
      "¿Qué datos comprobarías antes de ampliar el plan?"
    ],
    "limitations": "Métricas y acuerdos simulados; no adjudica nivel laboral, autorizaciones reales ni certificaciones."
  }
};
