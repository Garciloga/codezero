import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_19: Scenario = {
  "id": "detroid-ch19-interests-evidence",
  "version": 1,
  "start": "reflection",
  "initial": {
    "trust": 48,
    "capacity": 64,
    "budget": 102,
    "risk": 28,
    "evidence": 17
  },
  "nodes": [
    {
      "id": "reflection",
      "title": "Horizonte Servicios (organización ficticia) abre un programa interno de desarrollo profesional, no de selección de personal. Una persona que coordina atención a clientes desea explorar tres funciones: analista de operaciones, líder de proyectos y especialista de aprendizaje. Sus intereses son claros, pero la evidencia de capacidades es desigual.",
      "choices": [
        {
          "id": "portfolio",
          "label": "Inventariar entregables observables con fechas, contexto, ayuda recibida y resultados, sin confundir satisfacción con competencia",
          "next": "portfolio",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "risk": -6
          }
        },
        {
          "id": "roles",
          "label": "Conversar con profesionales de las tres áreas para comprender tareas y restricciones reales antes de decidir una ruta",
          "next": "role-mapping",
          "delta": {
            "capacity": -7,
            "trust": 5,
            "evidence": 9
          }
        },
        {
          "id": "self-rating",
          "label": "Elegir de inmediato el puesto con mayor afinidad declarada y atribuirse dominio avanzado sin contrastar evidencias",
          "next": "premature",
          "delta": {
            "trust": 6,
            "risk": 11,
            "capacity": 3
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "trust": -12,
                "risk": 10,
                "evidence": -5
              }
            }
          ]
        }
      ]
    },
    {
      "id": "portfolio",
      "title": "La persona presenta reportes semanales y una mejora de tiempos de respuesta, pero los datos cambiaron de denominador y el informe fue elaborado en equipo. Hay poco registro de decisiones independientes.",
      "choices": [
        {
          "id": "provenance",
          "label": "Anotar contribución real, asistencia, fuentes y límites de cada ejemplo, preservando la autoría compartida",
          "next": "evidence-audit",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "strengths",
          "label": "Identificar patrones de intereses demostrables y formular preguntas sobre las capacidades aún no observadas",
          "next": "interviews",
          "delta": {
            "capacity": -6,
            "evidence": 9,
            "trust": 3,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "role-mapping",
      "title": "El analista requiere validación de datos; proyectos exige negociar alcance y gestionar dependencias; aprendizaje requiere diseñar evidencias y medir transferencia. Ningún puesto es un título genérico sin tareas observables.",
      "choices": [
        {
          "id": "compare-tasks",
          "label": "Comparar responsabilidades, condiciones de trabajo y ejemplos de decisiones entre las tres trayectorias",
          "next": "interviews",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "risk": -5
          }
        },
        {
          "id": "mentor",
          "label": "Solicitar una conversación con referentes de los tres roles, registrando sus sesgos y ejemplos no equivalentes",
          "next": "evidence-audit",
          "delta": {
            "capacity": -6,
            "trust": 6,
            "evidence": 8,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "premature",
      "title": "La persona presenta el autodiagnóstico como acreditación ante su equipo. Su supervisora recuerda que una opinión no es una rúbrica validada ni prueba de autonomía en tareas nuevas.",
      "choices": [
        {
          "id": "correct",
          "label": "Reformular la afirmación como interés y nivel de confianza personal, solicitando revisión de evidencias antes de decidir",
          "next": "evidence-audit",
          "delta": {
            "trust": -5,
            "evidence": 10,
            "risk": -7
          }
        },
        {
          "id": "limited",
          "label": "Conservar la preferencia inicial como hipótesis y proponer un caso de práctica supervisado, sin alegar nivel profesional",
          "next": "interviews",
          "delta": {
            "capacity": -5,
            "evidence": 7,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "evidence-audit",
      "title": "Un registro demuestra coordinación, otro tiene análisis incompleto y una capacitación fue diseñada por otra persona. El dossier no permite atribuir a un individuo resultados que realizó el equipo.",
      "choices": [
        {
          "id": "label",
          "label": "Clasificar evidencias por observada, asistida, declarada, contradictoria o faltante, con fecha y revisor",
          "next": "gap-map",
          "delta": {
            "capacity": -9,
            "evidence": 16,
            "risk": -8
          }
        },
        {
          "id": "contrast",
          "label": "Pedir revisión humana de dos entregables y una muestra de casos nuevos antes de extraer conclusiones",
          "next": "task-sample",
          "delta": {
            "capacity": -8,
            "evidence": 12,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "interviews",
      "title": "Un analista aprecia trabajo repetitivo cuidadoso, una líder de proyectos gestiona conflictos y una formadora evalúa transferencia. La persona siente interés por las tres áreas pero aún desconoce cómo actuaría bajo presión.",
      "choices": [
        {
          "id": "tradeoffs",
          "label": "Relacionar preferencias con tareas menos atractivas de cada rol, sin decidir por prestigio o salario imaginado",
          "next": "gap-map",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "trust": 4,
            "risk": -5
          }
        },
        {
          "id": "shadow",
          "label": "Elegir observación autorizada de tareas reales y construir preguntas sobre decisiones difíciles, sin solicitar datos sensibles de terceros",
          "next": "task-sample",
          "delta": {
            "capacity": -6,
            "evidence": 11,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "gap-map",
      "title": "El mapa de competencias distingue comunicación, datos, diagnóstico, planificación y colaboración. Las coincidencias de interés no aseguran habilidad; algunas muestras son viejas o se realizaron con asistencia.",
      "choices": [
        {
          "id": "priority",
          "label": "Priorizar dos brechas formativas por criticidad de tarea y accesibilidad de evidencia nueva",
          "next": "task-sample",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "wide",
          "label": "Proponer un plan exploratorio para las tres rutas con cargas realistas y revisión mensual de preferencias",
          "next": "mentor-review",
          "delta": {
            "capacity": -6,
            "evidence": 9,
            "trust": 3,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "task-sample",
      "title": "Hay tres microcasos simulados para practicar sin acceso a datos reales: depurar un KPI ambiguo, negociar un cronograma y evaluar un curso. Elegir uno no certificará capacidad ni encasillará a la persona.",
      "choices": [
        {
          "id": "analytics",
          "label": "Explorar análisis de cohortes con definición de KPI, contraejemplos y reporte honesto de límites",
          "next": "practice",
          "delta": {
            "capacity": -10,
            "evidence": 13,
            "risk": -4
          }
        },
        {
          "id": "project",
          "label": "Explorar coordinación de un plan con dependencias, actores y condiciones de reversión",
          "next": "practice",
          "delta": {
            "capacity": -9,
            "evidence": 12,
            "trust": 3,
            "risk": -4
          }
        },
        {
          "id": "learning",
          "label": "Explorar evaluación de transferencia con tareas nuevas y revisión humana, no puntuación de satisfacción",
          "next": "practice",
          "delta": {
            "capacity": -9,
            "evidence": 12,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "mentor-review",
      "title": "La supervisora ofrece observar una tarea nueva, pero solo con consentimiento y sin registrar información privada. El objetivo es apoyar una ruta de aprendizaje, no aplicar una decisión de contratación.",
      "choices": [
        {
          "id": "criteria",
          "label": "Definir una rúbrica de observación futura y criterios de participación libre, con límites para las conclusiones",
          "next": "practice",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -7
          }
        },
        {
          "id": "questions",
          "label": "Preparar preguntas para mentoría sobre hábitos y decisiones que aún no están documentados",
          "next": "support",
          "delta": {
            "capacity": -5,
            "evidence": 8,
            "trust": 4,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "practice",
      "title": "El ejercicio detecta una fortaleza de comunicación, una decisión cuestionable sobre evidencia y dependencia de ayuda. El resultado sintético no autoriza asignar nivel o recomendar un puesto automáticamente.",
      "choices": [
        {
          "id": "reflect",
          "label": "Registrar qué hizo de forma independiente, qué asistencia necesitó y qué dato contradice su autoevaluación",
          "next": "support",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "trust": 4,
            "risk": -6
          }
        },
        {
          "id": "repeat",
          "label": "Repetir con guías de aprendizaje, aclarando que completar el mismo caso no demuestra transferencia a uno nuevo",
          "next": "options",
          "delta": {
            "capacity": -5,
            "evidence": 7,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "support",
      "title": "Hay un presupuesto pequeño de formación y capacidad para una observación voluntaria por mes. No se ha aprobado una evaluación de puesto ni una nueva responsabilidad.",
      "choices": [
        {
          "id": "learning-path",
          "label": "Diseñar práctica progresiva con retroalimentación humana, indicadores de autonomía y casos diferentes",
          "next": "options",
          "delta": {
            "capacity": -9,
            "budget": -9,
            "evidence": 12,
            "risk": -6
          }
        },
        {
          "id": "peer",
          "label": "Proponer aprendizaje entre pares y preguntas de seguimiento, respetando confidencialidad y carga laboral",
          "next": "governance",
          "delta": {
            "capacity": -6,
            "trust": 6,
            "evidence": 8,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "options",
      "title": "Debes proponer una ruta exploratoria: profundizar en analítica, probar coordinación de proyectos o diseñar una experiencia de aprendizaje. Las tres ofrecen descubrimiento, no equivalencia con una credencial.",
      "choices": [
        {
          "id": "data-route",
          "label": "Organizar ejercicios de medición, denominadores y contraste con revisión independiente",
          "next": "challenge",
          "delta": {
            "budget": -8,
            "capacity": -10,
            "evidence": 13,
            "risk": -5
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "evidence": 11,
                "trust": 3
              }
            }
          ]
        },
        {
          "id": "project-route",
          "label": "Organizar práctica de negociación y dependencias con casos nuevos y mentoría humana",
          "next": "challenge",
          "delta": {
            "budget": -10,
            "capacity": -9,
            "evidence": 10,
            "trust": 4,
            "risk": -4
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "evidence": 9,
                "capacity": -3
              }
            }
          ]
        },
        {
          "id": "learning-route",
          "label": "Organizar diseño de microlecciones y validación de transferencia con revisión de participantes autorizada",
          "next": "challenge",
          "delta": {
            "budget": -9,
            "capacity": -11,
            "evidence": 12,
            "risk": -4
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
        }
      ]
    },
    {
      "id": "governance",
      "title": "La persona solicita que sus resultados se muestren a toda la organización como perfil validado. Privacidad y Formación indican que la divulgación y evaluación formal requieren permisos específicos.",
      "choices": [
        {
          "id": "private",
          "label": "Mantener la exploración privada y preparar una síntesis voluntaria con solo evidencias autorizadas y verificables",
          "next": "challenge",
          "delta": {
            "trust": 5,
            "evidence": 10,
            "risk": -8
          }
        },
        {
          "id": "consent",
          "label": "Solicitar criterios de participación y revisión humana antes de compartir un portafolio reducido",
          "next": "challenge",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "risk": -6
          }
        }
      ]
    },
    {
      "id": "challenge",
      "title": "Un caso nuevo de práctica combina métricas, negociación y capacitación; la persona descubre que necesita cooperación de otras funciones. Un tutor advierte que un único escenario puede favorecer aprendizajes recientes.",
      "choices": [
        {
          "id": "triangulate",
          "label": "Registrar cómo cambió su interés y qué habilidades faltan por observar en un contexto distinto",
          "next": "review",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "trust": 4,
            "risk": -6
          }
        },
        {
          "id": "humility",
          "label": "Mantener preferencia provisional y fijar una experiencia diversa de bajo riesgo para el siguiente ciclo",
          "next": "review",
          "delta": {
            "capacity": 2,
            "evidence": 8,
            "risk": 1
          }
        }
      ]
    },
    {
      "id": "review",
      "title": "El comité de desarrollo solicita un resumen sin ranking: intereses, experiencia documentada, brechas, ayuda requerida, consentimiento y pasos posibles. El ejercicio no habilita un cambio de puesto.",
      "choices": [
        {
          "id": "passport",
          "label": "Crear borrador de portafolio de aprendizaje con procedencia y revisión pendiente, sin acreditar nivel ni puesto",
          "next": "exploration-end",
          "delta": {
            "capacity": -7,
            "evidence": 15,
            "trust": 5
          }
        },
        {
          "id": "next-step",
          "label": "Recomendar una exploración gradual con límites explícitos, mentoría y nueva evidencia antes de cualquier decisión profesional",
          "next": "provisional-end",
          "delta": {
            "capacity": 4,
            "evidence": 8,
            "trust": 2,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "exploration-end",
      "title": "Cierre de exploración trazable: los intereses y ejemplos orientan aprendizaje; la valoración de capacidades requiere evidencias diversas y revisión humana.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "provisional-end",
      "title": "Cierre exploratorio reversible: no se asigna puesto, competencia, recomendación laboral ni certificación automática.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Dossier privado para revisión editorial y humana; no es un expediente laboral. */
export const CHAPTER_19_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 19,
  "stageId": "explore",
  "title": "Intereses y evidencia",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "individual_professional",
    "title": "Profesional en exploración de puestos internos",
    "competencyKeys": [
      "communication",
      "diagnosis",
      "data",
      "planning",
      "documentation",
      "collaboration"
    ]
  },
  "company": {
    "name": "Horizonte Servicios",
    "sector": "Servicios empresariales ficticios",
    "fictional": true,
    "operatingConstraints": [
      "Exploración de desarrollo interno, no reclutamiento",
      "Mentoría limitada y consentida",
      "Evidencias asistidas no se atribuyen por completo",
      "No se otorgan puestos ni niveles automáticos"
    ]
  },
  "context": "Una persona desea explorar tres posiciones profesionales mediante portafolio, entrevistas y casos simulados, pero no tiene evidencias equivalentes para compararlas.",
  "problem": "Convertir intereses personales en hipótesis de desarrollo contrastadas con evidencias observables, procedencia y necesidades de práctica, sin clasificar ni contratar personas.",
  "actors": [
    {
      "name": "Alicia, participante",
      "objective": "Comprender preferencias y desarrollo profesional",
      "constraint": "Experiencia inicial mayoritariamente colaborativa"
    },
    {
      "name": "Víctor, responsable de aprendizaje",
      "objective": "Diseñar rutas voluntarias y transferibles",
      "constraint": "Tiempo de mentoría mensual limitado"
    },
    {
      "name": "Marta, analista de operaciones",
      "objective": "Explicar trabajo de métricas y datos",
      "constraint": "Evita revelar información de clientes"
    },
    {
      "name": "Bruno, líder de proyectos",
      "objective": "Mostrar negociación y dependencias reales",
      "constraint": "Sus casos no son representativos de todas las empresas"
    },
    {
      "name": "Luz, diseñadora de formación",
      "objective": "Evaluar aprendizaje con casos nuevos",
      "constraint": "La satisfacción de usuarios no es transferencia"
    }
  ],
  "information": {
    "knownAtStart": [
      "Interés en tres puestos",
      "Portafolio colaborativo de atención al cliente",
      "Acceso a mentoría de desarrollo"
    ],
    "uncertainAtStart": [
      "Contribución independiente a resultados",
      "Transferencia a tareas nuevas",
      "Preferencias bajo carga real",
      "Competencias demostradas sin asistencia",
      "Consentimiento para compartir el portafolio"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "reflection",
      "primary": true,
      "competingInterests": "Afinidades personales y evidencias incompletas",
      "tradeoffs": "Portafolio, roles o autoafirmación",
      "delayedRisk": "Interés no constituye acreditación"
    },
    {
      "nodeId": "portfolio",
      "primary": true,
      "competingInterests": "Trabajo de equipo frente a contribución individual",
      "tradeoffs": "Procedencia o patrones",
      "delayedRisk": "Denominadores cambiaron"
    },
    {
      "nodeId": "role-mapping",
      "primary": true,
      "competingInterests": "Responsabilidades distintas por posición",
      "tradeoffs": "Tareas o mentoría",
      "delayedRisk": "Evitar títulos genéricos"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Autoevaluación frente a evidencia revisada",
      "tradeoffs": "Rectificar o practicar",
      "delayedRisk": "No conferir niveles"
    },
    {
      "nodeId": "evidence-audit",
      "primary": true,
      "competingInterests": "Documentos asistidos y atribución correcta",
      "tradeoffs": "Etiquetar o revisión",
      "delayedRisk": "Procedencia incompleta"
    },
    {
      "nodeId": "interviews",
      "primary": true,
      "competingInterests": "Interés y realidad cotidiana de roles",
      "tradeoffs": "Contrastar u observar",
      "delayedRisk": "Prestigio no mide ajuste"
    },
    {
      "nodeId": "gap-map",
      "primary": true,
      "competingInterests": "Mapa de habilidades con evidencia desigual",
      "tradeoffs": "Priorizar brechas o explorar",
      "delayedRisk": "No sumar métricas de juego como aptitud"
    },
    {
      "nodeId": "task-sample",
      "primary": true,
      "competingInterests": "Tres tareas reales simuladas",
      "tradeoffs": "Analítica, proyectos o aprendizaje",
      "delayedRisk": "Elección no es selección laboral"
    },
    {
      "nodeId": "mentor-review",
      "primary": true,
      "competingInterests": "Autonomía y consentimiento",
      "tradeoffs": "Rúbrica o preguntas",
      "delayedRisk": "Privacidad del participante"
    },
    {
      "nodeId": "practice",
      "primary": true,
      "competingInterests": "Señales de fortaleza y necesidad de ayuda",
      "tradeoffs": "Reflexión o práctica guiada",
      "delayedRisk": "Memoria no es transferencia"
    },
    {
      "nodeId": "support",
      "primary": true,
      "competingInterests": "Capacidad de acompañamiento y gastos",
      "tradeoffs": "Ruta progresiva o pares",
      "delayedRisk": "No imponer cargas"
    },
    {
      "nodeId": "options",
      "primary": true,
      "competingInterests": "Tres trayectorias sin ranking absoluto",
      "tradeoffs": "Elegir práctica por preferencia",
      "delayedRisk": "Retroalimentación diferida"
    },
    {
      "nodeId": "governance",
      "primary": true,
      "competingInterests": "Privacidad y exposición del portafolio",
      "tradeoffs": "Privado o consentimiento",
      "delayedRisk": "No publicar niveles no aprobados"
    },
    {
      "nodeId": "challenge",
      "primary": true,
      "competingInterests": "Caso nuevo y cambio de preferencias",
      "tradeoffs": "Triangular o mantener hipótesis",
      "delayedRisk": "Necesidad de contexto independiente"
    },
    {
      "nodeId": "review",
      "primary": true,
      "competingInterests": "Intereses, experiencia y futuro",
      "tradeoffs": "Portafolio provisional o nuevos pasos",
      "delayedRisk": "Sin cambio de puesto ni certificado"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "exploration-end",
      "outcome": "Portafolio con procedencia y límites de inferencia",
      "review": "Solicitar revisión humana y nuevos casos por competencia"
    },
    {
      "nodeId": "provisional-end",
      "outcome": "Ruta voluntaria sin atribución de nivel ni puesto",
      "review": "Verificar interés y evidencias futuras antes de decidir formación adicional"
    }
  ],
  "humanReview": {
    "artifact": "Portafolio exploratorio: intereses, evidencias con procedencia, asistencia, brechas, reflexión, consentimiento y casos futuros",
    "questions": [
      "¿Qué ejemplo fue trabajo individual y cuál fue colectivo?",
      "¿Qué tarea nueva pondría a prueba tu interés por el puesto?",
      "¿Qué evidencia contradice una autoevaluación optimista?",
      "¿Cómo compartirías el portafolio sin exponer datos no autorizados?"
    ],
    "limitations": "El módulo no realiza atracción de talento ni asigna puestos o empleo; tampoco valida niveles profesionales ni certificaciones automáticamente."
  }
};
