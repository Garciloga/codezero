import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_23: Scenario = {
  "id": "detroid-ch23-unseen-transfer-case",
  "version": 1,
  "start": "handoff",
  "initial": {
    "trust": 48,
    "capacity": 64,
    "budget": 132,
    "risk": 30,
    "evidence": 16
  },
  "nodes": [
    {
      "id": "handoff",
      "title": "Nexo Escenarios (operadora ficticia de eventos empresariales) prepara una feria de proveedores en dos recintos. Una nueva reserva aparece duplicada, una empresa expositoria reclama accesibilidad y el proveedor de transporte pide confirmar cupos hoy. No existe un manual de respuesta para esta combinación de problemas.",
      "choices": [
        {
          "id": "investigate",
          "label": "Reconstruir la cadena de reserva y consultar necesidades de expositores antes de comprometer aforos o servicios",
          "next": "evidence",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -7
          }
        },
        {
          "id": "stakeholders",
          "label": "Reunir responsables del recinto, accesibilidad, comercial y transporte para distinguir restricciones verificadas de promesas",
          "next": "actors",
          "delta": {
            "capacity": -8,
            "trust": 6,
            "evidence": 9
          }
        },
        {
          "id": "announce",
          "label": "Confirmar inmediatamente el evento completo basándose en reservas agregadas sin revisar duplicados ni accesibilidad",
          "next": "premature",
          "delta": {
            "trust": 7,
            "capacity": 3,
            "risk": 12
          },
          "later": [
            {
              "at": "reversal",
              "delta": {
                "trust": -16,
                "capacity": -9,
                "risk": 12
              }
            }
          ]
        }
      ]
    },
    {
      "id": "evidence",
      "title": "El reporte mezcla solicitudes, contratos firmados y reintentos de pago. Parte de las reservas procede de una empresa que cambió de razón social; el número de entradas vendidas no prueba aforo válido.",
      "choices": [
        {
          "id": "trace",
          "label": "Cruzar identificadores de reserva, firmas y autorizaciones sin fusionar automáticamente empresas con nombres parecidos",
          "next": "constraints",
          "delta": {
            "capacity": -10,
            "evidence": 16,
            "risk": -8
          }
        },
        {
          "id": "stratify",
          "label": "Separar confirmaciones de solicitudes y proponer un corte de datos reconciliado antes de ajustar capacidad",
          "next": "demand",
          "delta": {
            "capacity": -6,
            "evidence": 10,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "actors",
      "title": "Comercial necesita ingresos, el recinto garantiza ciertas rutas accesibles sólo en horarios definidos, y transporte debe reservar vehículos con antelación. Un expositor rechaza que su solicitud se revele a otros.",
      "choices": [
        {
          "id": "listen",
          "label": "Documentar necesidades por actor en canales autorizados y criterios de accesibilidad sin identificar personas",
          "next": "constraints",
          "delta": {
            "capacity": -9,
            "trust": 6,
            "evidence": 12,
            "risk": -6
          }
        },
        {
          "id": "raci",
          "label": "Identificar quién puede comprometer recintos y transporte y quién autoriza el tratamiento de información de asistentes",
          "next": "permissions",
          "delta": {
            "capacity": -6,
            "evidence": 10,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "premature",
      "title": "El correo comercial se reenvía como confirmación final. Dos expositores detectan horarios incompatibles y el proveedor exige una penalización por cambios tardíos que todavía no se ha validado.",
      "choices": [
        {
          "id": "correct",
          "label": "Rectificar el mensaje, preservar evidencia de compromisos y suspender confirmaciones de aforo hasta conciliar",
          "next": "permissions",
          "delta": {
            "trust": -6,
            "evidence": 10,
            "risk": -7
          }
        },
        {
          "id": "hold",
          "label": "Mantener una opción comercial condicionada con aclaración pública de lo no confirmado y atención individual privada",
          "next": "demand",
          "delta": {
            "capacity": -5,
            "trust": -3,
            "evidence": 7,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "constraints",
      "title": "Los recintos ofrecen aforos distintos por configuración, y la ruta accesible depende de un ascensor en mantenimiento. El proveedor externo no puede certificar accesibilidad del recinto.",
      "choices": [
        {
          "id": "verify",
          "label": "Solicitar verificación técnica del recinto y definir alternativa de acceso revisada por especialistas antes de asignar horarios",
          "next": "permissions",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -8
          }
        },
        {
          "id": "bound",
          "label": "Restringir venta al aforo demostrado y mantener bloqueados espacios cuya accesibilidad no esté validada",
          "next": "economics",
          "delta": {
            "capacity": -5,
            "evidence": 10,
            "trust": -2,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "demand",
      "title": "Los clientes corporativos tienen preferencias de horario distintas; una empresa necesita montaje adicional y otra amenaza con cancelar si cambian las franjas. Las reservas históricas no son comparables por producto.",
      "choices": [
        {
          "id": "segments",
          "label": "Crear escenarios de demanda con segmentos, ventanas y supuestos claros; no inferir una demanda uniforme",
          "next": "economics",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "priority",
          "label": "Proponer un aforo mínimo viable por recinto y registrar los pedidos no atendidos sin prometer reasignación automática",
          "next": "tradeoffs",
          "delta": {
            "capacity": -5,
            "evidence": 8,
            "trust": -2,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "permissions",
      "title": "La autorización para administrar reservas no incluye acceso a datos personales de todos los asistentes ni comunicar ajustes de accesibilidad en un boletín general. El contrato del transportista sigue sin firmarse.",
      "choices": [
        {
          "id": "least",
          "label": "Separar datos operativos agregados, necesidades privadas y permisos de comunicación; verificar firmas pendientes",
          "next": "economics",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -9
          }
        },
        {
          "id": "isolated",
          "label": "Preparar plan de aforo por recinto con datos ficticios mientras Jurídico y Accesibilidad revisan casos particulares",
          "next": "tradeoffs",
          "delta": {
            "capacity": -6,
            "evidence": 10,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "economics",
      "title": "Comprar transporte extra hoy eleva costo fijo; posponer puede perder disponibilidad. El recinto ofrece una configuración de menor costo, pero requiere validar rutas y personal de apoyo.",
      "choices": [
        {
          "id": "options",
          "label": "Comparar costos completos, riesgos de penalización no confirmada y alternativas reversibles bajo escenarios de demanda",
          "next": "tradeoffs",
          "delta": {
            "capacity": -9,
            "budget": -5,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "reserve",
          "label": "Reservar margen financiero condicional sin emitir orden de compra ni declarar que el servicio está contratado",
          "next": "handover",
          "delta": {
            "capacity": -5,
            "budget": -10,
            "evidence": 8,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "tradeoffs",
      "title": "Una alternativa protege accesibilidad pero reduce aforo, otra mantiene horario general con traslado adicional y una tercera aplaza parcialmente un recinto. No existe opción sin sacrificios.",
      "choices": [
        {
          "id": "matrix",
          "label": "Ponderar criterios de accesibilidad, contrato, seguridad, experiencia y costo, explicando a quién afecta cada alternativa",
          "next": "handover",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "trust": 5,
            "risk": -7
          }
        },
        {
          "id": "partial",
          "label": "Negociar una operación acotada con un recinto verificado, explicitando compromisos y excepciones",
          "next": "plan",
          "delta": {
            "capacity": -6,
            "trust": -3,
            "evidence": 10,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "handover",
      "title": "El equipo de recepción necesita una fuente vigente de horario y contacto de contingencia. Transporte usa otro identificador de evento; un traspaso ambiguo puede duplicar vehículos.",
      "choices": [
        {
          "id": "single-source",
          "label": "Definir identificadores únicos, responsables, versión de acuerdos y acuse de cada proveedor antes de la prueba",
          "next": "plan",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -8
          }
        },
        {
          "id": "checkpoint",
          "label": "Preparar revisión manual cruzada y registrar los riesgos residuales de la identificación de reservas",
          "next": "plan",
          "delta": {
            "capacity": -6,
            "evidence": 9,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "plan",
      "title": "Para demostrar transferencia a un sector nuevo tienes tres planes de ensayo aislado: reconciliar reservas sin asistentes reales, ensayar accesibilidad con especialistas o simular reprogramación de transporte con costos. Ninguno habilita el evento.",
      "choices": [
        {
          "id": "records",
          "label": "Ensayar integridad e idempotencia de reservas sintéticas con negativa a duplicados y registro de excepciones",
          "next": "disruption",
          "delta": {
            "capacity": -11,
            "budget": -8,
            "evidence": 15,
            "risk": -7
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "evidence": 12,
                "trust": 3
              }
            }
          ]
        },
        {
          "id": "access",
          "label": "Diseñar verificación de accesibilidad por recinto y plan de contingencia sujeto a evaluación experta",
          "next": "disruption",
          "delta": {
            "capacity": -10,
            "budget": -12,
            "trust": 6,
            "evidence": 11,
            "risk": -8
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": 7,
                "evidence": 9
              }
            }
          ]
        },
        {
          "id": "logistics",
          "label": "Comparar rutas de transporte y penalizaciones hipotéticas con contratos todavía no autorizados",
          "next": "disruption",
          "delta": {
            "capacity": -9,
            "budget": -14,
            "evidence": 12,
            "risk": -5
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "budget": -7,
                "evidence": 11
              }
            }
          ]
        }
      ]
    },
    {
      "id": "disruption",
      "title": "La víspera del ensayo el ascensor queda indisponible y el transporte confirma menos capacidad. Además, una reserva duplicada resultó tener un contrato independiente con un titular distinto.",
      "choices": [
        {
          "id": "replan",
          "label": "Suspender el uso de la ruta no verificada, reconstruir reservas por titular y replanear sólo capacidad autorizada",
          "next": "reversal",
          "delta": {
            "capacity": -10,
            "evidence": 16,
            "trust": 3,
            "risk": -9
          }
        },
        {
          "id": "limit",
          "label": "Mantener bloqueados los espacios afectados y proponer un evento reducido sujeto a nueva validación",
          "next": "reversal",
          "delta": {
            "capacity": -5,
            "evidence": 10,
            "trust": -3,
            "risk": -6
          }
        }
      ]
    },
    {
      "id": "reversal",
      "title": "El reporte de asistencia previsto ya no sirve para medir viabilidad. Un proveedor insiste en facturar un gasto que depende de condiciones aún discutidas y se necesita evitar convertir la simulación en orden real.",
      "choices": [
        {
          "id": "independent",
          "label": "Revisar de forma independiente aforo, versión contractual y ruta accesible; separar costo firme de estimación",
          "next": "audit",
          "delta": {
            "capacity": -9,
            "evidence": 16,
            "risk": -7
          }
        },
        {
          "id": "evidence-limits",
          "label": "Comunicar una estimación condicionada, con incertidumbre y responsables de comprobación para cada efecto",
          "next": "audit",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "trust": 2,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "audit",
      "title": "En un caso jamás visto antes se revisan comprensión, investigación, decisiones bajo incertidumbre, costo transferido y efectos de los cambios de última hora. Completar la simulación no prueba desempeño laboral en eventos.",
      "choices": [
        {
          "id": "novel-review",
          "label": "Cerrar con expediente de decisiones, hipótesis fallidas, límites de información y propuesta de revisión humana de transferencia",
          "next": "transfer-end",
          "delta": {
            "capacity": -6,
            "evidence": 15,
            "trust": 5
          }
        },
        {
          "id": "another-case",
          "label": "Cerrar con propuesta de contraste en otro contexto nuevo, conservando bloqueados servicios no autorizados",
          "next": "conditional-end",
          "delta": {
            "capacity": 4,
            "evidence": 8,
            "trust": -3,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "transfer-end",
      "title": "Cierre del caso nuevo: decisiones y evidencias trazadas, pero sin aval de seguridad, contrato real ni acreditación de transferencia.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "conditional-end",
      "title": "Cierre provisional: la práctica sugiere hipótesis de aprendizaje; aún faltan validaciones y casos independientes.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Solo revisión editorial; jamás enviar el dossier al participante. */
export const CHAPTER_23_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 23,
  "stageId": "demonstrate",
  "title": "Caso nuevo",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "operations_manager",
    "title": "Responsable de coordinación de operaciones en situación inédita",
    "competencyKeys": [
      "diagnosis",
      "data",
      "planning",
      "prioritization",
      "documentation",
      "collaboration",
      "communication"
    ]
  },
  "company": {
    "name": "Nexo Escenarios",
    "sector": "Producción de eventos empresariales ficticios",
    "fictional": true,
    "operatingConstraints": [
      "Dos recintos con aforos y accesibilidad diferentes",
      "Reservas duplicadas y titulares distintos",
      "Proveedores con contratos y ventanas inciertas",
      "No se autoriza comunicación con datos personales ni compra real"
    ]
  },
  "context": "Un evento B2B enfrenta problemas imprevistos de reservas, accesibilidad, costos y transporte, distintos de los casos anteriores.",
  "problem": "Demostrar capacidad de razonamiento transferible en un escenario no practicado, distinguiendo evidencia, permisos y efectos externos, sin confundir la simulación con validación profesional.",
  "actors": [
    {
      "name": "Elena, gerente comercial",
      "objective": "Conservar expositores y fecha anunciada",
      "constraint": "No controla el aforo real"
    },
    {
      "name": "Bruno, responsable de recinto",
      "objective": "Evitar sobreaforo y rutas inseguras",
      "constraint": "Ascensor fuera de servicio"
    },
    {
      "name": "Marcela, experta en accesibilidad",
      "objective": "Garantizar evaluación de alternativas de acceso",
      "constraint": "Requiere comprobación técnica"
    },
    {
      "name": "Mario, proveedor de transporte",
      "objective": "Confirmar unidades con antelación",
      "constraint": "Contrato sin cierre definitivo"
    },
    {
      "name": "Isela, responsable de privacidad",
      "objective": "Controlar uso de datos de asistentes",
      "constraint": "No autoriza compartir necesidades individuales"
    },
    {
      "name": "Rafael, analista de reservas",
      "objective": "Reconciliar contratos y entradas",
      "constraint": "No puede fusionar titulares sólo por nombre"
    }
  ],
  "information": {
    "knownAtStart": [
      "Dos recintos",
      "Duplicación de una reserva",
      "Solicitud de accesibilidad y vencimiento logístico"
    ],
    "uncertainAtStart": [
      "Identidad contractual de registros duplicados",
      "Aforo realmente accesible",
      "Cupo y costo de transporte",
      "Firmas y obligaciones contractuales",
      "Demanda por franja"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "handoff",
      "primary": true,
      "competingInterests": "Promesa pública y tres cadenas operativas",
      "tradeoffs": "Investigación, actores o anuncio",
      "delayedRisk": "Prometer no crea autorizaciones"
    },
    {
      "nodeId": "evidence",
      "primary": false,
      "competingInterests": "Entradas y solicitudes no son contratos",
      "tradeoffs": "Revisar procedencia o segmentar",
      "delayedRisk": "Duplicados ocultos"
    },
    {
      "nodeId": "actors",
      "primary": true,
      "competingInterests": "Intereses divergentes y privacidad",
      "tradeoffs": "Escucha y responsables",
      "delayedRisk": "No difundir necesidades personales"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Urgencia comercial vs capacidad",
      "tradeoffs": "Rectificación o aclaración",
      "delayedRisk": "Daños al incumplir"
    },
    {
      "nodeId": "constraints",
      "primary": true,
      "competingInterests": "Aforo, ascensor y accesibilidad",
      "tradeoffs": "Verificación o límite",
      "delayedRisk": "Certificación externa pendiente"
    },
    {
      "nodeId": "demand",
      "primary": false,
      "competingInterests": "Distintas franjas y tipos de contrato",
      "tradeoffs": "Segmentar o mínimo",
      "delayedRisk": "Métricas incomparables"
    },
    {
      "nodeId": "permissions",
      "primary": true,
      "competingInterests": "Permisos diferenciados",
      "tradeoffs": "Mínimo acceso o simulación",
      "delayedRisk": "El contrato no está firmado"
    },
    {
      "nodeId": "economics",
      "primary": true,
      "competingInterests": "Costos y penalizaciones inciertos",
      "tradeoffs": "Comparación o reserva",
      "delayedRisk": "Evitar orden de compra"
    },
    {
      "nodeId": "tradeoffs",
      "primary": true,
      "competingInterests": "Aforo, accesibilidad y costo",
      "tradeoffs": "Matriz o fase reducida",
      "delayedRisk": "No todo beneficio es simultáneo"
    },
    {
      "nodeId": "handover",
      "primary": false,
      "competingInterests": "Recepción y proveedor usan claves distintas",
      "tradeoffs": "Identificador único o control manual",
      "delayedRisk": "Duplicidad de servicios"
    },
    {
      "nodeId": "plan",
      "primary": true,
      "competingInterests": "Ensayar tarea novedosa y limitada",
      "tradeoffs": "Integridad, accesibilidad o traslado",
      "delayedRisk": "Tres consecuencias diferidas"
    },
    {
      "nodeId": "disruption",
      "primary": true,
      "competingInterests": "Cambian condiciones críticas",
      "tradeoffs": "Replantear o bloquear",
      "delayedRisk": "Seguridad no puede omitirse"
    },
    {
      "nodeId": "reversal",
      "primary": true,
      "competingInterests": "Aforo y costos siguen inciertos",
      "tradeoffs": "Revisión o estimación",
      "delayedRisk": "No generar factura real"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Transferencia a un contexto nuevo",
      "tradeoffs": "Portafolio o nueva práctica",
      "delayedRisk": "No convertir ejercicio en credencial"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "transfer-end",
      "outcome": "Portafolio de decisiones en una situación inédita",
      "review": "Contrastar adaptación, calidad causal, autorizaciones y uso de ayuda"
    },
    {
      "nodeId": "conditional-end",
      "outcome": "Hipótesis de transferencia pendiente de evaluación",
      "review": "Solicitar otro caso y controles operativos"
    }
  ],
  "humanReview": {
    "artifact": "Dossier de caso nuevo: hipótesis, evidencias, decisiones, accesibilidad, costo, permisos, cambios de escenario y reflexión sobre asistencia",
    "questions": [
      "¿Qué aprendiste del problema que no aparecía en tus simulaciones anteriores?",
      "¿Qué evidencia cambió tu interpretación de la reserva duplicada?",
      "¿Qué concesión era inadmisible aunque acelerara el evento?",
      "¿Qué caso adicional comprobaría que tu criterio se transfiere a contextos distintos?"
    ],
    "limitations": "Caso ficticio; no verifica accesibilidad real, no reserva servicios, no contrata y no acredita competencias."
  }
};
