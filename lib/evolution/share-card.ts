import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';
import type {MonthlyEvolution} from './monthly-evolution.ts';

/**
 * Garciloga Evolution · Frente 6 · explicit, opt-in sharing (migration 20261102110000).
 * The snapshot is computed on the server from the canonical monthly projection and holds counts only:
 * no evidence, reasons, scores, organization or ids. The holder decides whether the name is shown.
 */
export type ShareSnapshot = {v: 1; from: string; to: string; evidence: number; activeMonths: number; levelUps: number; competencies: CompetencyKey[]};
export function shareSnapshot(view: MonthlyEvolution): ShareSnapshot {
  if (!view || view.visibility !== 'owner_private' || !view.months.length) throw new Error('INVALID_SNAPSHOT');
  return {v: 1, from: view.months[0].month, to: view.months.at(-1)!.month, evidence: view.year.evidenceCount, activeMonths: view.year.activeMonths,
    levelUps: view.year.levelUps, competencies: [...view.year.competencies]};
}
const KEYS = Object.keys(COMPETENCIES) as CompetencyKey[];
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export function parseSnapshot(v: unknown): ShareSnapshot | null {
  const o = (v && typeof v === 'object' ? v : null) as Record<string, unknown> | null;
  const n = (x: unknown) => Number.isSafeInteger(x) && (x as number) >= 0 ? x as number : null;
  if (!o || o.v !== 1 || !MONTH.test(String(o.from)) || !MONTH.test(String(o.to)) || !Array.isArray(o.competencies)) return null;
  const [evidence, activeMonths, levelUps] = [n(o.evidence), n(o.activeMonths), n(o.levelUps)];
  if (evidence === null || activeMonths === null || levelUps === null) return null;
  return {v: 1, from: String(o.from), to: String(o.to), evidence, activeMonths, levelUps, competencies: o.competencies.filter((k): k is CompetencyKey => KEYS.includes(k as CompetencyKey))};
}
export type ShareView = {state: 'valid' | 'revoked' | 'expired' | 'not_found'; snapshot: ShareSnapshot | null; holder: string | null; expires_at: string | null};
export function parseShare(v: unknown): ShareView {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const state = ['valid', 'revoked', 'expired', 'not_found'].includes(String(o.state)) ? o.state as ShareView['state'] : 'not_found';
  return {state, snapshot: state === 'valid' ? parseSnapshot(o.snapshot) : null, holder: state === 'valid' && typeof o.holder === 'string' ? o.holder : null,
    expires_at: typeof o.expires_at === 'string' ? o.expires_at : null};
}
export function evolutionShareEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_EVOLUTION_SHARE === '1';
}
