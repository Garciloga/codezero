/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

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
