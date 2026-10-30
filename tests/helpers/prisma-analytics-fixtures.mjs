/** Shared synthetic, canonical-shaped fixtures for F3 tests and visual QA (no real people). */
import {KEYS} from '../../lib/detroid/prisma-analytics.ts';
export const ORG = '00000000-0000-4000-8000-0000000000aa';
export const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const NOW = new Date('2026-10-30T12:00:00Z');
export const day = d => new Date(NOW.getTime() - d * 86400000).toISOString();
let seq = 0;
export const ev = (user, key, score, {kind = 'deliverable', review = 'manager', assistance = 'independent', ago = 10, activity = 'act-' + key} = {}) => ({
  id: `e${++seq}`, user_id: user, organization_id: ORG, activity_key: activity, independent_key: `${activity}-${seq}`, kind,
  competency_scores: {[key]: score}, assistance, review_source: review, observed_at: day(ago), critical_errors: [], feedback: 'Argumento claro.'});
export const validated = (user, key, ago = 10) => [ev(user, key, 3, {ago}), ev(user, key, 3, {ago: ago + 1}), ev(user, key, 3, {ago: ago + 2})];
export const observed = (user, key) => [ev(user, key, 2, {review: 'auto', ago: 5}), ev(user, key, 2, {review: 'auto', ago: 6}), ev(user, key, 2, {review: 'auto', ago: 7})];
export const pending = (user, key) => [ev(user, key, 3, {review: 'self', activity: 'detroid-cs-am-renewal-adoption'})];
export const profile = {position_key: 'customer_success', version: 1, weights: Object.fromEntries(KEYS.map(k => [k, 'medium'])), expected: Object.fromEntries(KEYS.map(k => [k, 3]))};
export const catalog = [
  {contentKey: 'ex-communication', title: 'Ejercicio de comunicación', kind: 'exercise', competencies: ['communication']},
  {contentKey: 'dl-communication', title: 'Entregable de comunicación', kind: 'deliverable', competencies: ['communication']},
  {contentKey: 'dl-planning', title: 'Plan de cuenta', kind: 'deliverable', competencies: ['planning']},
  {contentKey: 'pj-data', title: 'Proyecto de métricas', kind: 'project', competencies: ['data']},
];
export const member = (n, evidence, extra = {}) => ({userId: uid(n), displayName: `Persona ${String(n).padStart(2, '0')}`, teamIds: [], evidence, profile, plans: [], ...extra});
export function team(n, from = 10) {
  return Array.from({length: n}, (_, i) => {
    const u = uid(from + i);
    return member(from + i, [...validated(u, 'planning'), ...(i % 2 ? observed(u, 'data') : []), ...(i === 0 ? pending(u, 'communication') : []), ...(i < 3 ? validated(u, 'collaboration', 75) : [])]);
  });
}
