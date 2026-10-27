import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_16: Scenario = {
  "id": "detroid-ch16-impact-identification",
  "version": 1,
  "start": "after-launch",
  "initial": {
    "trust": 49,
    "capacity": 59,
    "budget": 121,
    "risk": 27,
    "evidence": 18
  },
  "nodes": [
    {
      "id": "after-launch",
      "title": "Valle Norte Distribución (operador logístico ficticio) implantó una ruta automatizada en cuatro almacenes. El promedio de entregas mejora, pero aumentan quejas de turnos, reclamos de comercios pequeños y fallos en zonas de difícil acceso.",
      "choices": [
        {
          "id": "signals",
          "label": "Abrir investigación de impactos por cliente, trabajador, proveedor y comunidad en lugar de juzgar solo la media",
          "next": "signals",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "listen",
          "label": "Consultar a personas afectadas, incluyendo turnos nocturnos y comercios que no aparecen en el promedio",
          "next": "voices",
          "delta": {
            "capacity": -8,
            "trust": 5,
            "evidence": 9
          }
        },
        {
          "id": "headline",
          "label": "Declarar éxito en toda la operación con base en la media y aplazar el análisis de grupos minoritarios",
          "next": "premature",
          "delta": {
            "trust": 6,
            "capacity": 4,
            "risk": 12
          },
          "later": [
            {
              "at": "shock",
              "delta": {
                "trust": -15,
                "risk": 11,
                "capacity": -8
              }
            }
          ]
        }
      ]
    },
    {
      "id": "signals",
      "title": "El promedio incorpora rutas densas muy eficientes; las entregas fallidas aumentaron en municipios dispersos. El sistema de quejas cambió su denominador y los proveedores no reportan incidentes igual.",
      "choices": [
        {
          "id": "segment",
          "label": "Separar resultados por ubicación, volumen, condición laboral y tipo de cliente, preservando privacidad",
          "next": "distribution",
          "delta": {
            "capacity": -10,
            "evidence": 16,
            "risk": -7
          }
        },
        {
          "id": "audit-data",
          "label": "Auditar fuente de indicadores y sesgo de reclamos antes de comparar el antes y después",
          "next": "measurement",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "voices",
      "title": "Conductores informan presión por descansos, clientes pequeños citan horarios imposibles y un proveedor denuncia transferencias de costo sin nueva tarifa; el grupo que diseñó la solución no sufrió esos efectos.",
      "choices": [
        {
          "id": "protected",
          "label": "Establecer entrevistas consentidas y canal sin represalias para identificar impactos sin ranking personal",
          "next": "distribution",
          "delta": {
            "capacity": -9,
            "evidence": 12,
            "trust": 6,
            "risk": -7
          }
        },
        {
          "id": "representatives",
          "label": "Reunir representantes de turnos, comercios y proveedores para contraste de hipótesis y responsabilidades",
          "next": "stakeholders",
          "delta": {
            "capacity": -7,
            "trust": 7,
            "evidence": 10,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "premature",
      "title": "La comunicación promocional se distribuye antes de conocer nuevos reclamos de pequeños comercios. El área de seguridad advierte que algunos conductores redujeron pausas para cumplir métricas.",
      "choices": [
        {
          "id": "correct",
          "label": "Rectificar la afirmación de éxito universal y elevar los riesgos de seguridad laboral y servicio desigual",
          "next": "measurement",
          "delta": {
            "trust": -7,
            "evidence": 9,
            "risk": -7
          }
        },
        {
          "id": "pause-messaging",
          "label": "Suspender promoción y pedir reporte acotado por población y criticidad",
          "next": "stakeholders",
          "delta": {
            "capacity": -5,
            "evidence": 7,
            "trust": -4,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "distribution",
      "title": "Los efectos no son homogéneos: cuentas grandes ahorran tiempo, pequeños comercios pierden flexibilidad y la flota de otra región no comparte infraestructura de señalización.",
      "choices": [
        {
          "id": "equity",
          "label": "Crear matriz de distribución de costos y beneficios, con excepciones, impactos indirectos y evidencia faltante",
          "next": "measurement",
          "delta": {
            "capacity": -10,
            "evidence": 15,
            "trust": 5,
            "risk": -6
          }
        },
        {
          "id": "threshold",
          "label": "Definir umbrales mínimos de servicio por grupo afectado y seguimiento independiente de promedios",
          "next": "safety",
          "delta": {
            "capacity": -7,
            "evidence": 10,
            "trust": 3,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "measurement",
      "title": "Un aumento de quejas refleja en parte una nueva forma de registro, pero también hay incidentes corroborados. Una caída de tiempos promedio no mide descansos ni experiencia del cliente.",
      "choices": [
        {
          "id": "triangulate",
          "label": "Triangular telemetría, auditorías, quejas y observación consentida evitando revelar datos personales",
          "next": "stakeholders",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -6
          }
        },
        {
          "id": "baseline",
          "label": "Documentar una línea base heterogénea y solicitar segunda ventana de medición comparable",
          "next": "safety",
          "delta": {
            "capacity": -7,
            "evidence": 10,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "stakeholders",
      "title": "Dirección quiere preservar ahorros; Operaciones reclama capacidad y los pequeños clientes no participaron en el diseño. El responsable de seguridad exige no normalizar riesgos con un indicador comercial.",
      "choices": [
        {
          "id": "council",
          "label": "Establecer revisión con personas afectadas, autoridad de seguridad y representantes de ambos tamaños de cuenta",
          "next": "safety",
          "delta": {
            "capacity": -9,
            "trust": 7,
            "evidence": 11,
            "risk": -7
          }
        },
        {
          "id": "independent",
          "label": "Encargar contraste limitado e independiente de impactos con publicación de hipótesis y alcance",
          "next": "economics",
          "delta": {
            "budget": -9,
            "capacity": -7,
            "evidence": 12,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "safety",
      "title": "Se detecta una ruta que incentiva saltar descanso legal. El simulador no permite continuar una operación insegura; la cuestión es cómo contener y documentar el daño.",
      "choices": [
        {
          "id": "stop-rule",
          "label": "Exigir detener la ruta insegura y definir comprobación de pausas antes de revisar indicadores de rendimiento",
          "next": "economics",
          "delta": {
            "capacity": -10,
            "budget": -6,
            "trust": 5,
            "risk": -10
          }
        },
        {
          "id": "manual",
          "label": "Desactivar esa recomendación y volver a programación manual autorizada mientras se investiga",
          "next": "options",
          "delta": {
            "capacity": -8,
            "budget": -7,
            "trust": 3,
            "risk": -8
          }
        }
      ]
    },
    {
      "id": "economics",
      "title": "Los costos se trasladan entre actores: ahorrar combustible en rutas densas aumenta visitas fallidas en otras, y la subcontratación absorbe retrasos fuera de los reportes originales.",
      "choices": [
        {
          "id": "full-cost",
          "label": "Construir mapa económico de impactos directos, transferidos y diferidos por cada grupo, con estimaciones explícitas",
          "next": "options",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "budget",
          "label": "Separar reserva para reparación de servicio en zonas afectadas, sin afirmar que compensa el daño laboral",
          "next": "governance",
          "delta": {
            "budget": -13,
            "trust": 3,
            "evidence": 8,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "options",
      "title": "Se proponen alternativas para mitigar daños: restablecer franjas para comercios pequeños, equilibrar carga de turnos o conservar automatización solo donde se probó seguridad.",
      "choices": [
        {
          "id": "portfolio",
          "label": "Comparar medidas por severidad, reversibilidad, población afectada y capacidad de seguimiento",
          "next": "governance",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "trust": 5,
            "risk": -6
          }
        },
        {
          "id": "focus",
          "label": "Priorizar zonas con incidentes corroborados y documentar por qué otras medidas quedan pendientes",
          "next": "mitigation",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "governance",
      "title": "No hay autorización para usar métricas personales como sanción; Recursos Humanos exige escuchar a trabajadores y Finanzas pide saber quién financia compensaciones por servicio fallido.",
      "choices": [
        {
          "id": "owners",
          "label": "Asignar propietario de cada impacto y definir reglas de reclamación sin represalias ni atribución individual",
          "next": "mitigation",
          "delta": {
            "capacity": -9,
            "evidence": 13,
            "trust": 7,
            "risk": -7
          }
        },
        {
          "id": "escalate",
          "label": "Escalar la decisión presupuestaria, dejando congelados incentivos que comprometan seguridad",
          "next": "mitigation",
          "delta": {
            "capacity": -4,
            "budget": -3,
            "evidence": 7,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "mitigation",
      "title": "Tienes tres medidas de contención, todas compatibles con la prohibición de rutas inseguras: reequilibrar ventanas, habilitar capacidad auxiliar autorizada o limitar automatización mientras verificas efectos.",
      "choices": [
        {
          "id": "rebalance",
          "label": "Reequilibrar turnos y ventanas de entrega con consulta de afectados; encarece coordinación",
          "next": "shock",
          "delta": {
            "capacity": -13,
            "budget": -12,
            "trust": 7,
            "risk": -7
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
          "id": "capacity",
          "label": "Acordar reparto de capacidad adicional remunerada con contratos y verificación de descansos",
          "next": "shock",
          "delta": {
            "capacity": 5,
            "budget": -23,
            "trust": 5,
            "risk": -4
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "budget": -8,
                "evidence": 11
              }
            }
          ]
        },
        {
          "id": "limit",
          "label": "Mantener solo rutas demostradas como seguras y restablecer servicio manual en zonas afectadas",
          "next": "shock",
          "delta": {
            "capacity": -8,
            "budget": -9,
            "trust": -3,
            "risk": -9
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": -3,
                "evidence": 10
              }
            }
          ]
        }
      ]
    },
    {
      "id": "shock",
      "title": "Durante el seguimiento simulado, un proveedor informa costos de combustible no incluidos y un cambio de demanda favorece rutas densas. El supuesto ahorro original ya no representa todo el sistema.",
      "choices": [
        {
          "id": "update",
          "label": "Revisar distribución de beneficios y daños y comunicar cambios en los supuestos a todos los actores",
          "next": "review",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "trust": 5,
            "risk": -6
          }
        },
        {
          "id": "conditional",
          "label": "Mantener mitigaciones seguras, registrar supuestos cambiantes y pedir nuevo control independiente",
          "next": "review",
          "delta": {
            "capacity": 2,
            "evidence": 9,
            "trust": -3,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "review",
      "title": "La dirección solicita un resultado total. La reducción del tiempo medio sigue siendo descriptiva y convive con daños distintos; no hay evidencia suficiente para declarar que todos ganaron.",
      "choices": [
        {
          "id": "impact-ledger",
          "label": "Entregar registro de impactos por población, severidad, mitigación, responsables, voz afectada y daño residual",
          "next": "audit",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "trust": 6,
            "risk": -6
          }
        },
        {
          "id": "bounded",
          "label": "Presentar resultados por grupo con límites, medidas urgentes y nuevas fechas de revisión",
          "next": "audit",
          "delta": {
            "capacity": -4,
            "evidence": 9,
            "trust": 2,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "audit",
      "title": "El comité revisa impactos de primer y segundo orden, transferencias de costos y seguridad. Cualquier juicio sobre responsabilidad personal necesita procesos y evidencia externos a la simulación.",
      "choices": [
        {
          "id": "human-review",
          "label": "Cerrar con matriz de impactos trazables, hipótesis rivales y plan de revisión humana sobre medidas y consecuencias",
          "next": "accountable-end",
          "delta": {
            "capacity": -6,
            "evidence": 14,
            "trust": 5
          }
        },
        {
          "id": "ongoing-review",
          "label": "Continuar seguimiento con acciones restringidas y alertas sin declarar reparación o éxito completo",
          "next": "ongoing-end",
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
      "id": "accountable-end",
      "title": "Cierre de impactos identificados: costos y riesgos están documentados para revisión humana, sin afirmar reparación real ni calificar a trabajadores.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "ongoing-end",
      "title": "Cierre con impactos abiertos: persisten grupos afectados, nueva medición y medidas de contención verificables.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Metadatos restringidos a editor: nunca emitirlos en la vista activa. */
export const CHAPTER_16_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 16,
  "stageId": "consequences",
  "title": "Identificar impactos",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "operations_manager",
    "title": "Responsable de operaciones y evaluación de impacto",
    "competencyKeys": [
      "diagnosis",
      "data",
      "planning",
      "communication",
      "collaboration",
      "documentation"
    ]
  },
  "company": {
    "name": "Valle Norte Distribución",
    "sector": "Distribución y logística ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Cuatro almacenes y zonas dispersas",
      "Seguridad de descansos obligatoria",
      "Proveedores con tarifas distintas",
      "Prohibición de métricas laborales usadas como sanción",
      "Demanda cambiante y comparación no homogénea"
    ]
  },
  "context": "Tras automatizar rutas, una mejora promedio de entrega coexiste con impactos distribuidos desigualmente en trabajadores, comercios y proveedores.",
  "problem": "Reconocer impactos directos e indirectos, costos transferidos, daños por segmento, confusores y acciones de mitigación reversibles con protección de personas.",
  "actors": [
    {
      "name": "Sandra, responsable de Operaciones",
      "objective": "Conservar eficiencia de rutas",
      "constraint": "No controla riesgos de todos los turnos"
    },
    {
      "name": "Leo, representante de conductores",
      "objective": "Proteger descansos y voces laborales",
      "constraint": "Teme represalias por comentarios"
    },
    {
      "name": "Inés, representante de pequeños comercios",
      "objective": "Conservar horarios de recepción viables",
      "constraint": "No participa en promedios de grandes cuentas"
    },
    {
      "name": "Adrián, proveedor de transporte",
      "objective": "Cubrir costos variables",
      "constraint": "Los contratos no contemplan todas las nuevas rutas"
    },
    {
      "name": "Mara, responsable de seguridad",
      "objective": "Evitar incentivos de trabajo inseguro",
      "constraint": "Cualquier ruta que comprometa descansos debe bloquearse"
    }
  ],
  "information": {
    "knownAtStart": [
      "Mejoría promedio de entregas",
      "Más quejas y fallos en zonas dispersas",
      "Cambios de rutas automatizados"
    ],
    "uncertainAtStart": [
      "Impacto neto por grupo",
      "Influencia de cambio de denominadores",
      "Costo transferido a proveedores",
      "Cumplimiento real de descansos",
      "Beneficio sostenido tras cambios de demanda"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "after-launch",
      "primary": true,
      "competingInterests": "Promedio favorable y grupos afectados",
      "tradeoffs": "Señales, entrevistas o anuncio",
      "delayedRisk": "Triunfalismo genera daño reputacional"
    },
    {
      "nodeId": "signals",
      "primary": true,
      "competingInterests": "Indicadores y denominadores desiguales",
      "tradeoffs": "Segmentar o auditar captura",
      "delayedRisk": "Sesgo de casos reportados"
    },
    {
      "nodeId": "voices",
      "primary": false,
      "competingInterests": "Poder del diseñador y efectos en terceros",
      "tradeoffs": "Entrevistas protegidas o representación",
      "delayedRisk": "Riesgo de represalias"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Mensaje comercial frente a seguridad",
      "tradeoffs": "Rectificar o suspender publicidad",
      "delayedRisk": "Quejas reales emergen"
    },
    {
      "nodeId": "distribution",
      "primary": true,
      "competingInterests": "Beneficio agregado frente a inequidad local",
      "tradeoffs": "Mapa distributivo o umbrales por grupo",
      "delayedRisk": "El promedio oculta perjuicios"
    },
    {
      "nodeId": "measurement",
      "primary": true,
      "competingInterests": "Percepción, datos, tiempo y descansos",
      "tradeoffs": "Triangular o línea base",
      "delayedRisk": "No atribuir efecto causal único"
    },
    {
      "nodeId": "stakeholders",
      "primary": true,
      "competingInterests": "Costos cruzados e intereses dispares",
      "tradeoffs": "Consejo o contraste independiente",
      "delayedRisk": "Ausencia de voz de afectados"
    },
    {
      "nodeId": "safety",
      "primary": true,
      "competingInterests": "Optimización frente a descansos seguros",
      "tradeoffs": "Parar ruta o desactivar recomendación",
      "delayedRisk": "Ninguna opción acepta ruta insegura"
    },
    {
      "nodeId": "economics",
      "primary": true,
      "competingInterests": "Ahorros y costos transferidos",
      "tradeoffs": "Costeo total o presupuesto condicionado",
      "delayedRisk": "No confundir compensación y prevención"
    },
    {
      "nodeId": "options",
      "primary": true,
      "competingInterests": "Riesgo severo versus cobertura del remedio",
      "tradeoffs": "Portafolio o foco",
      "delayedRisk": "Quedan grupos sin atención"
    },
    {
      "nodeId": "governance",
      "primary": true,
      "competingInterests": "Responsabilidades, seguridad y costos",
      "tradeoffs": "Dueños o escalación",
      "delayedRisk": "Datos personales no son sanción"
    },
    {
      "nodeId": "mitigation",
      "primary": true,
      "competingInterests": "Seguridad, atención y presupuesto",
      "tradeoffs": "Equilibrio, capacidad o limitar automatización",
      "delayedRisk": "Efectos diferidos por actores"
    },
    {
      "nodeId": "shock",
      "primary": true,
      "competingInterests": "Proveedor y demanda cambian supuestos",
      "tradeoffs": "Actualizar o contener",
      "delayedRisk": "Ahorro original ya no equivale al real"
    },
    {
      "nodeId": "review",
      "primary": true,
      "competingInterests": "Síntesis global frente a heterogeneidad",
      "tradeoffs": "Registro o informe limitado",
      "delayedRisk": "No declarar que todos ganaron"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Impactos de segundo orden y revisión",
      "tradeoffs": "Matriz o seguimiento",
      "delayedRisk": "Sin reparaciones automáticas"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "accountable-end",
      "outcome": "Impactos de primer y segundo orden trazados con revisión humana",
      "review": "Verificar voz afectada, líneas base, contención y evidencia"
    },
    {
      "nodeId": "ongoing-end",
      "outcome": "Acciones restringidas y daños aún por analizar",
      "review": "Auditar próximos datos antes de afirmar reparación"
    }
  ],
  "humanReview": {
    "artifact": "Mapa distributivo de impactos: grupos, externalidades, costos, severidad, pruebas, mitigación, daños residuales y responsables",
    "questions": [
      "¿Por qué la mejoría promedio no describe a todos los grupos?",
      "¿Qué costos o riesgos se transfirieron a terceros?",
      "¿Qué decisión era obligatoria para no comprometer seguridad?",
      "¿Qué hallazgos modificarían las medidas de mitigación?"
    ],
    "limitations": "Caso ficticio: no determina legalmente daño o responsabilidad, no sanciona personas ni otorga competencias o certificaciones."
  }
};
