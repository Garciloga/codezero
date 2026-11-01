/** F2.3 Talent Match: compares demonstrated competencies (Garciloga Skills, levels 0..4) against position requirements.
 * Produces explainable recommendations only; decisions are always made by a human reviewer. */
import {COMPETENCIES, LEVEL_LABELS, type CompetencyKey} from '../../../competency-matrix.ts';
export {COMPETENCIES, LEVEL_LABELS};
export type Requirement = { competency: CompetencyKey; level: number; essential?: boolean };
export function validateRequirements(raw: unknown): Requirement[] {
 if (!Array.isArray(raw) || !raw.length || raw.length > 10) throw Error('REQUIREMENTS');
 const seen = new Set<string>();
 return raw.map((r: any) => {
  const c = String(r?.competency), l = Number(r?.level);
  if (!Object.hasOwn(COMPETENCIES, c) || seen.has(c) || !Number.isInteger(l) || l < 1 || l > 4) throw Error('REQUIREMENTS');
  seen.add(c); return {competency: c as CompetencyKey, level: l, essential: Boolean(r?.essential)};
 });
}
export type MatchResult = { fit: number; ready: boolean; gaps: {competency: string; label: string; required: number; demonstrated: number; gap: number; essential: boolean}[]; explanation: string[] };
export function matchProfile(demonstrated: Partial<Record<string, number>>, reqs: Requirement[]): MatchResult {
 let met = 0, total = 0; const gaps: MatchResult['gaps'] = []; const explanation: string[] = [];
 for (const r of reqs) {
  const d = Math.max(0, Math.min(4, Number(demonstrated[r.competency] ?? 0)));
  const w = r.essential ? 2 : 1; total += w * r.level; met += w * Math.min(d, r.level);
  const label = COMPETENCIES[r.competency];
  if (d < r.level) { gaps.push({competency: r.competency, label, required: r.level, demonstrated: d, gap: r.level - d, essential: Boolean(r.essential)}); explanation.push(`${label}: demostrado ${LEVEL_LABELS[d]}, requerido ${LEVEL_LABELS[r.level]}`); }
  else explanation.push(`${label}: cumple (${LEVEL_LABELS[d]})`);
 }
 gaps.sort((a, b) => Number(b.essential) - Number(a.essential) || b.gap - a.gap);
 const fit = total ? Math.round(met / total * 100) : 0;
 return {fit, ready: !gaps.some(g => g.essential) && fit >= 80, gaps, explanation};
}
export const REVIEW_DECISIONS = ['recommend_development','discuss_mobility','not_now'] as const;
