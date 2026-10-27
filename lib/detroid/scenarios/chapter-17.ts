import type {Scenario} from '../engine.ts';

export const CHAPTER_17: Scenario = {
  "id": "detroid-ch17-recovery",
  "version": 1,
  "start": "incident",
  "initial": {
    "trust": 43,
    "capacity": 55,
    "budget": 112,
    "risk": 38,
    "evidence": 17
  },
  "nodes": [
    {
      "id": "incident",
      "title": "Altamar Servicios (empresa ficticia) automatizó los turnos de soporte. Tras el primer fin de semana se acumulan solicitudes sin atender, varios turnos quedaron superpuestos y un cliente crítico amenaza con suspender la renovación. La causa no está demostrada.",
      "choices": [
        {
          "id": "contain",
          "label": "Activar una contención operativa manual autorizada y preservar registros antes de atribuir responsables",
          "next": "containment",
          "delta": {
            "capacity": -9,
            "budget": -5,
            "trust": 4,
            "risk": -9
          }
        },
        {
          "id": "diagnose",
          "label": "Separar incidentes por horario, cuenta y fuente de asignación mientras se mantiene una guardia mínima validada",
          "next": "forensics",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "risk": -4
          }
        },
        {
          "id": "promise",
          "label": "Prometer recuperación completa para mañana sin confirmar capacidad ni el origen de los turnos duplicados",
          "next": "premature",
          "delta": {
            "trust": 7,
            "risk": 10,
            "capacity": 3
          },
          "later": [
            {
              "at": "setback",
              "delta": {
                "trust": -15,
                "capacity": -10,
                "risk": 12
              }
            }
          ]
        }
      ]
    },
    {
      "id": "containment",
      "title": "Operaciones puede asignar una guardia manual, pero la cobertura extra exige consentimiento y descansos. No se permite exigir horas no autorizadas ni ocultar alertas abiertas.",
      "choices": [
        {
          "id": "safe-rota",
          "label": "Rehacer cobertura prioritaria con descansos verificados, responsables y registro de casos no atendidos",
          "next": "triage",
          "delta": {
            "capacity": -10,
            "budget": -7,
            "trust": 5,
            "risk": -7
          }
        },
        {
          "id": "limited",
          "label": "Limitar temporalmente canales de baja criticidad con aviso claro y rutas de escalamiento",
          "next": "stakeholders",
          "delta": {
            "capacity": 3,
            "trust": -4,
            "evidence": 6,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "forensics",
      "title": "La bitácora indica un cambio de zona horaria y eventos duplicados. Algunas quejas precedían a la automatización; la media oculta a clientes fuera del horario principal.",
      "choices": [
        {
          "id": "timeline",
          "label": "Reconstruir la cronología con cambios, reintentos y versiones, incluyendo hechos que contradigan la teoría principal",
          "next": "triage",
          "delta": {
            "capacity": -9,
            "evidence": 17,
            "risk": -7
          }
        },
        {
          "id": "compare",
          "label": "Contrastar sesiones manuales anteriores y posteriores, reconociendo que las poblaciones no son idénticas",
          "next": "contract",
          "delta": {
            "capacity": -7,
            "evidence": 10,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "premature",
      "title": "Comercial anuncia la recuperación. Un cliente comprueba que siguen tickets abandonados y solicita evidencia de servicio antes de renegociar; el área legal exige no inventar garantías.",
      "choices": [
        {
          "id": "correct",
          "label": "Rectificar el plazo, describir la contención en funcionamiento y comunicar las limitaciones observadas",
          "next": "stakeholders",
          "delta": {
            "trust": -7,
            "evidence": 9,
            "risk": -6
          }
        },
        {
          "id": "internal",
          "label": "Suspender avisos externos no verificados y realizar una revisión operativa urgente con responsables",
          "next": "contract",
          "delta": {
            "capacity": -7,
            "trust": -3,
            "evidence": 6,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "triage",
      "title": "Los casos se agrupan en incidentes de acceso, atención tardía y duplicados; solo algunos implican compromiso contractual. Los usuarios más afectados tienen menos acceso a canales alternativos.",
      "choices": [
        {
          "id": "impact",
          "label": "Priorizar según severidad, seguridad, vulnerabilidad del cliente y posibilidad de recuperación verificable",
          "next": "stakeholders",
          "delta": {
            "capacity": -9,
            "evidence": 12,
            "trust": 5,
            "risk": -7
          }
        },
        {
          "id": "volume",
          "label": "Atender primero una cola de baja complejidad para bajar el total, identificando claramente los casos críticos pendientes",
          "next": "resources",
          "delta": {
            "capacity": 4,
            "trust": -4,
            "evidence": 5,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "contract",
      "title": "Los SLA difieren por cuenta. El área financiera puede autorizar apoyos limitados, pero el cliente crítico requiere una explicación del alcance y de los registros que la sustentan.",
      "choices": [
        {
          "id": "verify",
          "label": "Revisar compromisos uno a uno con Jurídico y Soporte antes de ofrecer compensaciones",
          "next": "resources",
          "delta": {
            "capacity": -7,
            "evidence": 12,
            "risk": -5
          }
        },
        {
          "id": "offer",
          "label": "Solicitar un ajuste comercial provisional condicionado a la validación de tickets y autorización de Finanzas",
          "next": "stakeholders",
          "delta": {
            "budget": -8,
            "trust": 4,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "stakeholders",
      "title": "Soporte quiere capacidad de respuesta, personas responsables de turnos exigen no recibir sanciones por fallos del sistema y el cliente pide un plan de recuperación con hitos observables.",
      "choices": [
        {
          "id": "joint",
          "label": "Establecer un puente de recuperación con representantes, revisiones breves y separación explícita de causas y responsabilidades",
          "next": "resources",
          "delta": {
            "capacity": -9,
            "trust": 7,
            "evidence": 10,
            "risk": -7
          }
        },
        {
          "id": "single",
          "label": "Nombrar una persona coordinadora y enviar reporte limitado diario sin presentarlo como prueba de reparación",
          "next": "dependencies",
          "delta": {
            "capacity": -5,
            "trust": 3,
            "evidence": 7,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "resources",
      "title": "El equipo técnico disponible puede corregir zona horaria o desarrollar reconciliación de eventos, pero no ambas tareas en el mismo turno. Una guardia externa puede ayudar solo con permisos aprobados.",
      "choices": [
        {
          "id": "priority",
          "label": "Asignar especialista al problema de integridad y reservar cobertura autorizada para los casos críticos",
          "next": "dependencies",
          "delta": {
            "capacity": -10,
            "budget": -8,
            "evidence": 11,
            "risk": -6
          }
        },
        {
          "id": "buy",
          "label": "Solicitar soporte externo temporal con revisión de acceso, costos y supervisión de equipos internos",
          "next": "options",
          "delta": {
            "budget": -17,
            "capacity": 5,
            "trust": 3,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "dependencies",
      "title": "La restauración depende de cronología confiable, revisión de permisos, corrección de eventos y aceptación del cliente. Restaurar métricas agregadas no equivale a resolver cada caso afectado.",
      "choices": [
        {
          "id": "gates",
          "label": "Establecer puertas de verificación por causa, cliente y horario, con rollback y observación de reincidencia",
          "next": "options",
          "delta": {
            "capacity": -10,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "partial",
          "label": "Aceptar únicamente recuperar el servicio de alto impacto y registrar una segunda fase para casos restantes",
          "next": "recovery-plan",
          "delta": {
            "capacity": 4,
            "trust": -3,
            "evidence": 6,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "options",
      "title": "Se consideran tres medidas reversibles: corregir el programador con pruebas, operar con turno manual controlado o aislar los eventos defectuosos mientras se recopilan datos.",
      "choices": [
        {
          "id": "fix",
          "label": "Corregir la zona horaria y reintentos con pruebas negativas en entorno aislado, manteniendo la guardia alternativa",
          "next": "recovery-plan",
          "delta": {
            "capacity": -12,
            "budget": -14,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "manual",
          "label": "Mantener turnos manuales y documentar entregas no recuperadas, sin activar funciones sin pruebas",
          "next": "recovery-plan",
          "delta": {
            "capacity": -9,
            "budget": -10,
            "trust": 2,
            "risk": -8
          }
        },
        {
          "id": "isolate",
          "label": "Pausar automatización de la parte afectada y separar registros dudosos para revisión sin borrarlos",
          "next": "recovery-plan",
          "delta": {
            "capacity": -7,
            "evidence": 12,
            "risk": -6,
            "trust": -2
          }
        }
      ]
    },
    {
      "id": "recovery-plan",
      "title": "El comité pide una recomendación que sea segura, verificable y compatible con fatiga laboral. Las opciones tienen costos distintos y dejan deuda operativa diferente.",
      "choices": [
        {
          "id": "staged",
          "label": "Acordar recuperación por segmentos con responsables, revisión de turnos, pruebas de regresión y comunicación por cuenta",
          "next": "setback",
          "delta": {
            "capacity": -11,
            "budget": -12,
            "evidence": 13,
            "trust": 6,
            "risk": -7
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": 7,
                "evidence": 10
              }
            }
          ]
        },
        {
          "id": "contingency",
          "label": "Mantener canal manual autorizado y recuperar solo funciones con evidencia, priorizando estabilidad a velocidad",
          "next": "setback",
          "delta": {
            "capacity": -8,
            "budget": -8,
            "trust": 2,
            "risk": -5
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
        },
        {
          "id": "outsourced",
          "label": "Aprobar apoyo externo limitado, condicionado a permisos y supervisión, para aliviar cargas mientras se investiga",
          "next": "setback",
          "delta": {
            "budget": -21,
            "capacity": 6,
            "evidence": 7,
            "risk": 3
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "budget": -7,
                "trust": -2
              }
            }
          ]
        }
      ]
    },
    {
      "id": "setback",
      "title": "Un segundo turno muestra nuevos duplicados y un cliente presenta una pérdida que no figura en el tablero. Se requiere distinguir daño documentado, supuesto y asunto legal aún por resolver.",
      "choices": [
        {
          "id": "recheck",
          "label": "Reabrir verificación del caso discrepante y revisar evidencia por cuenta antes de anunciar normalización",
          "next": "audit",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "trust": 4,
            "risk": -7
          }
        },
        {
          "id": "hold",
          "label": "Conservar contención segura y publicar estado acotado, con seguimiento independiente para discrepancias",
          "next": "audit",
          "delta": {
            "capacity": 3,
            "evidence": 9,
            "trust": -3,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "audit",
      "title": "La revisión final compara promesas, estabilidad, costos, accesos, impactos personales y excepciones. Un cierre del simulador no significa que una deuda al cliente esté pagada.",
      "choices": [
        {
          "id": "verified",
          "label": "Entregar dossier con cronología, decisiones, daños conocidos, pruebas propuestas y aprobaciones pendientes",
          "next": "recovery-end",
          "delta": {
            "capacity": -6,
            "evidence": 14,
            "trust": 6
          }
        },
        {
          "id": "conditional",
          "label": "Presentar recuperación restringida y plan de incidentes restantes con nuevas fechas verificables",
          "next": "limited-end",
          "delta": {
            "capacity": 4,
            "evidence": 8,
            "trust": -3,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "recovery-end",
      "title": "Cierre de recuperación documentada: quedan sujetos a validación real los SLA, las pruebas, las compensaciones y la aceptación del cliente.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "limited-end",
      "title": "Cierre de contención provisional: todavía hay casos abiertos y ninguna simulación sustituye la reparación real o los permisos.",
      "terminal": true,
      "choices": []
    }
  ]
};
