/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_24_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 24,
  "stageId": "demonstrate",
  "title": "Plan de desarrollo",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "individual_professional",
    "title": "Profesional que construye un plan de desarrollo voluntario",
    "competencyKeys": [
      "data",
      "communication",
      "planning",
      "documentation",
      "collaboration",
      "diagnosis"
    ]
  },
  "company": {
    "name": "Brújula Empresas",
    "sector": "Servicios y aprendizaje corporativo ficticios",
    "fictional": true,
    "operatingConstraints": [
      "Plan de doce semanas y cuatro horas semanales",
      "Cambios de turno y una mentoría mensual",
      "Consentimiento revocable y portafolio restringido",
      "No hay vacante, ascenso o certificación garantizada"
    ]
  },
  "context": "El itinerario de casos terminó y una participante desea convertir intereses y observaciones incompletas en un plan 30/60/90 viable.",
  "problem": "Diseñar una ruta voluntaria orientada a tareas nuevas, con carga, apoyos y evaluación humana, sin confundir métricas de casos sintéticos con acreditación profesional.",
  "actors": [
    {
      "name": "Alma, participante",
      "objective": "Mejorar análisis y comunicación según sus preferencias",
      "constraint": "Cuatro horas semanales y turnos cambiantes"
    },
    {
      "name": "Javier, tutor de datos",
      "objective": "Acompañar razonamiento sobre indicadores",
      "constraint": "Sólo dispone de una revisión al mes"
    },
    {
      "name": "Diana, observadora de proyectos",
      "objective": "Contrastar decisiones de coordinación",
      "constraint": "No evalúa ascensos"
    },
    {
      "name": "Luz, responsable de desarrollo",
      "objective": "Promover experiencias voluntarias y accesibles",
      "constraint": "Presupuesto acotado"
    },
    {
      "name": "Mateo, responsable de privacidad",
      "objective": "Limitar uso de portafolios personales",
      "constraint": "No admite ranking ni intercambio no consentido"
    }
  ],
  "information": {
    "knownAtStart": [
      "Interés en analítica y coordinación",
      "Prácticas previas parcialmente asistidas",
      "Disponibilidad de cuatro horas semanales"
    ],
    "uncertainAtStart": [
      "Transferencia a casos nuevos independientes",
      "Preferencia cuando cambian condiciones de trabajo",
      "Continuidad de mentoría",
      "Evaluación cualitativa por tareas",
      "Consentimiento para revisión de portafolio"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "planning-request",
      "primary": true,
      "competingInterests": "Métricas ficticias frente a desarrollo real",
      "tradeoffs": "Revisar, escuchar o calificar",
      "delayedRisk": "La autocalificación destruye confianza"
    },
    {
      "nodeId": "evidence-review",
      "primary": true,
      "competingInterests": "Atribución asistida y tareas conocidas",
      "tradeoffs": "Rastreo o casos nuevos",
      "delayedRisk": "Sin evidencia diversa no hay nivel"
    },
    {
      "nodeId": "preferences",
      "primary": false,
      "competingInterests": "Intereses frente a condiciones de trabajo",
      "tradeoffs": "Objetivos o entrevistas",
      "delayedRisk": "No confundir promoción con éxito"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Privacidad y recomendación desautorizada",
      "tradeoffs": "Retractar o restringir",
      "delayedRisk": "Reparar acceso indebido"
    },
    {
      "nodeId": "constraints",
      "primary": true,
      "competingInterests": "Cuatro horas por semana y turnos variables",
      "tradeoffs": "30/60/90 o mínimo",
      "delayedRisk": "No imponer horas"
    },
    {
      "nodeId": "support",
      "primary": false,
      "competingInterests": "Mentoría y consentimiento",
      "tradeoffs": "Control de datos o apoyo entre pares",
      "delayedRisk": "No compartir expedientes"
    },
    {
      "nodeId": "baseline",
      "primary": true,
      "competingInterests": "Tareas y resultados observables",
      "tradeoffs": "Outcome o materiales",
      "delayedRisk": "Horas de curso no equivalen a transferencia"
    },
    {
      "nodeId": "priorities",
      "primary": true,
      "competingInterests": "Tiempo escaso y habilidades comunes",
      "tradeoffs": "Prioridad o foco",
      "delayedRisk": "Brechas desconocidas"
    },
    {
      "nodeId": "design",
      "primary": true,
      "competingInterests": "Aprendizaje espiral frente a repetición",
      "tradeoffs": "Caso nuevo o micropráctica",
      "delayedRisk": "No evaluar memorizar"
    },
    {
      "nodeId": "reviewer",
      "primary": false,
      "competingInterests": "Revisores con dominio limitado",
      "tradeoffs": "Rúbricas o reflexión",
      "delayedRisk": "No recomendar promoción"
    },
    {
      "nodeId": "measurement",
      "primary": true,
      "competingInterests": "Competencias observables y esfuerzo",
      "tradeoffs": "Transferencia o bitácora",
      "delayedRisk": "Progreso no es certificación"
    },
    {
      "nodeId": "resources",
      "primary": false,
      "competingInterests": "Costo de revisión y autorizaciones",
      "tradeoffs": "Mentoría focal o recursos existentes",
      "delayedRisk": "No usar datos reales"
    },
    {
      "nodeId": "options",
      "primary": true,
      "competingInterests": "Tres trayectorias con concesiones",
      "tradeoffs": "Analítica, coordinación o híbrida",
      "delayedRisk": "Efectos diferidos sintéticos"
    },
    {
      "nodeId": "checkpoint",
      "primary": true,
      "competingInterests": "Cambio de turno y mentoría ausente",
      "tradeoffs": "Adaptar o pausar",
      "delayedRisk": "Consentimiento y tiempo real"
    },
    {
      "nodeId": "transfer",
      "primary": true,
      "competingInterests": "Caso nuevo todavía no revisado",
      "tradeoffs": "Revisión o límites",
      "delayedRisk": "No dar resultados por aprobados"
    },
    {
      "nodeId": "review",
      "primary": true,
      "competingInterests": "Autonomía de la participante",
      "tradeoffs": "Plan completo o acotado",
      "delayedRisk": "No asignar puesto, nivel o credencial"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "planned-end",
      "outcome": "Ruta 30/60/90 revisable y consentida",
      "review": "Aprobar carga voluntaria, evidencias independientes, privacidad y revisión humana"
    },
    {
      "nodeId": "optional-end",
      "outcome": "Ruta abierta con condiciones y derecho de pausa",
      "review": "Acordar siguientes pasos sin evaluaciones automáticas"
    }
  ],
  "humanReview": {
    "artifact": "Plan 30/60/90: objetivos por tarea, carga, casos independientes, revisión humana, ayudas, restricciones, consentimiento y criterios de revisión",
    "questions": [
      "¿Qué evidencia faltante impide declarar un nivel profesional?",
      "¿Cómo cambia tu plan si el mentor no está disponible?",
      "¿Qué demostraría transferencia más allá de repetir ejercicios?",
      "¿Por qué la participante puede mantener su puesto o suspender la ruta sin penalización?"
    ],
    "limitations": "La simulación no asigna niveles profesionales ni oportunidades laborales y no representa aprobación institucional de certificación."
  }
};
