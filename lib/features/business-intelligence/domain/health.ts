/** F2.2 Customer Health: configurable, explainable rule-based risk. Not a prediction. */
export type HealthIndicator = { key: string; label: string; weight: number; kind: 'satisfaction'|'open_incidents'|'overdue_commitments'|'days_to_renewal'|'relationship' };
export const DEFAULT_INDICATORS: HealthIndicator[] = [
 {key: 'satisfaction', label: 'Satisfacción registrada', weight: 30, kind: 'satisfaction'},
 {key: 'open_incidents', label: 'Incidencias abiertas', weight: 25, kind: 'open_incidents'},
 {key: 'overdue_commitments', label: 'Compromisos vencidos', weight: 20, kind: 'overdue_commitments'},
 {key: 'renewal', label: 'Proximidad de renovación', weight: 10, kind: 'days_to_renewal'},
 {key: 'relationship', label: 'Estado de la relación', weight: 15, kind: 'relationship'},
];
export const RELATIONSHIP = ['strong','stable','strained','critical'] as const;
export type AccountFacts = { satisfaction: number | null; openIncidents: number; highSeverityOpen: number; overdueCommitments: number; daysToRenewal: number | null; relationship: typeof RELATIONSHIP[number] };
/** Each factor yields risk 0..100. Missing data is reported, never imputed. */
function factor(kind: HealthIndicator['kind'], f: AccountFacts): number | null {
 switch (kind) {
  case 'satisfaction': return f.satisfaction === null ? null : Math.round((5 - f.satisfaction) / 4 * 100); // 1..5
  case 'open_incidents': return Math.min(100, f.openIncidents * 15 + f.highSeverityOpen * 25);
  case 'overdue_commitments': return Math.min(100, f.overdueCommitments * 34);
  case 'days_to_renewal': return f.daysToRenewal === null ? null : f.daysToRenewal < 0 ? 100 : f.daysToRenewal <= 30 ? 70 : f.daysToRenewal <= 90 ? 35 : 0;
  case 'relationship': return {strong: 0, stable: 25, strained: 70, critical: 100}[f.relationship];
 }
}
export type HealthScore = { risk: number | null; level: 'low'|'medium'|'high'|'insufficient_data'; coverage: number; factors: {key: string; label: string; weight: number; risk: number | null}[]; missing: string[] };
export function healthScore(f: AccountFacts, indicators: HealthIndicator[] = DEFAULT_INDICATORS): HealthScore {
 const factors = indicators.map(i => ({key: i.key, label: i.label, weight: i.weight, risk: factor(i.kind, f)}));
 const known = factors.filter(x => x.risk !== null);
 const total = indicators.reduce((a, i) => a + i.weight, 0);
 const knownW = known.reduce((a, x) => a + x.weight, 0);
 const coverage = total ? Math.round(knownW / total * 100) : 0;
 const missing = factors.filter(x => x.risk === null).map(x => x.key);
 if (coverage < 60 || !knownW) return {risk: null, level: 'insufficient_data', coverage, factors, missing};
 const risk = Math.round(known.reduce((a, x) => a + x.risk! * x.weight, 0) / knownW);
 return {risk, level: risk >= 60 ? 'high' : risk >= 35 ? 'medium' : 'low', coverage, factors, missing};
}
export function healthAlerts(name: string, s: HealthScore, f: AccountFacts): string[] {
 const out: string[] = [];
 if (s.level === 'high') out.push(`Riesgo alto en ${name} (${s.risk}/100)`);
 if (f.overdueCommitments > 0) out.push(`${f.overdueCommitments} compromiso(s) vencido(s)`);
 if (f.daysToRenewal !== null && f.daysToRenewal >= 0 && f.daysToRenewal <= 30) out.push(`Renovación en ${f.daysToRenewal} días`);
 if (s.level === 'insufficient_data') out.push('Datos insuficientes: registrar satisfacción o renovación');
 return out;
}
