/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_02_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 2,
  "stageId": "understand",
  "title": "Preguntar antes de actuar",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "customer_success",
    "title": "Especialista de Customer Success",
    "competencyKeys": [
      "communication",
      "diagnosis",
      "data",
      "collaboration",
      "planning"
    ]
  },
  "company": {
    "name": "Aster Fabricación",
    "sector": "Manufactura B2B ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Renovación en 30 días",
      "Capacidad limitada de Soporte",
      "Turnos con acceso móvil desigual",
      "Presupuesto para un solo piloto"
    ]
  },
  "context": "Una cuenta industrial necesita renovar sin detener turnos. Ventas persigue una fecha, Operaciones continuidad, Finanzas ahorro y el patrocinador una promesa concreta.",
  "problem": "La caída de adopción puede tener causas técnicas, operativas y comerciales. El jugador debe preguntar a los actores correctos sin confundir percepción con evidencia.",
  "actors": [
    {
      "name": "Lucía, jefa de planta",
      "objective": "Mantener continuidad por turno",
      "constraint": "No dispone de operadores para una capacitación larga"
    },
    {
      "name": "Óscar, Finanzas del cliente",
      "objective": "Demostrar ahorro antes de renovar",
      "constraint": "No autoriza un despliegue sin coste estimado"
    },
    {
      "name": "Mara, ejecutiva de cuenta",
      "objective": "Cerrar renovación dentro del trimestre",
      "constraint": "Ya comunicó una fecha al patrocinador"
    },
    {
      "name": "Dante, soporte técnico",
      "objective": "Evitar incidentes masivos",
      "constraint": "Solo puede revisar una cohorte en paralelo"
    }
  ],
  "information": {
    "knownAtStart": [
      "Renovación próxima",
      "Caída aparente de sesiones",
      "Compromiso comercial todavía vago"
    ],
    "uncertainAtStart": [
      "Impacto real de permisos móviles",
      "Calidad de cohortes en analítica",
      "Patrocinador final y criterios de aceptación",
      "Capacidad por turno"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "handoff",
      "primary": true,
      "competingInterests": "Rapidez comercial frente a comprensión de la necesidad",
      "tradeoffs": "Entrevistar, revisar datos o comunicar una fecha",
      "delayedRisk": "Una promesa puede comprometer capacidad y confianza"
    },
    {
      "nodeId": "operations",
      "primary": false,
      "competingInterests": "Planta frente a Finanzas",
      "tradeoffs": "Observación de turno frente a estimación financiera",
      "delayedRisk": "Una entrevista no confirma causalidad"
    },
    {
      "nodeId": "records",
      "primary": true,
      "competingInterests": "Precisión de cohortes frente al tiempo de decisión",
      "tradeoffs": "Muestreo segmentado o piloto con hipótesis incompleta",
      "delayedRisk": "Datos mezclados conducen a conclusiones frágiles"
    },
    {
      "nodeId": "early-pledge",
      "primary": true,
      "competingInterests": "Proteger reputación personal frente a corregir compromiso",
      "tradeoffs": "Rectificación o mantener fecha",
      "delayedRisk": "La promesa inicial origina perjuicio posterior en el incidente"
    },
    {
      "nodeId": "sponsorship",
      "primary": false,
      "competingInterests": "Objetivo financiero frente a continuidad operacional",
      "tradeoffs": "Alineación multiactor o velocidad de patrocinio",
      "delayedRisk": "Expectativas no resueltas llegan al cierre"
    },
    {
      "nodeId": "proposal",
      "primary": true,
      "competingInterests": "Cobertura, costes y riesgo operativo",
      "tradeoffs": "Piloto acotado, despliegue amplio o aplazamiento",
      "delayedRisk": "Piloto genera evidencia diferida; despliegue amplio genera presión en incidente"
    },
    {
      "nodeId": "incident",
      "primary": true,
      "competingInterests": "Continuidad del negocio frente a contención",
      "tradeoffs": "Detener área o continuar con exposición asumida",
      "delayedRisk": "Las limitaciones aceptadas afectan la verificación"
    },
    {
      "nodeId": "verification",
      "primary": true,
      "competingInterests": "Narrativa comercial frente a precisión y transparencia",
      "tradeoffs": "Comparación verificable o resumen con reservas",
      "delayedRisk": "No cerrar como éxito una renovación no aprobada"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "reviewed-close",
      "outcome": "Propuesta acotada y trazable, sujeta a revisión; no equivale a renovación",
      "review": "Pedir evidencia segmentada y criterios de éxito verificables"
    },
    {
      "nodeId": "conditional-close",
      "outcome": "Cierre incierto por síntesis agregada, no fracaso de la persona",
      "review": "Pedir plan de muestreo y aclaraciones a patrocinador"
    }
  ],
  "humanReview": {
    "artifact": "Memo de renovación: hipótesis, actores consultados, opciones, riesgos, evidencia, responsables y próxima verificación",
    "questions": [
      "¿Qué datos contradecían tu hipótesis inicial?",
      "¿Cómo cambió tu compromiso tras consultar actores?",
      "¿Qué coste y riesgo diferido aceptaste?",
      "¿Qué evidencia faltaría para recomendar renovar?"
    ],
    "limitations": "Solo observaciones del caso ficticio; no otorga nivel, acreditación ni capacidad profesional real."
  }
};
