import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_06: Scenario = {
  "id": "detroid-ch06-diagnostic-test",
  "version": 1,
  "start": "dropoff",
  "initial": {
    "trust": 48,
    "capacity": 64,
    "budget": 88,
    "risk": 27,
    "evidence": 17
  },
  "nodes": [
    {
      "id": "dropoff",
      "title": "Cauce Digital (SaaS empresarial ficticio) pierde usuarios durante la activación. El equipo atribuye el abandono al formulario largo, pero los clientes antiguos también abandonan. Solo quedan seis semanas para la renovación.",
      "choices": [
        {
          "id": "funnel",
          "label": "Revisar cohortes, eventos instrumentados y cambios de versión antes de escoger una prueba",
          "next": "funnel",
          "delta": {
            "capacity": -8,
            "evidence": 12
          }
        },
        {
          "id": "research",
          "label": "Entrevistar una muestra de usuarios nuevos y antiguos para detectar fricciones no instrumentadas",
          "next": "interviews",
          "delta": {
            "capacity": -7,
            "trust": 5,
            "evidence": 7
          }
        },
        {
          "id": "incentive",
          "label": "Ofrecer un incentivo de activación de inmediato para mostrar mejora, aceptando confusión en el diagnóstico",
          "next": "early-incentive",
          "delta": {
            "budget": -14,
            "trust": 4,
            "risk": 8
          },
          "later": [
            {
              "at": "readout",
              "delta": {
                "budget": -7,
                "evidence": -5,
                "risk": 5
              }
            }
          ]
        }
      ]
    },
    {
      "id": "funnel",
      "title": "La caída coincide con un cambio de autenticación, una campaña de perfiles nuevos y un fallo intermitente de analítica. La métrica agregada combina clientes de distinta antigüedad.",
      "choices": [
        {
          "id": "segment",
          "label": "Separar cohortes por contrato, versión y origen de campaña; requiere rehacer parte de la telemetría",
          "next": "segmentation",
          "delta": {
            "capacity": -10,
            "evidence": 15,
            "risk": -5
          }
        },
        {
          "id": "verify-auth",
          "label": "Auditar si la autenticación cambia el abandono y registrar incidencias observables",
          "next": "permissions",
          "delta": {
            "capacity": -8,
            "evidence": 9,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "interviews",
      "title": "Usuarios describen confusión con permisos y cansancio ante recordatorios. Una persona relata éxito gracias a un asesor, pero recibió ayuda excepcional.",
      "choices": [
        {
          "id": "observe",
          "label": "Observar sesiones consentidas con una muestra de tipos de usuario diferentes",
          "next": "segmentation",
          "delta": {
            "capacity": -9,
            "evidence": 12,
            "trust": 5
          }
        },
        {
          "id": "policy",
          "label": "Consultar soporte y privacidad antes de instrumentar seguimiento o pedir grabaciones",
          "next": "permissions",
          "delta": {
            "capacity": -6,
            "evidence": 7,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "early-incentive",
      "title": "Comercial difunde un descuento por activar cuentas. La activación sube, pero desconoces si aumentó uso útil o cuentas temporales. Finanzas cuestiona su continuidad.",
      "choices": [
        {
          "id": "pause",
          "label": "Limitar incentivos y proponer medición de adopción sostenida, aun si cae el indicador visible",
          "next": "permissions",
          "delta": {
            "trust": -4,
            "budget": 3,
            "evidence": 6,
            "risk": -3
          }
        },
        {
          "id": "continue",
          "label": "Mantener incentivo por el periodo completo con línea base explícita y coste adicional",
          "next": "council",
          "delta": {
            "budget": -12,
            "trust": 4,
            "risk": 7
          }
        }
      ]
    },
    {
      "id": "segmentation",
      "title": "El dato reparado revela que el abandono se concentra en empresas con SSO. Los participantes reclutados por campaña tenían otra configuración y no forman un grupo comparable.",
      "choices": [
        {
          "id": "stratify",
          "label": "Definir estratos por SSO y tamaño de empresa con criterios de exclusión publicados",
          "next": "council",
          "delta": {
            "capacity": -7,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "narrow",
          "label": "Probar solo en clientes de SSO, reconociendo que no se podrá generalizar a otros",
          "next": "design",
          "delta": {
            "capacity": -4,
            "evidence": 8,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "permissions",
      "title": "La política de privacidad permite métricas agregadas necesarias, pero impide grabar sesiones sin consentimiento. Soporte ofrece reproducir el fallo SSO en sandbox.",
      "choices": [
        {
          "id": "sandbox",
          "label": "Reproducir el problema en entorno sintético y comparar registros autorizados de autenticación",
          "next": "council",
          "delta": {
            "capacity": -9,
            "evidence": 12,
            "risk": -5
          }
        },
        {
          "id": "survey",
          "label": "Usar encuesta voluntaria y telemetría agregada, aceptando sesgo de participación",
          "next": "design",
          "delta": {
            "capacity": -3,
            "evidence": 5,
            "trust": 4,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "council",
      "title": "Producto desea un experimento rápido. Seguridad no admite rebajar protección SSO, Comercial exige retención y Finanzas reclama control del coste experimental.",
      "choices": [
        {
          "id": "protocol",
          "label": "Pactar objetivo, consentimiento, exclusiones y criterio de pausa antes de diseñar un experimento",
          "next": "design",
          "delta": {
            "capacity": -8,
            "evidence": 10,
            "trust": 5,
            "risk": -6
          }
        },
        {
          "id": "ship",
          "label": "Acotar un cambio reversible de interfaz y medirlo sin esperar consenso completo, con criterio de reversión",
          "next": "design",
          "delta": {
            "capacity": 2,
            "trust": -2,
            "risk": 6
          }
        }
      ]
    },
    {
      "id": "design",
      "title": "Debes elegir un diseño diagnóstico: experimento aleatorio por organización, despliegue escalonado o comparación histórica. Hay riesgo de interferencia entre personas de una misma empresa.",
      "choices": [
        {
          "id": "cluster",
          "label": "Asignar por organización a variante de onboarding, sin dividir compañeros, a costa de menor poder descriptivo",
          "next": "execution",
          "delta": {
            "budget": -16,
            "capacity": -10,
            "evidence": 14,
            "risk": -5
          },
          "later": [
            {
              "at": "readout",
              "delta": {
                "evidence": 12,
                "budget": -5
              }
            }
          ]
        },
        {
          "id": "stagger",
          "label": "Desplegar por oleadas con medidas previas y control de cambios concurrentes; los calendarios podrían sesgar",
          "next": "execution",
          "delta": {
            "budget": -11,
            "capacity": -8,
            "evidence": 9,
            "risk": 1
          },
          "later": [
            {
              "at": "readout",
              "delta": {
                "evidence": 8,
                "risk": 2
              }
            }
          ]
        },
        {
          "id": "historical",
          "label": "Comparar antes y después del cambio con alerta de factores de confusión y menor coste operativo",
          "next": "execution",
          "delta": {
            "budget": -5,
            "capacity": -4,
            "evidence": 3,
            "risk": 8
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
      "id": "execution",
      "title": "Inicia la comprobación. Dos organizaciones abandonan el piloto por cargas de trabajo y un error de seguimiento obliga a excluir registros. El método elegido debe conservar sus límites.",
      "choices": [
        {
          "id": "audit-loss",
          "label": "Registrar pérdidas y exclusiones por grupo y actualizar la muestra sin sustituir sujetos arbitrariamente",
          "next": "collision",
          "delta": {
            "capacity": -7,
            "evidence": 12,
            "risk": -4
          }
        },
        {
          "id": "retain",
          "label": "Mantener reglas originales, cerrar el corte de datos y reportar la pérdida como limitación",
          "next": "collision",
          "delta": {
            "capacity": 2,
            "evidence": 4,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "collision",
      "title": "El cliente más grande actualiza su directorio SSO durante el piloto. El abandono mejora en esa empresa, pero puede deberse al directorio y no a tu intervención.",
      "choices": [
        {
          "id": "adjust",
          "label": "Separar el impacto del directorio, presentar resultados estratificados y reconocer intervalos inciertos",
          "next": "readout",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "trust": 4,
            "risk": -5
          }
        },
        {
          "id": "annotate",
          "label": "Mantener la serie completa e incluir evento externo visible en la interpretación",
          "next": "readout",
          "delta": {
            "capacity": 2,
            "evidence": 4,
            "trust": 2,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "readout",
      "title": "Dirección pide una conclusión. La activación inicial mejoró en varios grupos, pero la retención de treinta días aún no está disponible y existe pérdida de participantes.",
      "choices": [
        {
          "id": "bounded",
          "label": "Entregar resultados por cohorte, coste, incertidumbre, pérdidas y nuevo periodo de validación",
          "next": "reviewed-end",
          "delta": {
            "evidence": 12,
            "capacity": -5,
            "trust": 5
          }
        },
        {
          "id": "decision",
          "label": "Recomendar un despliegue reversible limitado con condiciones de pausa y evaluación de retención",
          "next": "conditional-end",
          "delta": {
            "budget": 4,
            "trust": 3,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "reviewed-end",
      "title": "Cierre de diagnóstico verificable: se registran métodos, exclusiones, factores externos y límites. El test no acredita causalidad general ni retención sostenida.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "conditional-end",
      "title": "Cierre con decisión provisional: el cambio puede ser útil en grupos concretos, pero requiere nueva observación y aprobación profesional antes de ampliarse.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Editorial dossier; no learner-facing imports. */
export const CHAPTER_06_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 6,
  "stageId": "diagnose",
  "title": "Comprobar el diagnóstico",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Líder de producto y experimentación",
    "competencyKeys": [
      "data",
      "diagnosis",
      "technical",
      "planning",
      "documentation"
    ]
  },
  "company": {
    "name": "Cauce Digital",
    "sector": "Software B2B ficticio",
    "fictional": true,
    "operatingConstraints": [
      "Seis semanas para renovación",
      "SSO empresarial obligatorio en varias cuentas",
      "Permisos de datos y consentimiento",
      "Recursos de analítica limitados"
    ]
  },
  "context": "El producto experimenta abandono durante el alta. Una campaña, un cambio de SSO y problemas de telemetría coinciden con ese descenso, dificultando distinguir hipótesis de causas.",
  "problem": "Diseñar una prueba válida, ética y reversible de un diagnóstico con interferencia por organización, pérdidas muestrales y cambios externos.",
  "actors": [
    {
      "name": "Elena, líder de Producto",
      "objective": "Reducir abandono durante activación",
      "constraint": "Necesita decisión antes de renovación"
    },
    {
      "name": "Álex, seguridad y privacidad",
      "objective": "Conservar controles SSO y límites de seguimiento",
      "constraint": "No autoriza grabaciones sin consentimiento"
    },
    {
      "name": "Víctor, ventas empresariales",
      "objective": "Proteger renovaciones y demostrar mejora",
      "constraint": "Prometió revisar adopción en seis semanas"
    },
    {
      "name": "Mina, analista de producto",
      "objective": "Comparar cohortes y aleatorización",
      "constraint": "Telemetría parcialmente defectuosa"
    },
    {
      "name": "Patricia, finanzas",
      "objective": "Vigilar descuentos y costes",
      "constraint": "Una sola iteración grande posible"
    }
  ],
  "information": {
    "knownAtStart": [
      "Abandono durante alta",
      "Intervención de SSO",
      "Campaña comercial activa"
    ],
    "uncertainAtStart": [
      "Cohortes afectadas",
      "Interferencia entre participantes",
      "Sesgo de retención",
      "Atribución de cambios externos"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "dropoff",
      "primary": true,
      "competingInterests": "Urgencia comercial frente a precisión de medición",
      "tradeoffs": "Instrumentación, usuarios o incentivo",
      "delayedRisk": "El incentivo altera conducta y complica atribución"
    },
    {
      "nodeId": "funnel",
      "primary": true,
      "competingInterests": "Datos incompletos frente a seguridad de autenticación",
      "tradeoffs": "Separar cohortes o investigar SSO",
      "delayedRisk": "La tasa agregada mezcla poblaciones"
    },
    {
      "nodeId": "interviews",
      "primary": false,
      "competingInterests": "Voces de usuarios vs representatividad",
      "tradeoffs": "Observación consentida o revisión de privacidad",
      "delayedRisk": "Sesgo de muestra en sesiones"
    },
    {
      "nodeId": "early-incentive",
      "primary": true,
      "competingInterests": "Activación superficial frente a uso sostenido",
      "tradeoffs": "Pausar incentivo o continuar con costes",
      "delayedRisk": "Coste y confusión emergen en lectura final"
    },
    {
      "nodeId": "segmentation",
      "primary": true,
      "competingInterests": "Validez interna vs generalización",
      "tradeoffs": "Estratos o diagnóstico de clientes SSO",
      "delayedRisk": "Generalización fuera del alcance"
    },
    {
      "nodeId": "permissions",
      "primary": true,
      "competingInterests": "Necesidad de evidencia frente a datos privados",
      "tradeoffs": "Sandbox sintético o encuesta voluntaria",
      "delayedRisk": "Límites de consentimiento y selección"
    },
    {
      "nodeId": "council",
      "primary": true,
      "competingInterests": "Velocidad producto vs Seguridad, Finanzas y Ventas",
      "tradeoffs": "Protocolo o lanzamiento reversible",
      "delayedRisk": "Riesgo de experimento mal controlado"
    },
    {
      "nodeId": "design",
      "primary": true,
      "competingInterests": "Validez experimental frente a recursos y cobertura",
      "tradeoffs": "Aleatorización por empresa, oleadas o histórico",
      "delayedRisk": "Diseño afecta evidencia diferida"
    },
    {
      "nodeId": "execution",
      "primary": true,
      "competingInterests": "Pérdidas muestrales frente a necesidad de decisión",
      "tradeoffs": "Auditar exclusiones o congelar corte",
      "delayedRisk": "Atrición sesga la interpretación"
    },
    {
      "nodeId": "collision",
      "primary": true,
      "competingInterests": "Cambio externo SSO frente a atribución a intervención",
      "tradeoffs": "Ajustar estratos o anotar acontecimiento",
      "delayedRisk": "Confusión por directorio"
    },
    {
      "nodeId": "readout",
      "primary": true,
      "competingInterests": "Comunicar mejoras vs falta de retención longitudinal",
      "tradeoffs": "Análisis acotado o lanzamiento reversible",
      "delayedRisk": "No confundir señal temprana con desempeño sostenido"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "reviewed-end",
      "outcome": "Prueba con límites y denominadores documentados",
      "review": "Auditar protocolo y cambios externos antes de aceptar inferencias"
    },
    {
      "nodeId": "conditional-end",
      "outcome": "Recomendación de decisión acotada sin validación de retención sostenida",
      "review": "Confirmar criterio de pausa y revisión profesional"
    }
  ],
  "humanReview": {
    "artifact": "Informe de protocolo, cohorte, asignación, exclusiones, comparación y validez del diagnóstico",
    "questions": [
      "¿Qué hipótesis competían al formular el experimento?",
      "¿Cómo evitaste contaminar participantes de una organización?",
      "¿Qué cambios externos impiden atribuir toda la mejora?",
      "¿Qué regla obliga a pausar o revertir la decisión?"
    ],
    "limitations": "Los efectos son sintéticos; no produce resultados estadísticos reales, inferencia causal concluyente ni nivel profesional."
  }
};
