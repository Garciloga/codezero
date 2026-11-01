/** F2.1 Quality: weighted, explainable scoring. No AI dependency. */
export type Criterion = { key: string; label: string; weight: number; critical?: boolean };
export type CriterionScore = { key: string; score: number; note?: string }; // score 0..100 or -1 = N/A
export const AUDIT_STATES = ['draft','completed','appealed','reviewed'] as const;
export type AuditState = typeof AUDIT_STATES[number];
export function validateTemplate(criteria: unknown): Criterion[] {
 if (!Array.isArray(criteria) || criteria.length < 1 || criteria.length > 30) throw Error('TEMPLATE_CRITERIA');
 const seen = new Set<string>();
 const out = criteria.map((c: any) => {
  const key = String(c?.key ?? ''), label = String(c?.label ?? '').trim(), weight = Number(c?.weight);
  if (!/^[a-z0-9_]{2,40}$/.test(key) || seen.has(key) || label.length < 2 || label.length > 120) throw Error('TEMPLATE_CRITERIA');
  if (!Number.isFinite(weight) || weight <= 0 || weight > 100) throw Error('TEMPLATE_WEIGHT');
  seen.add(key); return {key, label, weight, critical: Boolean(c?.critical)};
 });
 return out;
}
export type QualityResult = { score: number | null; criticalFailed: string[]; breakdown: {key: string; weight: number; score: number; contribution: number}[] };
/** Weighted mean over applicable criteria; any critical criterion scored 0 forces total 0 (explained). */
export function scoreAudit(criteria: Criterion[], scores: CriterionScore[]): QualityResult {
 const byKey = new Map(scores.map(s => [s.key, s]));
 for (const s of scores) if (!criteria.some(c => c.key === s.key)) throw Error('UNKNOWN_CRITERION');
 const applicable = criteria.filter(c => { const s = byKey.get(c.key); if (!s) throw Error('MISSING_SCORE'); if (s.score !== -1 && (s.score < 0 || s.score > 100)) throw Error('SCORE_RANGE'); return s.score !== -1; });
 const total = applicable.reduce((a, c) => a + c.weight, 0);
 if (!total) return {score: null, criticalFailed: [], breakdown: []};
 const breakdown = applicable.map(c => { const sc = byKey.get(c.key)!.score; return {key: c.key, weight: c.weight, score: sc, contribution: Math.round(sc * c.weight / total * 100) / 100}; });
 const criticalFailed = applicable.filter(c => c.critical && byKey.get(c.key)!.score === 0).map(c => c.key);
 const raw = breakdown.reduce((a, b) => a + b.score * b.weight, 0) / total;
 return {score: criticalFailed.length ? 0 : Math.round(raw * 10) / 10, criticalFailed, breakdown};
}
const T: Record<AuditState, AuditState[]> = {draft: ['completed'], completed: ['appealed'], appealed: ['reviewed'], reviewed: []};
export function canTransition(from: AuditState, to: AuditState) { return T[from].includes(to); }
/** Error analysis: frequency of criteria below threshold. */
export function errorAnalysis(audits: {scores: CriterionScore[]}[], threshold = 60) {
 const m = new Map<string, number>();
 for (const a of audits) for (const s of a.scores) if (s.score !== -1 && s.score < threshold) m.set(s.key, (m.get(s.key) ?? 0) + 1);
 return [...m].map(([key, count]) => ({key, count})).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}
/** Team trend: average score per team per ISO month. */
export function teamTrend(audits: {team: string; score: number | null; audited_at: string}[]) {
 const m = new Map<string, {sum: number; n: number}>();
 for (const a of audits) { if (a.score === null) continue; const k = a.team + '|' + a.audited_at.slice(0, 7); const v = m.get(k) ?? {sum: 0, n: 0}; v.sum += a.score; v.n++; m.set(k, v); }
 return [...m].map(([k, v]) => { const [team, month] = k.split('|'); return {team, month, average: Math.round(v.sum / v.n * 10) / 10, audits: v.n}; }).sort((a, b) => a.team.localeCompare(b.team) || a.month.localeCompare(b.month));
}
