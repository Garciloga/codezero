import type {Scenario} from '../engine.ts';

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
