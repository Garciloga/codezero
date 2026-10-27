import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_14: Scenario = {
  "id": "detroid-ch14-scope-negotiation",
  "version": 1,
  "start": "request",
  "initial": {
    "trust": 48,
    "capacity": 61,
    "budget": 118,
    "risk": 26,
    "evidence": 19
  },
  "nodes": [
    {
      "id": "request",
      "title": "Cobalto Operaciones (consultora ficticia) implantará analítica de mantenimiento para tres plantas. A mitad del proyecto, el cliente solicita predicción automática y reportes individuales de técnicos sin ampliar presupuesto ni plazo.",
      "choices": [
        {
          "id": "discover",
          "label": "Identificar qué problema de negocio resolvería el nuevo alcance antes de ofrecer una función adicional",
          "next": "needs",
          "delta": {
            "capacity": -8,
            "evidence": 11,
            "trust": 3
          }
        },
        {
          "id": "contract",
          "label": "Revisar propuesta, exclusiones, titularidad de datos y autoridad de quienes pidieron el cambio",
          "next": "baseline",
          "delta": {
            "capacity": -7,
            "evidence": 13,
            "risk": -5
          }
        },
        {
          "id": "yes",
          "label": "Aceptar verbalmente ambas funciones para proteger la relación sin verificar viabilidad ni permisos",
          "next": "promise",
          "delta": {
            "trust": 8,
            "risk": 12,
            "capacity": 3
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": -16,
                "capacity": -14,
                "risk": 11
              }
            }
          ]
        }
      ]
    },
    {
      "id": "needs",
      "title": "El cliente quiere reducir paros, pero la predicción requiere historial insuficiente; el supervisor propone usar datos individuales para evaluar trabajadores sin reglas acordadas.",
      "choices": [
        {
          "id": "outcomes",
          "label": "Proponer medir mantenimiento preventivo y disponibilidad de máquinas sin inferir rendimiento personal",
          "next": "data",
          "delta": {
            "trust": 4,
            "evidence": 12,
            "risk": -6,
            "capacity": -7
          }
        },
        {
          "id": "stakeholders",
          "label": "Consultar al área de privacidad, mantenimiento y representantes de los equipos afectados",
          "next": "authority",
          "delta": {
            "capacity": -9,
            "trust": 6,
            "evidence": 8,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "baseline",
      "title": "El contrato cubre paneles agregados y alertas por umbral, no modelos predictivos ni evaluaciones individuales. Hay cambios pendientes que ya consumieron la reserva inicial.",
      "choices": [
        {
          "id": "change-control",
          "label": "Abrir solicitud formal de cambio con costo, capacidad, plazo, riesgos y proceso de aceptación",
          "next": "authority",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "trust": 2,
            "risk": -6
          }
        },
        {
          "id": "options",
          "label": "Preparar dos propuestas alternativas que preserven objetivos de mantenimiento y el contrato vigente",
          "next": "data",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "budget": -3,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "promise",
      "title": "Comercial celebra la aceptación, pero Ingeniería indica que no existen datos suficientes y Legal bloquea los reportes personales. Dirección quiere fecha de entrega escrita.",
      "choices": [
        {
          "id": "retract",
          "label": "Rectificar la aceptación informal, reconocer consecuencias y presentar un control formal de cambios",
          "next": "authority",
          "delta": {
            "trust": -6,
            "evidence": 10,
            "risk": -5
          }
        },
        {
          "id": "conditional",
          "label": "Ofrecer únicamente exploración agregada sintética mientras se renegocian derechos, costo y tiempos",
          "next": "finance",
          "delta": {
            "capacity": -7,
            "budget": -6,
            "evidence": 6,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "data",
      "title": "La empresa tiene seis meses de señales incompletas; la exactitud predictiva no se puede prometer. Las averías más severas ocurrieron fuera del periodo medido.",
      "choices": [
        {
          "id": "feasibility",
          "label": "Separar estudio de viabilidad de cualquier funcionalidad predictiva y exigir validación independiente",
          "next": "finance",
          "delta": {
            "capacity": -10,
            "budget": -6,
            "evidence": 15,
            "risk": -8
          }
        },
        {
          "id": "minimum",
          "label": "Sugerir mejorar alertas por reglas ya contratadas y revisar objetivos de operación antes de ampliar alcance",
          "next": "alternatives",
          "delta": {
            "capacity": -5,
            "trust": 3,
            "evidence": 9,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "authority",
      "title": "La persona que pidió reportes individuales no puede autorizar tratamientos de datos personales. La dirección financiera sí puede aprobar costo, pero requiere parecer de privacidad y operación.",
      "choices": [
        {
          "id": "owners",
          "label": "Identificar patrocinador, solicitante, propietario de datos y autoridad de aprobación separadamente",
          "next": "finance",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "trust": 5,
            "risk": -7
          }
        },
        {
          "id": "boundaries",
          "label": "Limitar la discusión a métricas operativas agregadas hasta completar autorización y consulta de afectados",
          "next": "alternatives",
          "delta": {
            "capacity": -4,
            "evidence": 9,
            "trust": -3,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "finance",
      "title": "Finanzas exige comparar replanificación, cuota adicional y efectos sobre las plantas que ya esperan entrega. Un beneficio no demostrado no justifica prometer ahorro.",
      "choices": [
        {
          "id": "cost-model",
          "label": "Calcular coste completo de estudio, datos, mantenimiento y retrasos por planta, documentando incertidumbre",
          "next": "alternatives",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "fixed",
          "label": "Priorizar presupuesto fijo con reducción explícita de alcance y aceptación por fases",
          "next": "tradeoffs",
          "delta": {
            "capacity": 3,
            "budget": 3,
            "trust": -4,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "alternatives",
      "title": "Presentas tres caminos: mantener paneles actuales y estudiar predicción, ampliar solo una planta con presupuesto nuevo, o cambiar plazos del contrato. Las tres plantas valoran servicios distintos.",
      "choices": [
        {
          "id": "matrix",
          "label": "Preparar matriz de alternativas, aceptación y consecuencias cruzadas, incluyendo opción de no cambiar",
          "next": "tradeoffs",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "trust": 4,
            "risk": -5
          }
        },
        {
          "id": "pilot",
          "label": "Proponer piloto sintético sin datos personales para comprobar viabilidad antes de renegociar todo el contrato",
          "next": "governance",
          "delta": {
            "capacity": -6,
            "budget": -7,
            "evidence": 10,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "tradeoffs",
      "title": "Operaciones no quiere retrasar una planta crítica; Ventas teme perder la relación y el área de privacidad requiere limitaciones escritas. No existe una solución que mejore todas las variables.",
      "choices": [
        {
          "id": "sequence",
          "label": "Proponer entrega escalonada del alcance original y estudio posterior sujeto a aprobación explícita",
          "next": "governance",
          "delta": {
            "capacity": -8,
            "trust": 6,
            "evidence": 10,
            "risk": -5
          }
        },
        {
          "id": "swap",
          "label": "Sustituir una visualización de menor valor por validación de datos con límites y aceptación del cliente",
          "next": "negotiation",
          "delta": {
            "capacity": -5,
            "budget": 3,
            "trust": 2,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "governance",
      "title": "El comité distingue explorar una hipótesis de entregar un producto. Los responsables exigen criterios medibles de salida y facultad de suspender cualquier uso de datos individuales.",
      "choices": [
        {
          "id": "rules",
          "label": "Formalizar cambio con criterios, registro de decisiones, firma autorizada y rechazo explícito de usos no permitidos",
          "next": "negotiation",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "trust": 5,
            "risk": -7
          }
        },
        {
          "id": "conditional-scope",
          "label": "Preparar una carta de opciones no vinculante, señalando entregables aún sujetos a revisión",
          "next": "proposal",
          "delta": {
            "capacity": -4,
            "evidence": 7,
            "trust": 2,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "negotiation",
      "title": "El cliente solicita confirmar hoy un nuevo plazo y alcance. Debes escoger qué concesión ofrecer sin garantizar predicción, exponer individuos ni desproteger las entregas originales.",
      "choices": [
        {
          "id": "phased",
          "label": "Negociar estudio de viabilidad opcional y fechas distintas por planta, con alcance contractual vigente protegido",
          "next": "proposal",
          "delta": {
            "capacity": -8,
            "budget": -5,
            "trust": 7,
            "risk": -6
          }
        },
        {
          "id": "cost",
          "label": "Proponer ampliar presupuesto para pruebas agregadas, con puerta de decisión antes de construir el modelo",
          "next": "proposal",
          "delta": {
            "budget": 7,
            "capacity": -6,
            "evidence": 8,
            "trust": -3,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "proposal",
      "title": "El acuerdo simulado queda sujeto a autoridad formal. Puedes cerrar con entregables acotados, piloto de viabilidad separado o una replanificación más extensa con nuevos recursos.",
      "choices": [
        {
          "id": "retain",
          "label": "Mantener la entrega original y registrar petición predictiva para una fase contratada posteriormente",
          "next": "setback",
          "delta": {
            "capacity": -7,
            "trust": -5,
            "evidence": 8,
            "risk": -6
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "evidence": 10,
                "trust": 3
              }
            }
          ]
        },
        {
          "id": "study",
          "label": "Autorizar solo el diseño de un estudio con datos sintéticos y techo de gastos sujeto a firmas",
          "next": "setback",
          "delta": {
            "budget": -12,
            "capacity": -9,
            "evidence": 13,
            "risk": -3
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "budget": -6,
                "evidence": 12
              }
            }
          ]
        },
        {
          "id": "replan",
          "label": "Renegociar fechas y equipo para un alcance agregado adicional aprobado, sin tratamiento individual",
          "next": "setback",
          "delta": {
            "budget": -16,
            "capacity": -11,
            "trust": 6,
            "risk": 2
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "capacity": -5,
                "trust": 7
              }
            }
          ]
        }
      ]
    },
    {
      "id": "setback",
      "title": "El cliente anuncia una cuarta planta y pide que la nueva función se incluya sin coste adicional. No hay base contractual ni de datos para esa ampliación.",
      "choices": [
        {
          "id": "freeze",
          "label": "Mantener los límites escritos y abrir petición independiente con impactos por planta y derechos de datos",
          "next": "audit",
          "delta": {
            "capacity": -7,
            "evidence": 12,
            "trust": 3,
            "risk": -6
          }
        },
        {
          "id": "hold",
          "label": "Mantener abierto el análisis comercial y no comprometer fechas nuevas antes de aprobación",
          "next": "audit",
          "delta": {
            "capacity": 2,
            "evidence": 6,
            "trust": -4,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "audit",
      "title": "El comité revisa la negociación: peticiones iniciales, alternativa descartada, autorizaciones reales, costos y promesas pendientes. La simulación no puede firmar en nombre del cliente.",
      "choices": [
        {
          "id": "ledger",
          "label": "Entregar acta de concesiones, supuestos, exclusiones y firmas necesarias para cada cambio",
          "next": "signed-review-end",
          "delta": {
            "capacity": -6,
            "evidence": 14,
            "trust": 5
          }
        },
        {
          "id": "option-log",
          "label": "Entregar alternativas condicionadas con riesgos pendientes y próxima fecha de decisión",
          "next": "conditional-end",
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
      "id": "signed-review-end",
      "title": "Cierre documental de alcance defendible: las concesiones están trazadas pero ninguna modificación contractual se considera firmada o desplegada.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "conditional-end",
      "title": "Cierre de negociación provisional: la solicitud adicional continúa sujeta a viabilidad, privacidad, costos y aprobación independiente.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Editor-only: nunca serializar actores, revisiones o desenlaces futuros. */
export const CHAPTER_14_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 14,
  "stageId": "coordinate",
  "title": "Negociar alcance",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Responsable de programas y negociación B2B",
    "competencyKeys": [
      "negotiation",
      "communication",
      "planning",
      "documentation",
      "prioritization",
      "collaboration"
    ]
  },
  "company": {
    "name": "Cobalto Operaciones",
    "sector": "Consultoría de mantenimiento industrial ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Tres plantas y fecha ya comunicada",
      "Datos históricos insuficientes para predicción",
      "Privacidad prohíbe informes individuales no autorizados",
      "Presupuesto cerrado y contratos sin cambio firmado"
    ]
  },
  "context": "Durante la implantación de paneles agregados, el cliente exige funciones predictivas e indicadores individuales fuera del contrato y del consentimiento disponible.",
  "problem": "Negociar alcance sin prometer precisión, presupuesto o autorizaciones inexistentes; proteger entregables, opciones y autoridades de revisión.",
  "actors": [
    {
      "name": "Valeria, patrocinadora de operaciones",
      "objective": "Reducir paros con métricas accionables",
      "constraint": "Responde por tres plantas"
    },
    {
      "name": "Alonso, supervisor",
      "objective": "Obtener analítica de técnicos",
      "constraint": "No tiene facultad para tratar datos personales"
    },
    {
      "name": "Raquel, asesora de privacidad",
      "objective": "Restringir tratamiento de datos",
      "constraint": "No existe base autorizada para puntuación individual"
    },
    {
      "name": "Daniel, líder comercial",
      "objective": "Proteger la relación y la renovación",
      "constraint": "Teme comunicar limitaciones"
    },
    {
      "name": "Carmen, finanzas",
      "objective": "Controlar costo del proyecto",
      "constraint": "Toda ampliación requiere aprobación"
    }
  ],
  "information": {
    "knownAtStart": [
      "Contrato solo cubre paneles agregados",
      "Cliente solicita predicción y reporte individual",
      "Tres plantas con capacidades diferentes"
    ],
    "uncertainAtStart": [
      "Viabilidad predictiva real",
      "Costos totales de mantenimiento",
      "Autoridad para cada uso de datos",
      "Impacto de cambiar plazos entre plantas"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "request",
      "primary": true,
      "competingInterests": "Plazo y confianza frente a solicitud no presupuestada",
      "tradeoffs": "Descubrir, revisar o prometer",
      "delayedRisk": "La aceptación informal genera deuda posterior"
    },
    {
      "nodeId": "needs",
      "primary": true,
      "competingInterests": "Valor operativo frente a uso de datos del personal",
      "tradeoffs": "Objetivos agregados o consulta a afectados",
      "delayedRisk": "No inferir desempeño individual"
    },
    {
      "nodeId": "baseline",
      "primary": true,
      "competingInterests": "Alcance contractual frente a urgencia",
      "tradeoffs": "Control de cambio u opciones",
      "delayedRisk": "Reserva gastada previamente"
    },
    {
      "nodeId": "promise",
      "primary": true,
      "competingInterests": "Credibilidad comercial frente a compromisos inválidos",
      "tradeoffs": "Rectificar o estudio sintético",
      "delayedRisk": "Promesa temprana repercute en auditoría"
    },
    {
      "nodeId": "data",
      "primary": true,
      "competingInterests": "Precisión deseada frente a muestras insuficientes",
      "tradeoffs": "Viabilidad o mejora por reglas",
      "delayedRisk": "No prometer capacidad predictiva"
    },
    {
      "nodeId": "authority",
      "primary": true,
      "competingInterests": "Solicitante no equivale a titular/autorizador",
      "tradeoffs": "Responsables o límites de tratamiento",
      "delayedRisk": "Dato personal exige base válida"
    },
    {
      "nodeId": "finance",
      "primary": true,
      "competingInterests": "Presupuesto fijo y beneficio incierto",
      "tradeoffs": "Costo completo o reducción de alcance",
      "delayedRisk": "Efecto sobre otras plantas"
    },
    {
      "nodeId": "alternatives",
      "primary": true,
      "competingInterests": "Tres objetivos que requieren concesiones",
      "tradeoffs": "Matriz o piloto limitado",
      "delayedRisk": "Una hipótesis no equivale a producto"
    },
    {
      "nodeId": "tradeoffs",
      "primary": true,
      "competingInterests": "Valor, tiempo y protección de datos",
      "tradeoffs": "Fases o sustitución de entregable",
      "delayedRisk": "Alcance y cronograma deben aceptarse"
    },
    {
      "nodeId": "governance",
      "primary": true,
      "competingInterests": "Firma y criterio de suspensión",
      "tradeoffs": "Reglas o carta condicional",
      "delayedRisk": "Consentimiento y gates pendientes"
    },
    {
      "nodeId": "negotiation",
      "primary": true,
      "competingInterests": "Concesiones frente a alcance inicial",
      "tradeoffs": "Fases o coste extra",
      "delayedRisk": "No prometer precisión ni violar permisos"
    },
    {
      "nodeId": "proposal",
      "primary": true,
      "competingInterests": "Alcance acotado, estudio o reprogramación",
      "tradeoffs": "Tres propuestas defendibles",
      "delayedRisk": "Costos y confianza diferidos"
    },
    {
      "nodeId": "setback",
      "primary": true,
      "competingInterests": "Nueva planta sin base contractual",
      "tradeoffs": "Congelar o estudiar solicitud",
      "delayedRisk": "Ampliación no implícita"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Transparencia documental frente a cierre comercial",
      "tradeoffs": "Acta o log de opciones",
      "delayedRisk": "No asumir firma automática"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "signed-review-end",
      "outcome": "Negociación documentada con aprobaciones aún pendientes",
      "review": "Comprobar evidencia, autoridad, derechos y concesiones por planta"
    },
    {
      "nodeId": "conditional-end",
      "outcome": "Opciones comerciales no vinculantes y próximo control de cambio",
      "review": "Validar presupuesto, datos y revisión legal antes de activar funciones"
    }
  ],
  "humanReview": {
    "artifact": "Registro de cambio de alcance: baseline, alternativas, supuestos, privacidad, costos, concesiones y responsables",
    "questions": [
      "¿Qué promesa debió condicionarse desde el inicio?",
      "¿A quién consultaste por el uso de datos individuales?",
      "¿Qué concesión afectó entregables de otras plantas?",
      "¿Qué firmas faltan antes de interpretar el acuerdo como vinculante?"
    ],
    "limitations": "El escenario simula negociaciones; no firma contratos, autoriza tratamiento de datos ni certifica competencias."
  }
};
