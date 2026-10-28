/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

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
