import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_09: Scenario = {
  "id": "detroid-ch09-defensible-plan",
  "version": 1,
  "start": "mandate",
  "initial": {
    "trust": 48,
    "capacity": 63,
    "budget": 130,
    "risk": 27,
    "evidence": 18
  },
  "nodes": [
    {
      "id": "mandate",
      "title": "Orbe Comercio (minorista omnicanal ficticio) quiere reducir devoluciones sin perjudicar ventas. Dirección pide un plan trimestral: Logística prefiere inversión tecnológica, tiendas reclaman personal y Finanzas teme inmovilizar capital.",
      "choices": [
        {
          "id": "baseline",
          "label": "Auditar devoluciones por canal, categoría, motivo y costo antes de prometer ahorros, consumiendo una semana",
          "next": "evidence",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -4
          }
        },
        {
          "id": "consult",
          "label": "Entrevistar tiendas, almacén y clientes para precisar restricciones, aun con evidencia anecdótica",
          "next": "actors",
          "delta": {
            "capacity": -6,
            "trust": 5,
            "evidence": 6
          }
        },
        {
          "id": "quick-budget",
          "label": "Aprobar una reasignación tentativa hacia automatización sin modelo económico contrastado",
          "next": "early-plan",
          "delta": {
            "budget": -12,
            "trust": 5,
            "risk": 9
          },
          "later": [
            {
              "at": "challenge",
              "delta": {
                "budget": -8,
                "trust": -12,
                "risk": 9
              }
            }
          ]
        }
      ]
    },
    {
      "id": "evidence",
      "title": "Las devoluciones aumentaron después de una nueva política de cambios, pero también se lanzó un producto con elevada tasa de defectos. La telemetría de tiendas carece de motivos homogéneos.",
      "choices": [
        {
          "id": "segment",
          "label": "Separar defectos, expectativas, fraude presunto y política comercial sin asumir culpabilidad",
          "next": "constraints",
          "delta": {
            "capacity": -9,
            "evidence": 16,
            "risk": -6
          }
        },
        {
          "id": "hypothesis",
          "label": "Tratar el cambio de política como hipótesis de trabajo y proponer medición paralela antes de escalar",
          "next": "risks",
          "delta": {
            "capacity": -4,
            "evidence": 9,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "actors",
      "title": "Personal de tiendas teme que objetivos de velocidad penalicen la atención al cliente; Logística quiere menos traslados; Comercial advierte impacto en fidelidad.",
      "choices": [
        {
          "id": "joint",
          "label": "Acordar criterios comunes con tiendas y Logística y entrevistar clientes de dos canales",
          "next": "constraints",
          "delta": {
            "capacity": -8,
            "trust": 6,
            "evidence": 11
          }
        },
        {
          "id": "sponsor",
          "label": "Priorizar el criterio de Dirección y obtener aprobación para piloto mientras se completa información",
          "next": "economics",
          "delta": {
            "trust": 4,
            "capacity": -3,
            "risk": 6
          }
        }
      ]
    },
    {
      "id": "early-plan",
      "title": "El proveedor propone descuentos si se firma de inmediato. Seguridad advierte integración compleja y Finanzas descubre costos de mantenimiento omitidos.",
      "choices": [
        {
          "id": "freeze-scope",
          "label": "Suspender firma, recuperar requisitos y transparentar supuestos ante Dirección",
          "next": "risks",
          "delta": {
            "trust": -4,
            "budget": 4,
            "evidence": 9,
            "risk": -5
          }
        },
        {
          "id": "option",
          "label": "Negociar una opción contractual de salida con precio superior, preservando velocidad",
          "next": "economics",
          "delta": {
            "budget": -10,
            "trust": 3,
            "risk": 7
          }
        }
      ]
    },
    {
      "id": "constraints",
      "title": "El sistema antiguo no consolida devoluciones por usuario. Privacidad veta compartir datos personales sin base autorizada; tiendas necesitan cambios mínimos en hora pico.",
      "choices": [
        {
          "id": "design-min",
          "label": "Definir piloto con datos agregados autorizados, capacitación y seguimiento sin aumentar fricción en cajas",
          "next": "risks",
          "delta": {
            "capacity": -8,
            "evidence": 12,
            "risk": -5
          }
        },
        {
          "id": "parallel",
          "label": "Proponer proceso paralelo manual con muestras y costo operativo explícito",
          "next": "economics",
          "delta": {
            "capacity": -11,
            "evidence": 9,
            "budget": -4,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "risks",
      "title": "Una matriz preliminar identifica pérdidas reputacionales, interrupción de tiendas, dependencia tecnológica y sesgos por categoría; no todos los riesgos son mitigables con presupuesto.",
      "choices": [
        {
          "id": "owners",
          "label": "Asignar propietario, señal temprana, umbral de suspensión y respuesta para cada riesgo crítico",
          "next": "economics",
          "delta": {
            "capacity": -7,
            "evidence": 12,
            "risk": -7
          }
        },
        {
          "id": "reserve",
          "label": "Constituir reserva de contingencia con revisión periódica y aceptar riesgos secundarios documentados",
          "next": "options",
          "delta": {
            "budget": -9,
            "trust": 3,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "economics",
      "title": "El ahorro por devolución evitada depende de defectos reales, viajes y pérdida de clientes. El proveedor no garantiza que su propuesta reduzca ninguna de esas causas.",
      "choices": [
        {
          "id": "sensitivity",
          "label": "Construir escenarios conservador, central y adverso con costos completos y supuestos visibles",
          "next": "options",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "risk": -6
          }
        },
        {
          "id": "threshold",
          "label": "Calcular punto de equilibrio para un piloto pequeño y condicionar expansión a verificación de costos",
          "next": "tradeoffs",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "budget": -3,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "options",
      "title": "Hay tres enfoques: formar equipos y ajustar comunicación, integrar clasificación de devoluciones o cambiar política comercial. Cada uno resuelve parte distinta del problema.",
      "choices": [
        {
          "id": "hybrid",
          "label": "Comparar alternativas con matriz de criterios acordados e hitos independientes",
          "next": "tradeoffs",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "trust": 4,
            "risk": -5
          }
        },
        {
          "id": "single",
          "label": "Defender primero una medida reversible y reservar alternativas como contingencias",
          "next": "governance",
          "delta": {
            "capacity": -3,
            "evidence": 5,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "tradeoffs",
      "title": "Finanzas acepta una inversión limitada, Tiendas solo dos jornadas de formación y Privacidad exige revisión. Debes renunciar a velocidad, escala o evidencia para mantener seguridad.",
      "choices": [
        {
          "id": "phase",
          "label": "Proponer tres fases con puerta de revisión; ejecución real queda condicionada a autorización",
          "next": "governance",
          "delta": {
            "capacity": -8,
            "budget": -5,
            "evidence": 11,
            "trust": 5,
            "risk": -5
          }
        },
        {
          "id": "trial",
          "label": "Elegir prueba rápida y reversible en dos tiendas, con hipótesis abiertas y exclusiones declaradas",
          "next": "pilot",
          "delta": {
            "capacity": -5,
            "budget": -7,
            "trust": 2,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "governance",
      "title": "Tu proyecto requiere patrocinador, presupuesto, responsable de privacidad y criterio de reversión. El área de tiendas exige no alterar turnos sin consentimiento operativo.",
      "choices": [
        {
          "id": "signoffs",
          "label": "Preparar RACI, aprobaciones verificables y plan de comunicación a empleados y clientes",
          "next": "pilot",
          "delta": {
            "capacity": -8,
            "trust": 7,
            "evidence": 9,
            "risk": -5
          }
        },
        {
          "id": "conditional",
          "label": "Solicitar aprobación condicional con riesgos aceptados por responsables competentes, sin comenzar despliegue aún",
          "next": "pilot",
          "delta": {
            "capacity": -3,
            "trust": 2,
            "evidence": 4,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "pilot",
      "title": "Debes comprometer una secuencia: actualizar formación y mensajes, automatizar clasificación con validación, o cambiar reglas comerciales con evaluación de impacto.",
      "choices": [
        {
          "id": "training",
          "label": "Priorizar formación de tiendas y señalética; requiere medir calidad de explicación, no solo cierres",
          "next": "challenge",
          "delta": {
            "budget": -12,
            "capacity": -12,
            "trust": 5,
            "risk": -3
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "trust": 5,
                "evidence": 8
              }
            }
          ]
        },
        {
          "id": "classification",
          "label": "Piloto autorizado de clasificación de devoluciones con controles de privacidad y rollback",
          "next": "challenge",
          "delta": {
            "budget": -23,
            "capacity": -9,
            "evidence": 10,
            "risk": 4
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "budget": -8,
                "evidence": 12
              }
            }
          ]
        },
        {
          "id": "policy",
          "label": "Probar cambio limitado de reglas con revisión de satisfacción y tratamiento de excepciones",
          "next": "challenge",
          "delta": {
            "budget": -9,
            "capacity": -6,
            "trust": -3,
            "risk": 7
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "trust": -6,
                "evidence": 8
              }
            }
          ]
        }
      ]
    },
    {
      "id": "challenge",
      "title": "Durante el piloto ficticio, una tienda registra más devoluciones por etiquetado nuevo y un producto se retira por defecto. Esto cambia el denominador de éxito.",
      "choices": [
        {
          "id": "rebase",
          "label": "Revisar comparabilidad, separar categoría retirada y reformular métricas de impacto antes del comité",
          "next": "review",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "risk": -6,
            "trust": 4
          }
        },
        {
          "id": "note",
          "label": "Mantener ventana de prueba y reportar explícitamente los dos cambios como factores externos",
          "next": "review",
          "delta": {
            "capacity": 2,
            "evidence": 6,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "review",
      "title": "Comité directivo exige defender qué se hará, qué no, cuándo parar y qué evidencia permitiría financiar la fase siguiente sin inflar expectativas.",
      "choices": [
        {
          "id": "defend",
          "label": "Presentar informe con supuestos, alternativas rechazadas, propietarios de riesgo, costo y puertas de aprobación",
          "next": "defensible-end",
          "delta": {
            "capacity": -6,
            "evidence": 15,
            "trust": 6
          }
        },
        {
          "id": "conditional",
          "label": "Solicitar presupuesto limitado con condiciones de suspensión y auditoría futura aún pendientes",
          "next": "tentative-end",
          "delta": {
            "capacity": 4,
            "budget": 4,
            "trust": 1,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "defensible-end",
      "title": "Cierre de plan argumentado: alcance, hipótesis y controles son verificables, pero el caso ficticio no demuestra ahorro ni aprueba una inversión real.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "tentative-end",
      "title": "Cierre condicional: la propuesta permite experimentar a escala limitada sin presentar resultados simulados como beneficios garantizados.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Editorial only; never pass this dossier through learner endpoints. */
export const CHAPTER_09_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 9,
  "stageId": "prioritize",
  "title": "Plan defendible",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Responsable de estrategia de operaciones",
    "competencyKeys": [
      "planning",
      "data",
      "prioritization",
      "communication",
      "collaboration",
      "negotiation"
    ]
  },
  "company": {
    "name": "Orbe Comercio",
    "sector": "Comercio omnicanal ficticio",
    "fictional": true,
    "operatingConstraints": [
      "Presupuesto único trimestral",
      "Sistema de devoluciones legado",
      "Política de privacidad y ventana de tiendas",
      "No hay ahorro causal probado"
    ]
  },
  "context": "La dirección pide reducir devoluciones y costes de servicio, pero simultáneamente cambiaron reglas comerciales y la composición de productos.",
  "problem": "Defender un plan por fases con supuestos refutables, alternativas rechazadas, matriz de riesgos, dinero, propietarios y gates sin falsear un ROI.",
  "actors": [
    {
      "name": "Claudia, directora general",
      "objective": "Reducir devoluciones sin perder ventas",
      "constraint": "Una decisión trimestral"
    },
    {
      "name": "Iván, Finanzas",
      "objective": "Exigir punto de equilibrio trazable",
      "constraint": "Reserva limitada"
    },
    {
      "name": "Celeste, líder de tiendas",
      "objective": "Proteger la atención en horas pico",
      "constraint": "Dos jornadas para capacitar"
    },
    {
      "name": "Héctor, Logística",
      "objective": "Reducir traslados y reprocesos",
      "constraint": "Integración con sistema viejo"
    },
    {
      "name": "Paula, privacidad",
      "objective": "Minimizar datos personales",
      "constraint": "No autoriza fuentes sin base válida"
    }
  ],
  "information": {
    "knownAtStart": [
      "Incremento de devoluciones",
      "Nueva regla comercial y lote defectuoso simultáneos",
      "Presión por ROI"
    ],
    "uncertainAtStart": [
      "Efecto de capacitación en comportamiento",
      "Costos de mantenimiento de propuesta externa",
      "Atribución de devoluciones por categoría",
      "Diferencias entre tiendas piloto y resto"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "mandate",
      "primary": true,
      "competingInterests": "Presión de Directorio frente a evidencia limitada",
      "tradeoffs": "Datos, entrevistas o gasto inmediato",
      "delayedRisk": "Gasto prematuro penaliza revisión"
    },
    {
      "nodeId": "evidence",
      "primary": true,
      "competingInterests": "Causas de devoluciones y denominadores cambiantes",
      "tradeoffs": "Segmentar o hipótesis contrastable",
      "delayedRisk": "No atribuir causalidad por coincidencia"
    },
    {
      "nodeId": "actors",
      "primary": false,
      "competingInterests": "Logística, tiendas, clientes y Finanzas",
      "tradeoffs": "Criterios comunes o patrocinio rápido",
      "delayedRisk": "Apoyo aparente puede fallar durante operación"
    },
    {
      "nodeId": "early-plan",
      "primary": true,
      "competingInterests": "Proveedor vende urgencia frente a seguridad",
      "tradeoffs": "Pausa o opción contractual costosa",
      "delayedRisk": "Presupuesto retenido y crisis posterior"
    },
    {
      "nodeId": "constraints",
      "primary": true,
      "competingInterests": "Privacidad y compatibilidad frente a velocidad comercial",
      "tradeoffs": "Piloto agregado o proceso paralelo",
      "delayedRisk": "Datos de personas requieren permisos"
    },
    {
      "nodeId": "risks",
      "primary": true,
      "competingInterests": "Riesgos de marca, continuidad y dependencia",
      "tradeoffs": "Dueños y umbrales o reserva",
      "delayedRisk": "Reserva no sustituye mitigación"
    },
    {
      "nodeId": "economics",
      "primary": true,
      "competingInterests": "Presión por ROI vs ahorros no demostrados",
      "tradeoffs": "Sensibilidad o equilibrio financiero",
      "delayedRisk": "Precios omiten costos de operación"
    },
    {
      "nodeId": "options",
      "primary": true,
      "competingInterests": "Tres intervenciones con efectos distintos",
      "tradeoffs": "Matriz de alternativas o camino reversible",
      "delayedRisk": "No hay solución única universal"
    },
    {
      "nodeId": "tradeoffs",
      "primary": true,
      "competingInterests": "Equipo y capital limitados",
      "tradeoffs": "Fases o piloto corto",
      "delayedRisk": "La muestra puede no representar tiendas"
    },
    {
      "nodeId": "governance",
      "primary": true,
      "competingInterests": "Responsabilidad financiera y permiso",
      "tradeoffs": "RACI o aprobación condicionada",
      "delayedRisk": "Aprobación insuficiente bloquea despliegue"
    },
    {
      "nodeId": "pilot",
      "primary": true,
      "competingInterests": "Fidelidad comercial, calidad de atención y datos",
      "tradeoffs": "Formación, sistema o política",
      "delayedRisk": "Resultados diferidos dependen del diseño"
    },
    {
      "nodeId": "challenge",
      "primary": true,
      "competingInterests": "Evento externo y variación de denominadores",
      "tradeoffs": "Rebasar o mantener con advertencia",
      "delayedRisk": "Atribución equivocada"
    },
    {
      "nodeId": "review",
      "primary": true,
      "competingInterests": "Defensa ejecutiva con incertidumbre",
      "tradeoffs": "Plan y puertas de control o alcance limitado",
      "delayedRisk": "No confundir simulación con ahorro"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "defensible-end",
      "outcome": "Plan coherente sometible a revisión humana",
      "review": "Confirmar reglas, evidencia comparativa y decisión de inversión"
    },
    {
      "nodeId": "tentative-end",
      "outcome": "Propuesta reversible de alcance restringido",
      "review": "Pedir costo total, permisos y segunda ventana de medición"
    }
  ],
  "humanReview": {
    "artifact": "Documento ejecutivo de plan: diagnóstico, tres alternativas, presupuesto, matriz de riesgos, RACI, supuestos, métricas y gatillos de reversión",
    "questions": [
      "¿Qué alternativa rechazaste y por qué?",
      "¿Cómo cambió tu plan al variar las devoluciones por producto?",
      "¿Cuál costo indirecto podría invalidar la decisión?",
      "¿Qué evidencia y firma son necesarias antes de escalar?"
    ],
    "limitations": "No usa datos reales del cliente ni representa aprobación financiera, resultados de negocio, certificación o puntuación profesional."
  }
};
