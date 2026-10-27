import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_21: Scenario = {
  "id": "detroid-ch21-review-exploration",
  "version": 1,
  "start": "review-request",
  "initial": {
    "trust": 49,
    "capacity": 60,
    "budget": 105,
    "risk": 26,
    "evidence": 21
  },
  "nodes": [
    {
      "id": "review-request",
      "title": "Umbral Cooperativa (servicios empresariales ficticios) revisa un programa voluntario de exploración de puestos. Tres participantes completaron casos de análisis, coordinación y formación con diferente ayuda, tiempos y exposición. Dirección quiere una conclusión única sobre 'mejor ajuste' por persona.",
      "choices": [
        {
          "id": "review-boundary",
          "label": "Acordar que el informe describe aprendizajes y límites, sin convertir ejercicios en rankings o decisiones de contratación",
          "next": "governance",
          "delta": {
            "capacity": -7,
            "evidence": 13,
            "trust": 5,
            "risk": -7
          }
        },
        {
          "id": "evidence-inventory",
          "label": "Revisar portafolios, procedencia, contexto, asistencia y diversidad de casos antes de recomendar próximos pasos",
          "next": "portfolio",
          "delta": {
            "capacity": -9,
            "evidence": 16,
            "risk": -6
          }
        },
        {
          "id": "rank-now",
          "label": "Ordenar personas por métricas de casos y preferencias declaradas para satisfacer la solicitud de Dirección",
          "next": "ranking",
          "delta": {
            "trust": 6,
            "capacity": 4,
            "risk": 12
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": -15,
                "evidence": -9,
                "risk": 13
              }
            }
          ]
        }
      ]
    },
    {
      "id": "governance",
      "title": "Personas confirma que no existe autorización para clasificar trabajadores ni compartir detalles individuales con jefaturas. Cada participante puede aceptar una revisión humana voluntaria y limitar quién ve su portafolio.",
      "choices": [
        {
          "id": "consent",
          "label": "Solicitar consentimiento granular, política de retención, propósito y derecho de rectificación antes de compartir evidencias",
          "next": "portfolio",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -8
          }
        },
        {
          "id": "aggregate",
          "label": "Preparar una síntesis agregada para Dirección sin identificar personas y mantener devoluciones privadas",
          "next": "representativeness",
          "delta": {
            "capacity": -5,
            "trust": 3,
            "evidence": 8,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "portfolio",
      "title": "El primer portafolio incluye informes elaborados en equipo; el segundo, un ejercicio repetido tras asistencia intensiva; el tercero, observación de una tarea nueva. Los documentos no son equivalentes.",
      "choices": [
        {
          "id": "provenance",
          "label": "Etiquetar cada evidencia con origen, ayuda, fecha, autoría, contexto y revisor para evitar atribuciones falsas",
          "next": "comparability",
          "delta": {
            "capacity": -10,
            "evidence": 17,
            "risk": -7
          }
        },
        {
          "id": "missing",
          "label": "Distinguir información ausente de desempeño insuficiente y solicitar nuevos casos comparables sólo con autorización",
          "next": "representativeness",
          "delta": {
            "capacity": -7,
            "evidence": 12,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "ranking",
      "title": "Una persona detecta que su ejercicio guiado fue comparado con uno independiente. Otra comunica que su portafolio contiene información del cliente y no autorizó difundirlo.",
      "choices": [
        {
          "id": "withdraw",
          "label": "Retirar clasificación, reconocer límites de uso y revisar consentimiento y procedencia de las evidencias",
          "next": "comparability",
          "delta": {
            "trust": -6,
            "evidence": 10,
            "risk": -8
          }
        },
        {
          "id": "limit-report",
          "label": "Suspender el reporte individual, elaborar un informe anónimo de aprendizajes y solicitar revisión de datos",
          "next": "bias-review",
          "delta": {
            "capacity": -7,
            "trust": -4,
            "evidence": 9,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "comparability",
      "title": "Los casos variaron en dificultad y una persona ya trabajaba en una de las tareas. Repetir la misma simulación mejora familiaridad, pero no equivale a transferencia a un problema nuevo.",
      "choices": [
        {
          "id": "criteria",
          "label": "Definir dimensiones separadas de autonomía, contexto, asistencia y transferencia para una revisión cualitativa",
          "next": "bias-review",
          "delta": {
            "capacity": -10,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "new-case",
          "label": "Planear casos nuevos equivalentes en esfuerzo con ajustes razonables y revisión humana independiente",
          "next": "representation",
          "delta": {
            "capacity": -8,
            "evidence": 11,
            "budget": -6,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "representativeness",
      "title": "Un participante sólo pudo asistir fuera de su horario laboral y otro utilizó apoyos de accesibilidad. No se puede traducir diferencias de tiempo o interfaz en menos competencia.",
      "choices": [
        {
          "id": "accommodations",
          "label": "Registrar las condiciones de evaluación, adaptar modalidad y asegurar que el análisis no castigue ajustes de accesibilidad",
          "next": "bias-review",
          "delta": {
            "capacity": -10,
            "trust": 6,
            "evidence": 15,
            "risk": -8
          }
        },
        {
          "id": "participation",
          "label": "Ofrecer una segunda oportunidad voluntaria de práctica con apoyos equivalentes, sin imponer gastos o tareas",
          "next": "mentor",
          "delta": {
            "capacity": -7,
            "budget": -7,
            "evidence": 11,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "bias-review",
      "title": "El patrocinador recuerda únicamente un resultado llamativo de analítica; otros materiales muestran colaboración y decisiones de negociación que no aparecen en el tablero cuantitativo.",
      "choices": [
        {
          "id": "multi-rater",
          "label": "Solicitar revisión humana de varios contextos con discrepancias explícitas y criterios redactados previamente",
          "next": "mentor",
          "delta": {
            "capacity": -10,
            "evidence": 16,
            "risk": -7
          }
        },
        {
          "id": "uncertainty",
          "label": "Reformular conclusiones como hipótesis de aprendizaje con evidencia a favor y en contra, no perfiles finales",
          "next": "preferences",
          "delta": {
            "capacity": -5,
            "evidence": 11,
            "trust": 3,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "representation",
      "title": "Los roles comparados tienen condiciones distintas: analítica requiere criterio sobre datos, coordinación maneja conflictos y formación revisa transferencia. Ningún ejercicio aislado abarca toda una ocupación.",
      "choices": [
        {
          "id": "role-specific",
          "label": "Relacionar cada muestra sólo con tareas relevantes del rol y registrar lo que no fue observado",
          "next": "mentor",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "cross-role",
          "label": "Identificar competencias transferibles entre roles sin equiparar todas las experiencias por una escala común",
          "next": "preferences",
          "delta": {
            "capacity": -6,
            "evidence": 10,
            "trust": 3,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "mentor",
      "title": "Las personas revisoras discrepan: una valora rapidez, otra trazabilidad y otra la reflexión. El desacuerdo debe quedar documentado en vez de esconderse tras una media.",
      "choices": [
        {
          "id": "calibrate",
          "label": "Contrastar ejemplos de criterios y pedir razones de desacuerdo, sin convertir opiniones en sentencia automática",
          "next": "preferences",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "trust": 5,
            "risk": -6
          }
        },
        {
          "id": "second-opinion",
          "label": "Conservar dos interpretaciones con límites claros y ofrecer segunda revisión voluntaria antes de recomendar práctica",
          "next": "options",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "preferences",
      "title": "Tras explorar casos nuevos, una participante cambia de interés hacia proyectos; otra prefiere quedarse en su puesto mientras aprende datos. La evolución de preferencias también es información válida.",
      "choices": [
        {
          "id": "agency",
          "label": "Preguntar por objetivos y restricciones elegidos por la propia persona, sin prescribir un ascenso como éxito universal",
          "next": "options",
          "delta": {
            "capacity": -8,
            "trust": 7,
            "evidence": 12,
            "risk": -6
          }
        },
        {
          "id": "hypothesis",
          "label": "Mantener alternativas de desarrollo sin comprometer cambios de puesto y definir un momento futuro de reflexión",
          "next": "plan",
          "delta": {
            "capacity": -4,
            "evidence": 8,
            "trust": 3,
            "risk": -1
          }
        }
      ]
    },
    {
      "id": "options",
      "title": "Puedes proponer trayectos de desarrollo: proyectos de práctica voluntaria, un caso nuevo de analítica o mentoría en formación. Deben existir alternativas de no cambiar de puesto.",
      "choices": [
        {
          "id": "sample",
          "label": "Ofrecer experimentos cortos y diferentes por rol con observación no punitiva y evidencia revisable",
          "next": "plan",
          "delta": {
            "capacity": -11,
            "budget": -10,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "coaching",
          "label": "Ofrecer acompañamiento voluntario por pares con revisión de resultados y respeto al horario disponible",
          "next": "communication",
          "delta": {
            "capacity": -8,
            "budget": -6,
            "trust": 6,
            "evidence": 10,
            "risk": -4
          }
        },
        {
          "id": "no-change",
          "label": "Reconocer la opción de permanecer en su posición y explorar habilidades gradualmente sin presión de promoción",
          "next": "communication",
          "delta": {
            "capacity": 4,
            "trust": 6,
            "evidence": 6,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "plan",
      "title": "La Dirección dispone de un presupuesto limitado. Financiar una nueva práctica de una persona no garantiza una vacante; no debe restar oportunidades injustamente a las otras.",
      "choices": [
        {
          "id": "fair",
          "label": "Definir criterios transparentes de acceso, tiempos y recursos, con opción de rechazar sin penalizaciones",
          "next": "communication",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "trust": 6,
            "risk": -7
          }
        },
        {
          "id": "small",
          "label": "Proponer una práctica limitada con lista de espera transparente y criterios de revisión futuros",
          "next": "setback",
          "delta": {
            "capacity": -5,
            "budget": -5,
            "evidence": 9,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "communication",
      "title": "Debes entregar comentarios útiles: evidencias vistas, limitaciones, fortalezas hipotéticas, próximos ejercicios y datos que no pueden compartirse con terceros.",
      "choices": [
        {
          "id": "specific",
          "label": "Redactar devoluciones individuales privadas que separen observación, interpretación y sugerencia consentida",
          "next": "setback",
          "delta": {
            "capacity": -9,
            "evidence": 16,
            "trust": 5,
            "risk": -7
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": 6,
                "evidence": 10
              }
            }
          ]
        },
        {
          "id": "high-level",
          "label": "Entregar resumen de rutas voluntarias y recomendaciones de práctica sin personalizar puntuaciones",
          "next": "setback",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "trust": 2,
            "risk": 2
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "evidence": 7,
                "capacity": -3
              }
            }
          ]
        }
      ]
    },
    {
      "id": "setback",
      "title": "Una persona retira su permiso para compartir evidencias y otra solicita corregir el contexto en una rúbrica preliminar. La revisión debe conservar registro de cambios sin mantener visibilidad indebida.",
      "choices": [
        {
          "id": "revoke",
          "label": "Respetar la revocación, revisar acceso a los materiales y registrar la rectificación dentro del alcance permitido",
          "next": "audit",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "trust": 5,
            "risk": -9
          }
        },
        {
          "id": "restrict",
          "label": "Detener la distribución del informe, conservar sólo lo mínimo autorizado y pedir revisión de los registros afectados",
          "next": "audit",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "trust": 1,
            "risk": -6
          }
        }
      ]
    },
    {
      "id": "audit",
      "title": "El comité de aprendizaje debe decidir si el proceso produjo mejores preguntas, nuevas evidencias y rutas voluntarias; ningún resultado de una persona puede exponerse como puntuación o recomendación automática.",
      "choices": [
        {
          "id": "reviewed",
          "label": "Cerrar con informe metodológico privado: límites, consentimiento, ayudas, alternativas y preguntas para evidencia nueva",
          "next": "review-end",
          "delta": {
            "capacity": -6,
            "evidence": 15,
            "trust": 6
          }
        },
        {
          "id": "provisional",
          "label": "Cerrar con oportunidades de práctica todavía por aprobar y conclusiones acotadas por falta de muestras",
          "next": "provisional-end",
          "delta": {
            "capacity": 4,
            "evidence": 9,
            "trust": -2,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "review-end",
      "title": "Cierre de exploración revisada: se documentó evidencia y voluntariedad; no se otorgó nivel profesional ni se tomó decisión laboral.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "provisional-end",
      "title": "Cierre de exploración condicionada: hacen falta tareas distintas, revisión humana y consentimiento vigente antes de afirmar transferibilidad.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Editor-only review: no rankings or human-resource decisions. */
export const CHAPTER_21_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 21,
  "stageId": "explore",
  "title": "Revisar la exploración",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "learning_development",
    "title": "Coordinador de desarrollo profesional y revisión de evidencias",
    "competencyKeys": [
      "documentation",
      "data",
      "communication",
      "collaboration",
      "diagnosis",
      "planning"
    ]
  },
  "company": {
    "name": "Umbral Cooperativa",
    "sector": "Servicios profesionales ficticios",
    "fictional": true,
    "operatingConstraints": [
      "Participación voluntaria no vinculada a empleo",
      "Consentimiento revocable y portafolios privados",
      "Pruebas no equivalentes en ayuda y dificultad",
      "Accesibilidad y turnos diferentes entre participantes"
    ]
  },
  "context": "Un programa voluntario de tres trayectorias quiere revisar portafolios de aprendizaje sin confundir ejercicios y preferencias con aptitud, méritos o selección.",
  "problem": "Reconciliar evidencias incomparables, proteger privacidad, revisar sesgos y devolver un plan de exploración consentido con acciones reversibles.",
  "actors": [
    {
      "name": "Isabel, coordinadora del programa",
      "objective": "Cerrar seguimiento con valor formativo",
      "constraint": "No tiene autoridad para decidir ascensos"
    },
    {
      "name": "Rafael, patrocinador directivo",
      "objective": "Ver un resumen fácil de interpretar",
      "constraint": "Pide ordenamiento individual sin autorización"
    },
    {
      "name": "Noelia, participante",
      "objective": "Elegir proyectos o continuar su puesto",
      "constraint": "Portafolio contiene trabajo colaborativo"
    },
    {
      "name": "Tomás, mentor de proyectos",
      "objective": "Observar decisiones nuevas y autónomas",
      "constraint": "Sólo conoce algunos casos"
    },
    {
      "name": "Celia, responsable de privacidad",
      "objective": "Respetar consentimiento y retirada",
      "constraint": "Prohíbe difundir puntuaciones individuales"
    },
    {
      "name": "Dina, accesibilidad",
      "objective": "Garantizar opciones de participación equivalentes",
      "constraint": "No se puede penalizar apoyos o horarios"
    }
  ],
  "information": {
    "knownAtStart": [
      "Tres portafolios no homogéneos",
      "Una solicitud de ranking profesional",
      "Formación voluntaria"
    ],
    "uncertainAtStart": [
      "Contribución independiente",
      "Comparabilidad de situaciones",
      "Acuerdo para compartir información",
      "Relevancia real de casos por rol",
      "Preferencias tras una práctica nueva"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "review-request",
      "primary": true,
      "competingInterests": "Pedir ranking sin evidencia comparable",
      "tradeoffs": "Límites o clasificación inmediata",
      "delayedRisk": "Daño por clasificación prematura"
    },
    {
      "nodeId": "governance",
      "primary": false,
      "competingInterests": "Propósito del uso de datos y permiso",
      "tradeoffs": "Consentimiento o reporte agregado",
      "delayedRisk": "Distribución no autorizada"
    },
    {
      "nodeId": "portfolio",
      "primary": true,
      "competingInterests": "Autonomía y procedencia de ejemplos",
      "tradeoffs": "Etiquetar o planear evidencia",
      "delayedRisk": "No atribuir trabajo ajeno"
    },
    {
      "nodeId": "ranking",
      "primary": true,
      "competingInterests": "Afirmaciones sin consentimiento",
      "tradeoffs": "Retirar o limitar",
      "delayedRisk": "Confianza y privacidad diferidas"
    },
    {
      "nodeId": "comparability",
      "primary": false,
      "competingInterests": "Repetición guiada frente a caso nuevo",
      "tradeoffs": "Criterios o nueva prueba",
      "delayedRisk": "Familiaridad no es transferencia"
    },
    {
      "nodeId": "representativeness",
      "primary": true,
      "competingInterests": "Acceso desigual a práctica y accesibilidad",
      "tradeoffs": "Ajustes o segunda oportunidad",
      "delayedRisk": "No castigar apoyos"
    },
    {
      "nodeId": "bias-review",
      "primary": true,
      "competingInterests": "Resultados llamativos frente a criterios múltiples",
      "tradeoffs": "Varios revisores o incertidumbre",
      "delayedRisk": "Sesgo de confirmación"
    },
    {
      "nodeId": "representation",
      "primary": false,
      "competingInterests": "Responsabilidades distintas por función",
      "tradeoffs": "Tarea específica o puente",
      "delayedRisk": "Escalas genéricas desinforman"
    },
    {
      "nodeId": "mentor",
      "primary": true,
      "competingInterests": "Revisores con criterios contrapuestos",
      "tradeoffs": "Calibrar o solicitar segunda opinión",
      "delayedRisk": "Disenso no es fallo automático"
    },
    {
      "nodeId": "preferences",
      "primary": true,
      "competingInterests": "Autonomía y cambios de interés",
      "tradeoffs": "Agencia o hipótesis revisable",
      "delayedRisk": "Ascenso no es objetivo universal"
    },
    {
      "nodeId": "options",
      "primary": true,
      "competingInterests": "Práctica nueva, mentoría o no cambio",
      "tradeoffs": "Experimentos, acompañamiento o elección",
      "delayedRisk": "Sin imposición de rutas"
    },
    {
      "nodeId": "plan",
      "primary": false,
      "competingInterests": "Presupuesto y acceso justo",
      "tradeoffs": "Criterios o piloto limitado",
      "delayedRisk": "Sesgo en selección de práctica"
    },
    {
      "nodeId": "communication",
      "primary": true,
      "competingInterests": "Información precisa y privacidad",
      "tradeoffs": "Devolución privada o resumen",
      "delayedRisk": "Feedback no equivale a certificado"
    },
    {
      "nodeId": "setback",
      "primary": true,
      "competingInterests": "Revocación de consentimiento",
      "tradeoffs": "Revisar acceso o restringir",
      "delayedRisk": "No conservar exposición indebida"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Resultados metodológicos del programa",
      "tradeoffs": "Revisión o resultados provisionales",
      "delayedRisk": "No ranking automático"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "review-end",
      "outcome": "Informe privado sobre evidencias, agencia y sesgos",
      "review": "Comprobar ayuda, consentimiento, variación de casos y revisión humana"
    },
    {
      "nodeId": "provisional-end",
      "outcome": "Resultados metodológicos aún incompletos",
      "review": "Solicitar observación adicional y permiso renovado"
    }
  ],
  "humanReview": {
    "artifact": "Informe metodológico por persona con evidencias autorizadas, procedencia, comparabilidad, apoyos, revisión y alternativas voluntarias",
    "questions": [
      "¿Qué desigualdad de evaluación detectaste y cómo la corregirías?",
      "¿Cuándo una mejora por práctica repetida no demuestra transferencia?",
      "¿Qué consecuencias tiene retirar consentimiento después del ejercicio?",
      "¿Por qué permanecer en el puesto también puede ser una decisión válida?"
    ],
    "limitations": "No clasifica trabajadores, no predice contratación ni promoción, no establece niveles ni acredita competencias automáticamente."
  }
};
