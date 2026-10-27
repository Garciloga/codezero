import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_20: Scenario = {
  "id": "detroid-ch20-bridge-case",
  "version": 1,
  "start": "transfer",
  "initial": {
    "trust": 49,
    "capacity": 61,
    "budget": 112,
    "risk": 29,
    "evidence": 17
  },
  "nodes": [
    {
      "id": "transfer",
      "title": "Savia Cloud (SaaS B2B ficticio) propone un caso puente entre Customer Success, Account Management y operaciones analíticas. Una empresa cliente contempla ampliar licencias: su uso ha disminuido tras reorganizar equipos, pero los datos de actividad no explican por sí solos el valor obtenido.",
      "choices": [
        {
          "id": "stakeholders",
          "label": "Investigar objetivos de las personas usuarias y del patrocinador antes de ofrecer expansión o atribuir el problema a falta de capacitación",
          "next": "discovery",
          "delta": {
            "capacity": -8,
            "evidence": 12,
            "trust": 5,
            "risk": -5
          }
        },
        {
          "id": "data",
          "label": "Revisar cohortes, accesos autorizados y cambios de denominador antes de construir una propuesta comercial",
          "next": "analytics",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "risk": -6
          }
        },
        {
          "id": "sell",
          "label": "Ofrecer una ampliación anual con descuento inmediato basándose solo en el ingreso potencial y el promedio de usuarios activos",
          "next": "early",
          "delta": {
            "trust": 6,
            "budget": -10,
            "risk": 12
          },
          "later": [
            {
              "at": "setback",
              "delta": {
                "trust": -14,
                "budget": -8,
                "risk": 11
              }
            }
          ]
        }
      ]
    },
    {
      "id": "discovery",
      "title": "Entrevistas consentidas muestran que hay tres equipos con necesidades distintas. El patrocinador pide continuidad, pero soporte necesita ejemplos técnicos y Finanzas exige no pagar cuentas que ya no usan la herramienta.",
      "choices": [
        {
          "id": "roles",
          "label": "Separar decisiones propias de Customer Success, Account Management y análisis operativo con responsables distintos",
          "next": "segments",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "trust": 4,
            "risk": -5
          }
        },
        {
          "id": "pain",
          "label": "Contrastar un caso de trabajo de alto impacto y una muestra de abandono sin extrapolar a toda la organización",
          "next": "requirements",
          "delta": {
            "capacity": -6,
            "evidence": 10,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "analytics",
      "title": "El tablero mezcla usuarios desactivados con personal que cambió de área. También incluye automatizaciones que elevan eventos sin demostrar mejores resultados. Comparar cuentas sin ajustar la composición generaría un argumento engañoso.",
      "choices": [
        {
          "id": "cohorts",
          "label": "Reconstruir métricas por equipo y exposición, documentando exclusiones y fuentes de los eventos",
          "next": "segments",
          "delta": {
            "capacity": -10,
            "evidence": 16,
            "risk": -7
          }
        },
        {
          "id": "limits",
          "label": "Presentar hipótesis provisional de adopción, con datos faltantes y preguntas para una visita autorizada",
          "next": "privacy",
          "delta": {
            "capacity": -5,
            "evidence": 10,
            "trust": 2,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "early",
      "title": "Comercial redacta la oferta, pero el cliente revela una nueva política de accesos y desacuerdos internos sobre el servicio. Un descuento no restablece permisos ni prueba necesidad de más licencias.",
      "choices": [
        {
          "id": "correct",
          "label": "Retirar la oferta como compromiso y explicar que primero deben verificarse uso, responsables y valor real",
          "next": "privacy",
          "delta": {
            "trust": -6,
            "evidence": 9,
            "risk": -6
          }
        },
        {
          "id": "option",
          "label": "Convertir el presupuesto en una opción condicionada a una prueba de valor y revisión de seguridad",
          "next": "requirements",
          "delta": {
            "capacity": -6,
            "budget": -4,
            "evidence": 7,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "segments",
      "title": "El equipo comercial depende de reportes semanales, el técnico necesita sincronización fiable y Recursos Humanos sólo participa en capacitación. La cuenta matriz gestiona permisos corporativos pero cada área conserva datos segregados.",
      "choices": [
        {
          "id": "matrix",
          "label": "Construir matriz por equipo: problema, indicador, evidencia, acceso, responsable y propuesta medible",
          "next": "privacy",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "trust": 5,
            "risk": -6
          }
        },
        {
          "id": "pilot",
          "label": "Elegir un área voluntaria con autorización para estudiar causas sin leer datos personales de otra unidad",
          "next": "requirements",
          "delta": {
            "capacity": -6,
            "evidence": 11,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "requirements",
      "title": "El patrocinador pide demostrar retorno en cuatro semanas y explorar qué funciones podrían ampliarse. El proyecto debe distinguir adopción, resultados operativos y oportunidad contractual.",
      "choices": [
        {
          "id": "criteria",
          "label": "Definir criterios observables y una hipótesis de valor por puesto antes de calcular renovación o expansión",
          "next": "privacy",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "risk": -6
          }
        },
        {
          "id": "renew",
          "label": "Proponer continuidad de funciones actuales con objetivos mínimos y decisión comercial separada",
          "next": "economics",
          "delta": {
            "capacity": -5,
            "trust": 3,
            "evidence": 8,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "privacy",
      "title": "Seguridad prohíbe exportar actividad individual entre áreas; un gerente insiste en comparar empleados. Debes preservar datos por equipo y evitar deducir desempeño personal de clics.",
      "choices": [
        {
          "id": "aggregate",
          "label": "Trabajar sólo con agregados autorizados y pruebas sintéticas, documentando supuestos de autorización",
          "next": "economics",
          "delta": {
            "capacity": -7,
            "evidence": 15,
            "risk": -8
          }
        },
        {
          "id": "restricted",
          "label": "Limitar el análisis al área voluntaria, con consentimiento y reglas de retención claras",
          "next": "role-boundary",
          "delta": {
            "capacity": -4,
            "evidence": 9,
            "trust": -2,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "economics",
      "title": "Una renovación evita costo de cambio, pero el cliente cuestiona retorno: una parte del valor es calidad de respuesta y otra depende de procesos ajenos al SaaS. El proveedor no puede prometer una mejora causal con este conjunto de datos.",
      "choices": [
        {
          "id": "scenarios",
          "label": "Comparar costo completo, alternativa de no ampliar y una expansión incremental con hipótesis contrastables",
          "next": "role-boundary",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "budget": -5,
            "risk": -7
          }
        },
        {
          "id": "threshold",
          "label": "Diseñar un umbral de decisión para una prueba de valor limitada, separando negocio de formación",
          "next": "proposal",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "role-boundary",
      "title": "La persona quiere probar simultáneamente Customer Success, Account Management y analítica. La dirección propone medirla por facturación, pero una sola venta simulada no demuestra capacidad en las tres posiciones.",
      "choices": [
        {
          "id": "deliverables",
          "label": "Preparar tres artefactos: diagnóstico de adopción, oferta condicionada y análisis de evidencia, señalando ayuda recibida",
          "next": "proposal",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "trust": 5,
            "risk": -6
          }
        },
        {
          "id": "one-focus",
          "label": "Elegir una tarea puente central y documentar qué funciones quedan fuera de su muestra de práctica",
          "next": "negotiation",
          "delta": {
            "capacity": -5,
            "evidence": 8,
            "risk": 1
          }
        }
      ]
    },
    {
      "id": "proposal",
      "title": "El cliente ofrece ejecutar una prueba parcial. Soporte no puede dedicar más de seis horas y Finanzas exige control de gasto. La expansión solo podría estudiarse tras un resultado verificable.",
      "choices": [
        {
          "id": "reversible",
          "label": "Proponer prueba de valor en un equipo autorizado con criterio de parada, revisión humana y presupuesto límite",
          "next": "negotiation",
          "delta": {
            "capacity": -9,
            "budget": -10,
            "evidence": 12,
            "trust": 5,
            "risk": -6
          }
        },
        {
          "id": "commercial",
          "label": "Preparar dos ofertas no vinculantes y mostrar el coste de mantener lo actual sin declarar incremento de productividad",
          "next": "handoff",
          "delta": {
            "capacity": -4,
            "evidence": 8,
            "trust": 2,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "negotiation",
      "title": "El patrocinador prefiere alcance amplio, la responsable de equipo quiere una prueba reversible y Seguridad exige segregación. Debes explicitar concesiones y no prometer resultados de aprendizaje.",
      "choices": [
        {
          "id": "tradeoff",
          "label": "Acordar objetivos, autoridad, costos, exclusiones y límites de datos por equipo sin ocultar conflictos",
          "next": "handoff",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "trust": 6,
            "risk": -6
          }
        },
        {
          "id": "minimal",
          "label": "Plantear un acuerdo de intención limitado, sujeto a permisos y confirmación del cliente",
          "next": "execution",
          "delta": {
            "capacity": -5,
            "evidence": 7,
            "trust": -2,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "handoff",
      "title": "El caso pasa de exploración a ejecución simulada. Customer Success debe comunicar tareas y valor, Account Management registrar compromisos y analítica revisar el mismo denominador en todas las fases.",
      "choices": [
        {
          "id": "raci",
          "label": "Definir responsables por artefacto, historial de decisiones y mecanismo de escalamiento antes de la prueba",
          "next": "execution",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "trust": 5,
            "risk": -5
          }
        },
        {
          "id": "lean",
          "label": "Reducir la coordinación a un documento de control de cambios, aclarando el riesgo de interpretación",
          "next": "execution",
          "delta": {
            "capacity": 2,
            "evidence": 7,
            "trust": -2,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "execution",
      "title": "Puedes practicar una entrega operativa, una negociación comercial o un análisis independiente. La tarea elegida debe documentar su evidencia y ayuda, sin convertirse en certificado de puesto.",
      "choices": [
        {
          "id": "adoption",
          "label": "Diseñar ejercicio de adopción con criterios por equipo y seguimiento sin datos personales de terceros",
          "next": "setback",
          "delta": {
            "capacity": -11,
            "budget": -8,
            "trust": 6,
            "evidence": 12,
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
        },
        {
          "id": "account",
          "label": "Preparar renovación opcional por fases con supuestos de valor, riesgos y firmas aún pendientes",
          "next": "setback",
          "delta": {
            "capacity": -8,
            "budget": -6,
            "trust": 4,
            "evidence": 9,
            "risk": 2
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": -2,
                "evidence": 9
              }
            }
          ]
        },
        {
          "id": "analysis",
          "label": "Realizar ejercicio de validación de indicadores por cohorte y explicar límites de atribución causal",
          "next": "setback",
          "delta": {
            "capacity": -12,
            "evidence": 16,
            "budget": -5,
            "risk": -7
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "evidence": 12,
                "capacity": -3
              }
            }
          ]
        }
      ]
    },
    {
      "id": "setback",
      "title": "El cliente reorganiza un equipo antes de la revisión y los indicadores cambian de base. Los resultados del ejercicio no son comparables sin ajustar; tampoco se confirma la firma del patrocinador.",
      "choices": [
        {
          "id": "rebase",
          "label": "Revisar el denominador, documentar cambios y diferenciar evidencia observada de intención comercial",
          "next": "audit",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "trust": 4,
            "risk": -7
          }
        },
        {
          "id": "defer",
          "label": "Mantener conclusiones como hipótesis y solicitar otra ventana de observación, preservando condiciones del acuerdo",
          "next": "audit",
          "delta": {
            "capacity": 3,
            "evidence": 8,
            "trust": -3,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "audit",
      "title": "La revisión del caso puente pregunta qué habilidades se observaron en cada función, cuál fue la ayuda recibida y qué documentación permitiría revisar una decisión futura. No hay contratación ni ampliación real.",
      "choices": [
        {
          "id": "portfolio",
          "label": "Cerrar con tres tipos de evidencia diferenciada, resultados limitados y revisión humana por función",
          "next": "bridge-end",
          "delta": {
            "capacity": -6,
            "evidence": 14,
            "trust": 5
          }
        },
        {
          "id": "explore",
          "label": "Recomendar otra práctica transversal sin inferir ajuste laboral ni comprometer gasto del cliente",
          "next": "provisional-end",
          "delta": {
            "capacity": 4,
            "evidence": 8,
            "trust": -2,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "bridge-end",
      "title": "Cierre puente: hay evidencias de prácticas en funciones distintas, no nivel certificado, idoneidad laboral ni contrato ejecutado.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "provisional-end",
      "title": "Cierre exploratorio: las hipótesis de rol y negocio siguen abiertas y exigen tareas nuevas, contexto y revisión humana.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Private editor-only review notes; exclude from active learner endpoints. */
export const CHAPTER_20_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 20,
  "stageId": "explore",
  "title": "Caso puente",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "customer_success",
    "title": "Profesional explorando Customer Success, Account Management y analítica",
    "competencyKeys": [
      "communication",
      "diagnosis",
      "data",
      "negotiation",
      "planning",
      "documentation"
    ]
  },
  "company": {
    "name": "Savia Cloud",
    "sector": "SaaS empresarial ficticio",
    "fictional": true,
    "operatingConstraints": [
      "Tres equipos con permisos separados",
      "Datos de actividad con denominadores diferentes",
      "Piloto sin firma de renovación",
      "Presupuesto y horas de soporte limitados"
    ]
  },
  "context": "Una cuenta SaaS B2B presenta caída de uso y una decisión comercial pendiente mientras una persona explora tareas de tres puestos relacionados.",
  "problem": "Probar transferencia entre análisis de adopción, negociación y gestión de cuenta sin confundir una buena simulación con una credencial o una venta.",
  "actors": [
    {
      "name": "Ariadna, Customer Success",
      "objective": "Restablecer valor observado",
      "constraint": "No controla contratos ni datos personales"
    },
    {
      "name": "Esteban, Account Manager",
      "objective": "Preservar renovación con compromisos válidos",
      "constraint": "Ninguna oferta tiene firma"
    },
    {
      "name": "Rocío, analista",
      "objective": "Comparar cohortes de forma reproducible",
      "constraint": "Las definiciones de actividad cambiaron"
    },
    {
      "name": "Nora, patrocinadora cliente",
      "objective": "Reducir gasto sin perder resultados",
      "constraint": "Tres áreas reorganizadas"
    },
    {
      "name": "Miguel, seguridad del cliente",
      "objective": "Proteger datos segregados por unidad",
      "constraint": "Prohíbe cruces individuales"
    }
  ],
  "information": {
    "knownAtStart": [
      "Cae el uso agregado",
      "Se contempla renovar o ampliar",
      "La experiencia de tres roles se solapa"
    ],
    "uncertainAtStart": [
      "Valor causal de los cambios de uso",
      "Acceso autorizado por equipo",
      "Costo de oportunidad por alternativa",
      "Contribución independiente del aprendiz",
      "Firma y responsables contractuales"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "transfer",
      "primary": true,
      "competingInterests": "Roles superpuestos y valor no demostrado",
      "tradeoffs": "Investigar, analizar o vender",
      "delayedRisk": "Oferta basada en clicks perjudica la confianza"
    },
    {
      "nodeId": "discovery",
      "primary": false,
      "competingInterests": "Necesidades desiguales de tres áreas",
      "tradeoffs": "Mapear funciones o caso de trabajo",
      "delayedRisk": "No extrapolar entrevistas"
    },
    {
      "nodeId": "analytics",
      "primary": true,
      "competingInterests": "Datos y denominadores incompatibles",
      "tradeoffs": "Cohortes o hipótesis",
      "delayedRisk": "No deducir valor de eventos"
    },
    {
      "nodeId": "early",
      "primary": true,
      "competingInterests": "Presión por ingresos y restricciones de cliente",
      "tradeoffs": "Retirar o condicionar",
      "delayedRisk": "Costo diferido de promesa"
    },
    {
      "nodeId": "segments",
      "primary": false,
      "competingInterests": "Responsabilidad y acceso por unidad",
      "tradeoffs": "Matriz o piloto autorizado",
      "delayedRisk": "Riesgo de cruzar datos"
    },
    {
      "nodeId": "requirements",
      "primary": true,
      "competingInterests": "Indicadores de éxito y presupuesto",
      "tradeoffs": "Criterios o continuidad",
      "delayedRisk": "No confundir entrenamiento y retorno"
    },
    {
      "nodeId": "privacy",
      "primary": true,
      "competingInterests": "Segregación corporativa y privacidad",
      "tradeoffs": "Agregados o área voluntaria",
      "delayedRisk": "No rankear personas"
    },
    {
      "nodeId": "economics",
      "primary": false,
      "competingInterests": "Renovación vs valor incremental incierto",
      "tradeoffs": "Escenarios o umbral",
      "delayedRisk": "Retorno no atribuible"
    },
    {
      "nodeId": "role-boundary",
      "primary": true,
      "competingInterests": "Tres trabajos y una única práctica",
      "tradeoffs": "Tres artefactos o foco",
      "delayedRisk": "Una simulación no certifica tres roles"
    },
    {
      "nodeId": "proposal",
      "primary": true,
      "competingInterests": "Prueba limitada y presupuesto",
      "tradeoffs": "Piloto reversible u ofertas",
      "delayedRisk": "Acuerdo no vinculante"
    },
    {
      "nodeId": "negotiation",
      "primary": false,
      "competingInterests": "Patrocinador, seguridad y operación",
      "tradeoffs": "Concesiones o intención",
      "delayedRisk": "Necesidad de firmas"
    },
    {
      "nodeId": "handoff",
      "primary": false,
      "competingInterests": "Traspasos de diagnóstico, cuenta y analítica",
      "tradeoffs": "RACI o control reducido",
      "delayedRisk": "Denominador variable"
    },
    {
      "nodeId": "execution",
      "primary": true,
      "competingInterests": "Tres tipos de práctica profesional",
      "tradeoffs": "Adopción, cuenta o métricas",
      "delayedRisk": "Revisión diferida y ayudas"
    },
    {
      "nodeId": "setback",
      "primary": true,
      "competingInterests": "Reorganización invalida comparación simple",
      "tradeoffs": "Rebasar o posponer",
      "delayedRisk": "No dar por firmado"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Competencias observadas con límites",
      "tradeoffs": "Portafolio o exploración",
      "delayedRisk": "No contratación ni certificación"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "bridge-end",
      "outcome": "Portafolio de casos funcionales diferenciados",
      "review": "Revisar independencia, colaboración, fuentes y validez comercial"
    },
    {
      "nodeId": "provisional-end",
      "outcome": "Hipótesis de rol aún abierta",
      "review": "Solicitar nuevos casos con condiciones distintas"
    }
  ],
  "humanReview": {
    "artifact": "Portafolio puente con tres entregables por rol, contribución propia, fuentes, ayudas, límites y decisiones futuras",
    "questions": [
      "¿Qué habilidad se transfirió realmente y cuál fue sólo interés?",
      "¿Qué cambio de denominador modificó tu recomendación?",
      "¿Qué diferencia hay entre ofrecer una opción y obtener un contrato?",
      "¿Qué caso nuevo usarías para revisar tus evidencias sin datos indebidos?"
    ],
    "limitations": "Sin nivel laboral, contratación, certificación, datos de clientes reales ni autorización contractual."
  }
};
