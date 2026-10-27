/**
 * Editorial metric contract shared with integration and experience workstreams.
 *
 * Scenario metrics are signed, unitless, potentially unbounded fictional
 * story-state balances. They are NOT percentages, competency grades, finances,
 * personnel scores, certificates or employment decisions.
 *
 * This file intentionally does not import runtime scenarios or editor dossiers.
 * UI formatting remains the responsibility of the experience workstream.
 */

export const DETROID_NARRATIVE_METRICS = {
  trust: {
    labelEs: 'Confianza narrativa',
    meaningEs: 'Saldo hipotético de confianza entre actores dentro del caso, no una encuesta ni una evaluación personal.',
    negativeMeaningEs: 'Deterioro neto de confianza respecto a la referencia narrativa.',
  },
  capacity: {
    labelEs: 'Capacidad operativa narrativa',
    meaningEs: 'Saldo hipotético de recursos disponibles frente a la carga acumulada del caso.',
    negativeMeaningEs: 'Déficit o sobrecarga simulada; no horas ni personal reales disponibles.',
  },
  budget: {
    labelEs: 'Presupuesto simulado',
    meaningEs: 'Saldo ficticio de recursos del escenario; no son MXN, USD, facturas ni importes cobrables.',
    negativeMeaningEs: 'Déficit de recursos ficticios, no deuda legal o financiera real.',
  },
  risk: {
    labelEs: 'Riesgo narrativo acumulado',
    meaningEs: 'Índice ficticio de exposición o mitigación; no es probabilidad, porcentaje ni dictamen de seguridad.',
    negativeMeaningEs: 'Mitigación neta en el modelo ficticio, no ausencia comprobada de riesgo real.',
  },
  evidence: {
    labelEs: 'Evidencia recopilada en el caso',
    meaningEs: 'Índice acumulado ficticio de información identificada; no es nivel profesional, nota ni verificación de habilidades.',
    negativeMeaningEs: 'Insuficiencia o pérdida hipotética de evidencias en el caso; requiere lectura contextual.',
  },
} as const;

export type DetroidNarrativeMetricKey = keyof typeof DETROID_NARRATIVE_METRICS;

export const DETROID_NARRATIVE_METRIC_POLICY = {
  unit: 'unidades narrativas ficticias',
  bounds: 'signed_unbounded',
  normalizedTo100: false,
  percentage: false,
  grade: false,
  evaluatesPerson: false,
  grantsJobOrPromotion: false,
  awardsCredential: false,
  generatesRealMoney: false,
} as const;

/**
 * Pure guard for consumers showing synthetic metrics.
 * It does not change, clamp, round, score or certify scenario values.
 */
export function isDetroidNarrativeMetricKey(value: string): value is DetroidNarrativeMetricKey {
  return Object.prototype.hasOwnProperty.call(DETROID_NARRATIVE_METRICS, value);
}
