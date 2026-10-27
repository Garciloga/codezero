/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_09_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 9,
  "stageId": "prioritize",
  "title": "Plan defendible",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Responsable de estrategia de operaciones",
    "competencyKeys": [
      "planning",
      "data",
      "prioritization",
      "communication",
      "collaboration",
      "negotiation"
    ]
  },
  "company": {
    "name": "Orbe Comercio",
    "sector": "Comercio omnicanal ficticio",
    "fictional": true,
    "operatingConstraints": [
      "Presupuesto único trimestral",
      "Sistema de devoluciones legado",
      "Política de privacidad y ventana de tiendas",
      "No hay ahorro causal probado"
    ]
  },
  "context": "La dirección pide reducir devoluciones y costes de servicio, pero simultáneamente cambiaron reglas comerciales y la composición de productos.",
  "problem": "Defender un plan por fases con supuestos refutables, alternativas rechazadas, matriz de riesgos, dinero, propietarios y gates sin falsear un ROI.",
  "actors": [
    {
      "name": "Claudia, directora general",
      "objective": "Reducir devoluciones sin perder ventas",
      "constraint": "Una decisión trimestral"
    },
    {
      "name": "Iván, Finanzas",
      "objective": "Exigir punto de equilibrio trazable",
      "constraint": "Reserva limitada"
    },
    {
      "name": "Celeste, líder de tiendas",
      "objective": "Proteger la atención en horas pico",
      "constraint": "Dos jornadas para capacitar"
    },
    {
      "name": "Héctor, Logística",
      "objective": "Reducir traslados y reprocesos",
      "constraint": "Integración con sistema viejo"
    },
    {
      "name": "Paula, privacidad",
      "objective": "Minimizar datos personales",
      "constraint": "No autoriza fuentes sin base válida"
    }
  ],
  "information": {
    "knownAtStart": [
      "Incremento de devoluciones",
      "Nueva regla comercial y lote defectuoso simultáneos",
      "Presión por ROI"
    ],
    "uncertainAtStart": [
      "Efecto de capacitación en comportamiento",
      "Costos de mantenimiento de propuesta externa",
      "Atribución de devoluciones por categoría",
      "Diferencias entre tiendas piloto y resto"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "mandate",
      "primary": true,
      "competingInterests": "Presión de Directorio frente a evidencia limitada",
      "tradeoffs": "Datos, entrevistas o gasto inmediato",
      "delayedRisk": "Gasto prematuro penaliza revisión"
    },
    {
      "nodeId": "evidence",
      "primary": true,
      "competingInterests": "Causas de devoluciones y denominadores cambiantes",
      "tradeoffs": "Segmentar o hipótesis contrastable",
      "delayedRisk": "No atribuir causalidad por coincidencia"
    },
    {
      "nodeId": "actors",
      "primary": false,
      "competingInterests": "Logística, tiendas, clientes y Finanzas",
      "tradeoffs": "Criterios comunes o patrocinio rápido",
      "delayedRisk": "Apoyo aparente puede fallar durante operación"
    },
    {
      "nodeId": "early-plan",
      "primary": true,
      "competingInterests": "Proveedor vende urgencia frente a seguridad",
      "tradeoffs": "Pausa o opción contractual costosa",
      "delayedRisk": "Presupuesto retenido y crisis posterior"
    },
    {
      "nodeId": "constraints",
      "primary": true,
      "competingInterests": "Privacidad y compatibilidad frente a velocidad comercial",
      "tradeoffs": "Piloto agregado o proceso paralelo",
      "delayedRisk": "Datos de personas requieren permisos"
    },
    {
      "nodeId": "risks",
      "primary": true,
      "competingInterests": "Riesgos de marca, continuidad y dependencia",
      "tradeoffs": "Dueños y umbrales o reserva",
      "delayedRisk": "Reserva no sustituye mitigación"
    },
    {
      "nodeId": "economics",
      "primary": true,
      "competingInterests": "Presión por ROI vs ahorros no demostrados",
      "tradeoffs": "Sensibilidad o equilibrio financiero",
      "delayedRisk": "Precios omiten costos de operación"
    },
    {
      "nodeId": "options",
      "primary": true,
      "competingInterests": "Tres intervenciones con efectos distintos",
      "tradeoffs": "Matriz de alternativas o camino reversible",
      "delayedRisk": "No hay solución única universal"
    },
    {
      "nodeId": "tradeoffs",
      "primary": true,
      "competingInterests": "Equipo y capital limitados",
      "tradeoffs": "Fases o piloto corto",
      "delayedRisk": "La muestra puede no representar tiendas"
    },
    {
      "nodeId": "governance",
      "primary": true,
      "competingInterests": "Responsabilidad financiera y permiso",
      "tradeoffs": "RACI o aprobación condicionada",
      "delayedRisk": "Aprobación insuficiente bloquea despliegue"
    },
    {
      "nodeId": "pilot",
      "primary": true,
      "competingInterests": "Fidelidad comercial, calidad de atención y datos",
      "tradeoffs": "Formación, sistema o política",
      "delayedRisk": "Resultados diferidos dependen del diseño"
    },
    {
      "nodeId": "challenge",
      "primary": true,
      "competingInterests": "Evento externo y variación de denominadores",
      "tradeoffs": "Rebasar o mantener con advertencia",
      "delayedRisk": "Atribución equivocada"
    },
    {
      "nodeId": "review",
      "primary": true,
      "competingInterests": "Defensa ejecutiva con incertidumbre",
      "tradeoffs": "Plan y puertas de control o alcance limitado",
      "delayedRisk": "No confundir simulación con ahorro"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "defensible-end",
      "outcome": "Plan coherente sometible a revisión humana",
      "review": "Confirmar reglas, evidencia comparativa y decisión de inversión"
    },
    {
      "nodeId": "tentative-end",
      "outcome": "Propuesta reversible de alcance restringido",
      "review": "Pedir costo total, permisos y segunda ventana de medición"
    }
  ],
  "humanReview": {
    "artifact": "Documento ejecutivo de plan: diagnóstico, tres alternativas, presupuesto, matriz de riesgos, RACI, supuestos, métricas y gatillos de reversión",
    "questions": [
      "¿Qué alternativa rechazaste y por qué?",
      "¿Cómo cambió tu plan al variar las devoluciones por producto?",
      "¿Cuál costo indirecto podría invalidar la decisión?",
      "¿Qué evidencia y firma son necesarias antes de escalar?"
    ],
    "limitations": "No usa datos reales del cliente ni representa aprobación financiera, resultados de negocio, certificación o puntuación profesional."
  }
};
