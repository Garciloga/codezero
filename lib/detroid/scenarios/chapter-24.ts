import type {Scenario} from '../engine.ts';

export const CHAPTER_24: Scenario = {
  "id": "detroid-ch24-development-plan",
  "version": 1,
  "start": "planning-request",
  "initial": {
    "trust": 52,
    "capacity": 60,
    "budget": 112,
    "risk": 24,
    "evidence": 20
  },
  "nodes": [
    {
      "id": "planning-request",
      "title": "Brújula Empresas (organización ficticia) ofrece a una profesional un cierre voluntario de su itinerario Detroid. Sus prácticas sintéticas sugieren interés por análisis de datos y coordinación de proyectos, pero fueron hechas con diferentes niveles de ayuda y no equivalen a experiencia laboral certificada.",
      "choices": [
        {
          "id": "baseline",
          "label": "Revisar evidencias por tarea, asistencia, fecha, contexto y límites antes de proponer objetivos de aprendizaje",
          "next": "evidence-review",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "agency",
          "label": "Preguntar a la participante por intereses, tiempo disponible, restricciones y posibilidad de permanecer en su rol actual",
          "next": "preferences",
          "delta": {
            "capacity": -7,
            "trust": 6,
            "evidence": 9
          }
        },
        {
          "id": "auto-level",
          "label": "Asignar un nivel avanzado y recomendar promoción inmediata usando puntuaciones de recursos de la simulación",
          "next": "premature",
          "delta": {
            "trust": 7,
            "risk": 11,
            "capacity": 3
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "trust": -15,
                "evidence": -9,
                "risk": 12
              }
            }
          ]
        }
      ]
    },
    {
      "id": "evidence-review",
      "title": "Un reporte de analítica tuvo revisión intensiva de un mentor; una negociación simulada fue independiente pero ocurrió en un caso familiar. Hay evidencias de colaboración, no de dominio generalizado de ambos puestos.",
      "choices": [
        {
          "id": "trace",
          "label": "Clasificar muestras como observadas, guiadas, autoafirmadas o insuficientes y registrar qué otra tarea las pondría a prueba",
          "next": "preferences",
          "delta": {
            "capacity": -9,
            "evidence": 16,
            "risk": -7
          }
        },
        {
          "id": "triangulate",
          "label": "Proponer observación voluntaria de un caso nuevo con fuentes diferentes, sin usar datos de clientes reales",
          "next": "constraints",
          "delta": {
            "capacity": -8,
            "evidence": 12,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "preferences",
      "title": "La participante disfruta investigar datos pero prefiere tiempo de concentración y no desea aceptar viajes frecuentes. También quiere mejorar comunicación de decisiones, independientemente de cambiar de puesto.",
      "choices": [
        {
          "id": "interests",
          "label": "Redactar objetivos elegidos por la persona vinculados a tareas y condiciones de trabajo reales",
          "next": "constraints",
          "delta": {
            "capacity": -8,
            "trust": 7,
            "evidence": 12,
            "risk": -6
          }
        },
        {
          "id": "explore",
          "label": "Contrastar expectativas sobre ambos roles mediante una entrevista voluntaria y un ejercicio breve diferente",
          "next": "support",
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
      "id": "premature",
      "title": "Su supervisora recibe la recomendación de promoción y pregunta qué pruebas independientes la sustentan. La participante afirma que no autorizó compartir una clasificación y que las métricas eran del caso ficticio.",
      "choices": [
        {
          "id": "retract",
          "label": "Retirar clasificación, avisar a la participante y reconstruir un plan voluntario con límites de evidencias y privacidad",
          "next": "constraints",
          "delta": {
            "trust": -8,
            "evidence": 10,
            "risk": -7
          }
        },
        {
          "id": "private",
          "label": "Restringir el informe al entorno autorizado y ofrecer una revisión nueva antes de cualquier conversación de carrera",
          "next": "support",
          "delta": {
            "capacity": -6,
            "trust": -3,
            "evidence": 7,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "constraints",
      "title": "La participante dispone de cuatro horas semanales de aprendizaje durante doce semanas. Dos turnos al mes son intensos; un mentor solo puede revisar entregables una vez por mes. No hay vacante garantizada ni certificación automática.",
      "choices": [
        {
          "id": "capacity",
          "label": "Diseñar un plan de 30/60/90 días con carga real, descansos y una tarea de aplicación por periodo",
          "next": "baseline",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "minimum",
          "label": "Seleccionar dos objetivos pequeños con pruebas independientes y criterios de suspensión si el horario deja de ser viable",
          "next": "priorities",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "trust": 3,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "support",
      "title": "Una colega puede revisar un entregable, pero su comentario no equivale a aprobación organizacional. La persona quiere controlar quién conoce sus avances y poder detener el programa.",
      "choices": [
        {
          "id": "consent",
          "label": "Acordar consentimiento para mentoría, duración de conservación, uso de material sintético y posibilidad de rectificación",
          "next": "baseline",
          "delta": {
            "capacity": -8,
            "trust": 6,
            "evidence": 13,
            "risk": -8
          }
        },
        {
          "id": "peer",
          "label": "Incorporar apoyo entre pares opcional y retroalimentación privada, sin copiar información de otros colaboradores",
          "next": "priorities",
          "delta": {
            "capacity": -5,
            "trust": 4,
            "evidence": 8,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "baseline",
      "title": "Antes de escoger cursos, se definen dos tareas observables: interpretar un KPI confuso y negociar dependencias con evidencias. Todavía no hay resultados de un caso nuevo sin ayuda.",
      "choices": [
        {
          "id": "outcome-first",
          "label": "Definir criterios verificables por tarea, nivel de ayuda y condiciones de contexto en lugar de horas de contenido vistas",
          "next": "priorities",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "learning-menu",
          "label": "Elegir materiales opcionales con evaluación independiente posterior, evitando considerar asistencia como desempeño",
          "next": "design",
          "delta": {
            "capacity": -6,
            "evidence": 9,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "priorities",
      "title": "Los intereses son numerosos, pero el horario solo permite una tarea principal cada treinta días. Los dos roles comparten documentación, datos y comunicación; las brechas reales siguen parcialmente desconocidas.",
      "choices": [
        {
          "id": "sequencing",
          "label": "Priorizar una habilidad de análisis y otra de colaboración con objetivos observables, distinguiendo transferencia y gusto",
          "next": "design",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "single-skill",
          "label": "Enfocar el primer periodo en interpretación de datos y reservar reevaluación de intereses para el segundo",
          "next": "reviewer",
          "delta": {
            "capacity": -5,
            "evidence": 8,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "design",
      "title": "El programa necesita alternar instrucción breve, práctica guiada, práctica sin ayuda y un problema distinto. Repetir el mismo caso como prueba final solo demostraría familiaridad.",
      "choices": [
        {
          "id": "spiral",
          "label": "Diseñar progresión con un caso nuevo, retroalimentación y revisión posterior en una tarea no vista",
          "next": "reviewer",
          "delta": {
            "capacity": -9,
            "budget": -8,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "micro",
          "label": "Dividir la práctica en unidades semanales sin aumentar carga, con registro de ayudas y dudas",
          "next": "measurement",
          "delta": {
            "capacity": -6,
            "evidence": 10,
            "trust": 3,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "reviewer",
      "title": "El mentor sabe evaluar análisis, pero no tiene experiencia de contratación ni debería determinar promociones. La revisión de coordinación requiere observador distinto y criterios comparables.",
      "choices": [
        {
          "id": "rubric",
          "label": "Solicitar rúbricas por tarea con evidencia y revisión humana separada, incluyendo desacuerdos y límites",
          "next": "measurement",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -7
          }
        },
        {
          "id": "self-check",
          "label": "Combinar autoevaluación reflexiva y revisión futura consentida, sin presentar una cifra única de competencias",
          "next": "resources",
          "delta": {
            "capacity": -5,
            "evidence": 8,
            "trust": 3,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "measurement",
      "title": "Los indicadores educativos deben incluir resolución de problemas nuevos, calidad de justificación, ayuda requerida y capacidad de corregir errores. No se usarán para clasificar empleados.",
      "choices": [
        {
          "id": "observables",
          "label": "Definir línea base, evidencia de transferencia y reglas de revisión cualitativa sin emplear presupuesto sintético como calificación",
          "next": "resources",
          "delta": {
            "capacity": -8,
            "evidence": 16,
            "risk": -8
          }
        },
        {
          "id": "proxies",
          "label": "Utilizar bitácora de práctica y reflexión como indicadores de participación, declarando que no bastan para acreditar dominio",
          "next": "options",
          "delta": {
            "capacity": -5,
            "evidence": 8,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "resources",
      "title": "Hay presupuesto limitado para mentoría; tecnología puede aportar un entorno de práctica aislado. No se deben hacer tareas reales no autorizadas ni consumir horas fuera del acuerdo.",
      "choices": [
        {
          "id": "budget",
          "label": "Reservar horas del mentor en puntos críticos, ejercicios sintéticos y seguimiento mensual voluntario",
          "next": "options",
          "delta": {
            "capacity": -8,
            "budget": -10,
            "evidence": 13,
            "risk": -6
          }
        },
        {
          "id": "free",
          "label": "Construir ruta con materiales existentes y revisión opcional, señalando las brechas de evaluación no cubiertas",
          "next": "checkpoint",
          "delta": {
            "capacity": -5,
            "budget": 3,
            "evidence": 8,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "options",
      "title": "Debes elegir entre tres planes de doce semanas: analítica aplicada, coordinación con datos o exploración combinada. Todos necesitan evidencias nuevas, tutoría permitida y revisión del consentimiento.",
      "choices": [
        {
          "id": "analysis-track",
          "label": "Proponer 30 días de métricas, 60 de contraste y 90 de interpretación de caso nuevo con revisión humana",
          "next": "checkpoint",
          "delta": {
            "capacity": -11,
            "budget": -11,
            "evidence": 14,
            "risk": -6
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "evidence": 12,
                "trust": 4
              }
            }
          ]
        },
        {
          "id": "coord-track",
          "label": "Proponer 30 días de actores, 60 de negociación y 90 de coordinación inédita con revisión humana",
          "next": "checkpoint",
          "delta": {
            "capacity": -10,
            "budget": -10,
            "evidence": 12,
            "trust": 5,
            "risk": -6
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "trust": 7,
                "evidence": 10
              }
            }
          ]
        },
        {
          "id": "hybrid-track",
          "label": "Proponer ciclos breves de ambas habilidades con menos profundidad y evaluación de brechas aún abiertas",
          "next": "checkpoint",
          "delta": {
            "capacity": -8,
            "budget": -7,
            "evidence": 9,
            "risk": 2
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "evidence": 7,
                "capacity": -4
              }
            }
          ]
        }
      ]
    },
    {
      "id": "checkpoint",
      "title": "En una revisión simulada a mitad del programa cambian los turnos y un mentor no puede asistir. El plan debe poder reprogramarse sin castigo y sin afirmar que se completaron horas no realizadas.",
      "choices": [
        {
          "id": "adapt",
          "label": "Reprogramar carga y mentoría dentro de tiempos acordados, conservando criterios de evidencia y autonomía",
          "next": "transfer",
          "delta": {
            "capacity": -8,
            "trust": 6,
            "evidence": 12,
            "risk": -7
          }
        },
        {
          "id": "pause",
          "label": "Pausar tareas adicionales, conservar portafolio privado y definir una nueva oportunidad de práctica voluntaria",
          "next": "transfer",
          "delta": {
            "capacity": 3,
            "trust": 3,
            "evidence": 8,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "transfer",
      "title": "La tarea final de práctica consiste en explicar un problema nuevo con evidencia parcial ante otra área, registrar la incertidumbre y negociar una acción reversible. Aún no existe evaluación formal.",
      "choices": [
        {
          "id": "independent",
          "label": "Registrar una explicación propia, fuentes y ayudas, y solicitar revisión humana separada por competencia objetivo",
          "next": "review",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "trust": 5,
            "risk": -7
          }
        },
        {
          "id": "reflection",
          "label": "Concluir con reflexión sobre dificultades y una solicitud de caso nuevo posterior, sin alegar transferencia demostrada",
          "next": "review",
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
      "id": "review",
      "title": "La participante conserva la libertad de continuar, cambiar ruta o detener el plan. Los resultados del ejercicio no constituyen evidencia suficiente para promociones ni certificación profesional.",
      "choices": [
        {
          "id": "individual-plan",
          "label": "Entregar plan 30/60/90 privado con objetivos, carga, evidencias, revisores, consentimiento y decisiones de seguimiento",
          "next": "planned-end",
          "delta": {
            "capacity": -6,
            "evidence": 15,
            "trust": 6
          }
        },
        {
          "id": "reversible-plan",
          "label": "Entregar propuesta de aprendizaje acotada con aspectos no observados y nueva fecha de decisión voluntaria",
          "next": "optional-end",
          "delta": {
            "capacity": 4,
            "evidence": 8,
            "trust": 3,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "planned-end",
      "title": "Cierre del plan de desarrollo: objetivos y comprobaciones definidos, sujetos a consentimiento y revisión humana; no asigna niveles, empleo ni certificaciones.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "optional-end",
      "title": "Cierre del plan provisional: quedan observaciones pendientes y la persona puede continuar, modificar o cancelar la ruta sin clasificación automática.",
      "terminal": true,
      "choices": []
    }
  ]
};
