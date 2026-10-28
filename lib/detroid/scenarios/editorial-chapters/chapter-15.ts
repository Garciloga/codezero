/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_15_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 15,
  "stageId": "coordinate",
  "title": "Comunicar acuerdos",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Coordinador de comunicación y cambio operativo",
    "competencyKeys": [
      "communication",
      "documentation",
      "collaboration",
      "planning",
      "negotiation"
    ]
  },
  "company": {
    "name": "Río Claro Salud",
    "sector": "Red de clínicas ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Tres clínicas con procesos diferentes",
      "Piloto interno sin salida pública aprobada",
      "Mensajes a pacientes requieren revisión de privacidad",
      "Actas en distintas versiones y guardias de soporte incompletas"
    ]
  },
  "context": "Un piloto clínico autorizado solo para personal ha sido interpretado de formas distintas por áreas y algunas comunicaciones externas se adelantaron.",
  "problem": "Comunicar acuerdos comprobables, versionados y accionables por audiencia sin confundir acuse, comprensión, permiso y disponibilidad.",
  "actors": [
    {
      "name": "Elena, patrocinadora",
      "objective": "Unificar la implementación entre clínicas",
      "constraint": "Difundió una meta sin aclarar fase"
    },
    {
      "name": "Nicolás, TI",
      "objective": "Mantener sandbox y sistemas segregados",
      "constraint": "Enlaces externos bloqueados"
    },
    {
      "name": "Marta, coordinadora clínica",
      "objective": "Evitar interrupciones de agenda",
      "constraint": "Personal de recepción en turnos"
    },
    {
      "name": "Santiago, soporte",
      "objective": "Definir escalamiento y ventana de atención",
      "constraint": "No aceptó guardia extendida"
    },
    {
      "name": "Patricia, privacidad",
      "objective": "Controlar mensajes a pacientes",
      "constraint": "SMS y datos requieren aprobación"
    }
  ],
  "information": {
    "knownAtStart": [
      "Piloto en tres clínicas",
      "Resumen contradictorio de Dirección",
      "Canal de SMS solicitado"
    ],
    "uncertainAtStart": [
      "Qué compromisos fueron formalmente aceptados",
      "Quién pausa el piloto",
      "Quién leyó o entendió nuevas instrucciones",
      "Si el soporte puede cubrir fallos nocturnos"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "handoff",
      "primary": true,
      "competingInterests": "Dirección, TI y clínicas entienden distintas fechas",
      "tradeoffs": "Auditar, escuchar o difundir",
      "delayedRisk": "Difusión prematura llega a pacientes"
    },
    {
      "nodeId": "records",
      "primary": true,
      "competingInterests": "Acta existente vs expectativas derivadas",
      "tradeoffs": "Registro de decisiones o alcance mínimo",
      "delayedRisk": "Acuerdo verbal no autoriza tratamiento"
    },
    {
      "nodeId": "stakeholders",
      "primary": false,
      "competingInterests": "Necesidad clínica frente a soporte y privacidad",
      "tradeoffs": "Taller o definición de propietarios",
      "delayedRisk": "No confundir expectativa con compromiso"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Confianza pública frente a privacidad",
      "tradeoffs": "Rectificación o contención",
      "delayedRisk": "Costo reputacional diferido"
    },
    {
      "nodeId": "alignment",
      "primary": true,
      "competingInterests": "Meta, validación técnica e instrucción operativa",
      "tradeoffs": "Matriz de mensajes o acta",
      "delayedRisk": "Distintos niveles de autoridad"
    },
    {
      "nodeId": "privacy",
      "primary": true,
      "competingInterests": "Comunicaciones por canal y destinatario",
      "tradeoffs": "Aprobación por canal o solo personal",
      "delayedRisk": "No SMS externos sin base válida"
    },
    {
      "nodeId": "operations",
      "primary": false,
      "competingInterests": "Información suficiente vs brevedad para turnos",
      "tradeoffs": "Playbook o nota resumida",
      "delayedRisk": "Mala contingencia afecta continuidad"
    },
    {
      "nodeId": "escalation",
      "primary": true,
      "competingInterests": "Poder de detención y responsabilidades",
      "tradeoffs": "RACI o escalación condicionada",
      "delayedRisk": "Silencio no equivale a consentimiento"
    },
    {
      "nodeId": "reviewers",
      "primary": true,
      "competingInterests": "Resumen legible vs excepciones críticas",
      "tradeoffs": "Revisión trazable o versiones por rol",
      "delayedRisk": "No ocultar limitaciones"
    },
    {
      "nodeId": "versioning",
      "primary": true,
      "competingInterests": "Fuente vigente frente a actas dispersas",
      "tradeoffs": "Fuente única o anexo",
      "delayedRisk": "Duplicación de instrucciones"
    },
    {
      "nodeId": "distribution",
      "primary": true,
      "competingInterests": "Cobertura por audiencia y recursos disponibles",
      "tradeoffs": "Segmentado, general o interno",
      "delayedRisk": "Acuse no garantiza comprensión"
    },
    {
      "nodeId": "incident",
      "primary": true,
      "competingInterests": "Prácticas reales frente a mensajes entregados",
      "tradeoffs": "Verificación o bloqueo",
      "delayedRisk": "Uso de versión antigua"
    },
    {
      "nodeId": "feedback",
      "primary": true,
      "competingInterests": "Instrucciones incompletas para incidentes",
      "tradeoffs": "Guía de caso o anexo condicionado",
      "delayedRisk": "Comprensión sin evidencia"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Entrega de mensajes frente a entendimiento",
      "tradeoffs": "Trazabilidad o alcance limitado",
      "delayedRisk": "No afirmar efectividad certificada"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "verified-comms-end",
      "outcome": "Bitácora versionada y comunicación por audiencias sujeta a verificación",
      "review": "Revisar firmas reales, comprensión, privacidad y canal de soporte"
    },
    {
      "nodeId": "conditional-end",
      "outcome": "Comunicación acotada sin anuncios externos activados",
      "review": "Verificar contenidos, responsables y aprobación de pacientes"
    }
  ],
  "humanReview": {
    "artifact": "Matriz de acuerdos y audiencia; acta versionada, acuses, excepciones, escalamiento y revisión de comprensión",
    "questions": [
      "¿Qué diferencia hay entre meta, compromiso y autorización?",
      "¿Por qué un acuse no asegura comprensión?",
      "¿Qué daño causó una comunicación externa antes de la aprobación?",
      "¿Cómo reconcilias versiones contradictorias sin ocultar el historial?"
    ],
    "limitations": "Simulación educativa, no activa mensajes, cita clínica, permisos, atención médica ni acreditaciones laborales."
  }
};
