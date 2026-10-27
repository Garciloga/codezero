/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_16_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 16,
  "stageId": "consequences",
  "title": "Identificar impactos",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "operations_manager",
    "title": "Responsable de operaciones y evaluación de impacto",
    "competencyKeys": [
      "diagnosis",
      "data",
      "planning",
      "communication",
      "collaboration",
      "documentation"
    ]
  },
  "company": {
    "name": "Valle Norte Distribución",
    "sector": "Distribución y logística ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Cuatro almacenes y zonas dispersas",
      "Seguridad de descansos obligatoria",
      "Proveedores con tarifas distintas",
      "Prohibición de métricas laborales usadas como sanción",
      "Demanda cambiante y comparación no homogénea"
    ]
  },
  "context": "Tras automatizar rutas, una mejora promedio de entrega coexiste con impactos distribuidos desigualmente en trabajadores, comercios y proveedores.",
  "problem": "Reconocer impactos directos e indirectos, costos transferidos, daños por segmento, confusores y acciones de mitigación reversibles con protección de personas.",
  "actors": [
    {
      "name": "Sandra, responsable de Operaciones",
      "objective": "Conservar eficiencia de rutas",
      "constraint": "No controla riesgos de todos los turnos"
    },
    {
      "name": "Leo, representante de conductores",
      "objective": "Proteger descansos y voces laborales",
      "constraint": "Teme represalias por comentarios"
    },
    {
      "name": "Inés, representante de pequeños comercios",
      "objective": "Conservar horarios de recepción viables",
      "constraint": "No participa en promedios de grandes cuentas"
    },
    {
      "name": "Adrián, proveedor de transporte",
      "objective": "Cubrir costos variables",
      "constraint": "Los contratos no contemplan todas las nuevas rutas"
    },
    {
      "name": "Mara, responsable de seguridad",
      "objective": "Evitar incentivos de trabajo inseguro",
      "constraint": "Cualquier ruta que comprometa descansos debe bloquearse"
    }
  ],
  "information": {
    "knownAtStart": [
      "Mejoría promedio de entregas",
      "Más quejas y fallos en zonas dispersas",
      "Cambios de rutas automatizados"
    ],
    "uncertainAtStart": [
      "Impacto neto por grupo",
      "Influencia de cambio de denominadores",
      "Costo transferido a proveedores",
      "Cumplimiento real de descansos",
      "Beneficio sostenido tras cambios de demanda"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "after-launch",
      "primary": true,
      "competingInterests": "Promedio favorable y grupos afectados",
      "tradeoffs": "Señales, entrevistas o anuncio",
      "delayedRisk": "Triunfalismo genera daño reputacional"
    },
    {
      "nodeId": "signals",
      "primary": true,
      "competingInterests": "Indicadores y denominadores desiguales",
      "tradeoffs": "Segmentar o auditar captura",
      "delayedRisk": "Sesgo de casos reportados"
    },
    {
      "nodeId": "voices",
      "primary": false,
      "competingInterests": "Poder del diseñador y efectos en terceros",
      "tradeoffs": "Entrevistas protegidas o representación",
      "delayedRisk": "Riesgo de represalias"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Mensaje comercial frente a seguridad",
      "tradeoffs": "Rectificar o suspender publicidad",
      "delayedRisk": "Quejas reales emergen"
    },
    {
      "nodeId": "distribution",
      "primary": true,
      "competingInterests": "Beneficio agregado frente a inequidad local",
      "tradeoffs": "Mapa distributivo o umbrales por grupo",
      "delayedRisk": "El promedio oculta perjuicios"
    },
    {
      "nodeId": "measurement",
      "primary": true,
      "competingInterests": "Percepción, datos, tiempo y descansos",
      "tradeoffs": "Triangular o línea base",
      "delayedRisk": "No atribuir efecto causal único"
    },
    {
      "nodeId": "stakeholders",
      "primary": true,
      "competingInterests": "Costos cruzados e intereses dispares",
      "tradeoffs": "Consejo o contraste independiente",
      "delayedRisk": "Ausencia de voz de afectados"
    },
    {
      "nodeId": "safety",
      "primary": true,
      "competingInterests": "Optimización frente a descansos seguros",
      "tradeoffs": "Parar ruta o desactivar recomendación",
      "delayedRisk": "Ninguna opción acepta ruta insegura"
    },
    {
      "nodeId": "economics",
      "primary": true,
      "competingInterests": "Ahorros y costos transferidos",
      "tradeoffs": "Costeo total o presupuesto condicionado",
      "delayedRisk": "No confundir compensación y prevención"
    },
    {
      "nodeId": "options",
      "primary": true,
      "competingInterests": "Riesgo severo versus cobertura del remedio",
      "tradeoffs": "Portafolio o foco",
      "delayedRisk": "Quedan grupos sin atención"
    },
    {
      "nodeId": "governance",
      "primary": true,
      "competingInterests": "Responsabilidades, seguridad y costos",
      "tradeoffs": "Dueños o escalación",
      "delayedRisk": "Datos personales no son sanción"
    },
    {
      "nodeId": "mitigation",
      "primary": true,
      "competingInterests": "Seguridad, atención y presupuesto",
      "tradeoffs": "Equilibrio, capacidad o limitar automatización",
      "delayedRisk": "Efectos diferidos por actores"
    },
    {
      "nodeId": "shock",
      "primary": true,
      "competingInterests": "Proveedor y demanda cambian supuestos",
      "tradeoffs": "Actualizar o contener",
      "delayedRisk": "Ahorro original ya no equivale al real"
    },
    {
      "nodeId": "review",
      "primary": true,
      "competingInterests": "Síntesis global frente a heterogeneidad",
      "tradeoffs": "Registro o informe limitado",
      "delayedRisk": "No declarar que todos ganaron"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Impactos de segundo orden y revisión",
      "tradeoffs": "Matriz o seguimiento",
      "delayedRisk": "Sin reparaciones automáticas"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "accountable-end",
      "outcome": "Impactos de primer y segundo orden trazados con revisión humana",
      "review": "Verificar voz afectada, líneas base, contención y evidencia"
    },
    {
      "nodeId": "ongoing-end",
      "outcome": "Acciones restringidas y daños aún por analizar",
      "review": "Auditar próximos datos antes de afirmar reparación"
    }
  ],
  "humanReview": {
    "artifact": "Mapa distributivo de impactos: grupos, externalidades, costos, severidad, pruebas, mitigación, daños residuales y responsables",
    "questions": [
      "¿Por qué la mejoría promedio no describe a todos los grupos?",
      "¿Qué costos o riesgos se transfirieron a terceros?",
      "¿Qué decisión era obligatoria para no comprometer seguridad?",
      "¿Qué hallazgos modificarían las medidas de mitigación?"
    ],
    "limitations": "Caso ficticio: no determina legalmente daño o responsabilidad, no sanciona personas ni otorga competencias o certificaciones."
  }
};
