/**
 * Bloque 5 · 5.3 · Movilidad interna. Compara la evidencia validada propia con perfiles de puestos
 * que existen en la organización. No es búsqueda de empleo externo ni predice contrataciones.
 * Los conteos de personas por puesto se ocultan por debajo de MIN_POSITION_COUNT.
 */
export const MIN_POSITION_COUNT = 3;
export function positionCounts(keys, min = MIN_POSITION_COUNT) {
  const counts = new Map();
  for (const k of Array.isArray(keys) ? keys : []) if (typeof k === 'string' && k) counts.set(k, (counts.get(k) ?? 0) + 1);
  return [...counts.entries()].map(([key, n]) => ({ key, people: n >= min ? n : null })).sort((a, b) => a.key.localeCompare(b.key));
}
/** Readiness label from validated coverage only; never a hiring probability. */
export function mobilityFit(covered, considered) {
  if (!considered) return 'no_profile';
  const share = covered / considered;
  return share >= 0.8 ? 'close' : share >= 0.5 ? 'building' : 'far';
}
