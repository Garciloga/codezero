/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_12_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 12,
  "stageId": "execute",
  "title": "Verificar resultados",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "customer_success",
    "title": "Responsable de valor y resultados de aprendizaje",
    "competencyKeys": [
      "data",
      "diagnosis",
      "planning",
      "documentation",
      "communication",
      "collaboration"
    ]
  },
  "company": {
    "name": "Mirador Formación",
    "sector": "Aprendizaje corporativo B2B ficticio",
    "fictional": true,
    "operatingConstraints": [
      "Reducción aparente de tickets 22%",
      "Cambio simultáneo de registro y productos",
      "Ausencia de cohorte equivalente",
      "Reglas de revisión y privacidad por persona"
    ]
  },
  "context": "Un programa de capacitación parece producir menos incidentes mientras cambiaron simultáneamente las herramientas de medición, los productos y la composición de participantes.",
  "problem": "Diferenciar resultados descriptivos, transferencia observada, costo real y atribución causal evitando señales infladas o certificación automática.",
  "actors": [
    {
      "name": "Julia, dirección general",
      "objective": "Comunicar un beneficio cuantificado",
      "constraint": "Decisión anual de inversión próxima"
    },
    {
      "name": "Eduardo, soporte",
      "objective": "Reducir carga de errores sin ocultar complejidad",
      "constraint": "Duración promedio de casos subió"
    },
    {
      "name": "Alicia, responsable académica",
      "objective": "Demostrar transferencia a nuevas tareas",
      "constraint": "Solo posee satisfacción y asistencia"
    },
    {
      "name": "Esteban, finanzas",
      "objective": "Contrastar coste marginal y oportunidad",
      "constraint": "Gastos especializados no disminuyeron"
    },
    {
      "name": "Carolina, privacidad",
      "objective": "Revisar solo datos permitidos",
      "constraint": "No autoriza ranking ni exposición personal"
    }
  ],
  "information": {
    "knownAtStart": [
      "Reporte de tickets -22%",
      "Nueva forma de deduplicación de casos",
      "Programa de capacitación reciente"
    ],
    "uncertainAtStart": [
      "Costos equivalentes de soporte",
      "Composición de usuarios antes/después",
      "Autonomía real del personal",
      "Confusión por mentoría y cambio de producto"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "headline",
      "primary": true,
      "competingInterests": "Éxito aparente frente a causalidad",
      "tradeoffs": "Auditoría, entrevistas o anuncio",
      "delayedRisk": "Atribución adelantada daña credibilidad"
    },
    {
      "nodeId": "definitions",
      "primary": true,
      "competingInterests": "Cambio de denominador vs mejora real",
      "tradeoffs": "Línea base o hipótesis provisional",
      "delayedRisk": "Duplicados alteran la métrica"
    },
    {
      "nodeId": "field",
      "primary": false,
      "competingInterests": "Experiencia de alumnos frente a desempeño observable",
      "tradeoffs": "Observación o evaluación por tareas",
      "delayedRisk": "Satisfacción no demuestra transferencia"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Narrativa comercial frente a finanzas verificables",
      "tradeoffs": "Rectificación o acotación",
      "delayedRisk": "Promesa reaparece en revisión"
    },
    {
      "nodeId": "cohorts",
      "primary": true,
      "competingInterests": "Selección de alumnos y grupos no equivalentes",
      "tradeoffs": "Segmentación o nueva muestra",
      "delayedRisk": "Sesgo de atribución"
    },
    {
      "nodeId": "outcomes",
      "primary": true,
      "competingInterests": "Actividad educativa y desempeño real",
      "tradeoffs": "Casos humanos o proxy descriptivo",
      "delayedRisk": "Ausencia de observación independientes"
    },
    {
      "nodeId": "governance",
      "primary": true,
      "competingInterests": "Finanzas, Comercial y Academia no miden lo mismo",
      "tradeoffs": "Métricas separadas o informe preliminar",
      "delayedRisk": "No se puede promediar aprendizaje y gasto"
    },
    {
      "nodeId": "economics",
      "primary": true,
      "competingInterests": "Menos tickets pero mayor costo unitario",
      "tradeoffs": "Costo completo o intervalo",
      "delayedRisk": "ROI sin denominadores"
    },
    {
      "nodeId": "instrument",
      "primary": true,
      "competingInterests": "Medición de memoria vs transferencia",
      "tradeoffs": "Caso nuevo, muestra observada o repetición",
      "delayedRisk": "Independencia y ayuda afectan evidencia"
    },
    {
      "nodeId": "evaluation",
      "primary": true,
      "competingInterests": "Progresos heterogéneos entre áreas",
      "tradeoffs": "Estratificar o informar límites",
      "delayedRisk": "No construir ranking de personas"
    },
    {
      "nodeId": "confounder",
      "primary": true,
      "competingInterests": "Cambios externos simultáneos",
      "tradeoffs": "Triangulación o reporte con reservas",
      "delayedRisk": "La mejora no tiene fuente única"
    },
    {
      "nodeId": "readout",
      "primary": true,
      "competingInterests": "Ampliar formación vs conservar incertidumbre",
      "tradeoffs": "Informe validable o expansión controlada",
      "delayedRisk": "Efecto no demostrado no es ROI"
    },
    {
      "nodeId": "review",
      "primary": true,
      "competingInterests": "Conclusión analítica y decisión comercial",
      "tradeoffs": "Revisión metodológica o nuevo periodo",
      "delayedRisk": "No atribuir nivel ni certificación"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "method-end",
      "outcome": "Medición multidimensional con límites y trazabilidad",
      "review": "Evaluar casos independientes, ayudas, costos y revisión humana"
    },
    {
      "nodeId": "future-end",
      "outcome": "Hipótesis de mejora aún no suficiente para aprobar escala",
      "review": "Acordar segunda muestra y evaluación de transferencia"
    }
  ],
  "humanReview": {
    "artifact": "Informe de resultados: definiciones, baseline, confusores, costos, evidencias observadas, limitaciones y revisión humana",
    "questions": [
      "¿Por qué 22% menos tickets no implica un 22% de ahorro?",
      "¿Qué información sería necesaria para atribuir cambios al programa?",
      "¿Cómo distingues repetición guiada de transferencia independiente?",
      "¿Qué recomendación sería reversible si el siguiente caso contradice el resultado?"
    ],
    "limitations": "Resultados ficticios y no atribuibles a personas reales; no conceden niveles, certificados ni retorno financiero garantizado."
  }
};
