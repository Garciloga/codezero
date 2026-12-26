import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {competencyEvolution} from '../lib/detroid/competency-evolution.ts';
import {monthlyEvolution, trailingMonths, evolutionMonthlyEnabled} from '../lib/evolution/monthly-evolution.ts';
import {monthlyEvolutionCopy, fill} from '../lib/localization/monthly-evolution.ts';

const USER = '00000000-0000-4000-8000-000000000001';
const NOW = new Date('2026-10-15T12:00:00.000Z');
let n = 0;
const ev = (at, scores, extra = {}) => ({id: 'e' + (++n), user_id: USER, organization_id: null, activity_key: 'a' + n, independent_key: 'k' + n,
  kind: 'project', competency_scores: scores, assistance: 'independent', review_source: 'manager', observed_at: at, critical_errors: [], ...extra});
const evidence = [
  ev('2026-08-05T00:00:00.000Z', {communication: 3}), ev('2026-08-12T00:00:00.000Z', {communication: 3}), ev('2026-08-20T00:00:00.000Z', {communication: 3}),
  ev('2026-09-03T00:00:00.000Z', {negotiation: 2}, {assistance: 'guided', review_source: 'self'}),
];
const evo = competencyEvolution({scope: {userId: USER, organizationId: null}, evidence, profile: null, fromMonth: '2026-07', toMonth: '2026-10', now: NOW});

test('months mirror canonical checkpoints and count only recorded evidence', () => {
  const r = monthlyEvolution(evo, evidence);
  assert.deepEqual(r.months.map(m => m.month), ['2026-07', '2026-08', '2026-09', '2026-10']);
  assert.deepEqual(r.months.map(m => m.evidenceCount), [0, 3, 1, 0]);
  assert.deepEqual(r.months.map(m => m.status), ['empty', 'progress', 'activity', 'empty']);
  assert.equal(r.months[2].independentCount, 0); assert.equal(r.months[2].reviewedCount, 0);
  assert.deepEqual(r.year, {evidenceCount: 4, activeMonths: 2, levelUps: 1, competencies: ['communication', 'negotiation']});
});
test('level changes come from the canonical series, never recomputed', () => {
  const r = monthlyEvolution(evo, evidence);
  const canonical = evo.series.flatMap(s => s.changes.map(c => s.key + c.at.slice(0, 7) + c.to));
  const projected = r.months.flatMap(m => m.levelChanges.map(c => c.key + m.month + c.to));
  assert.deepEqual(projected.sort(), canonical.sort());
});
test('no percentages, owner-private, deterministic next focus', () => {
  const r = monthlyEvolution(evo, evidence);
  assert.equal(r.visibility, 'owner_private');
  assert.deepEqual(r.guarantees, {measuredOnly: true, percentages: false, forecasts: false, shared: false});
  assert.equal(JSON.stringify(r).includes('%'), false);
  assert.ok(r.nextFocus && r.nextFocus.key !== 'communication');
  assert.throws(() => monthlyEvolution({kind: 'other'}, []), /INVALID_MONTHLY_EVOLUTION/);
});
test('empty history yields an empty, honest summary', () => {
  const e = competencyEvolution({scope: {userId: USER, organizationId: null}, evidence: [], profile: null, fromMonth: '2026-10', toMonth: '2026-10', now: NOW});
  const r = monthlyEvolution(e, []);
  assert.deepEqual(r.year, {evidenceCount: 0, activeMonths: 0, levelUps: 0, competencies: []});
});
test('trailing window and feature flag', () => {
  assert.deepEqual(trailingMonths(NOW, 12), {fromMonth: '2025-11', toMonth: '2026-10'});
  assert.deepEqual(trailingMonths(new Date('2026-01-03T00:00:00Z'), 3), {fromMonth: '2025-11', toMonth: '2026-01'});
  assert.equal(evolutionMonthlyEnabled({}), false);
  assert.equal(evolutionMonthlyEnabled({CODEZERO_EVOLUTION_MONTHLY: '1'}), true);
});
test('translation coverage: es/en/pt/fr share keys, non-empty, placeholders preserved', () => {
  const shape = v => v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v;
  const strings = (v, p = '') => typeof v === 'string' ? [[p, v]] : Object.entries(v).flatMap(([k, x]) => strings(x, p + '.' + k));
  const es = monthlyEvolutionCopy('es'), esMap = new Map(strings(es));
  for (const l of ['en', 'pt', 'fr']) {
    const c = monthlyEvolutionCopy(l);
    assert.deepEqual(shape(c), shape(es), l);
    for (const [k, v] of strings(c)) {
      assert.ok(v.trim(), l + k);
      assert.deepEqual(v.match(/\{\d\}/g) ?? [], esMap.get(k).match(/\{\d\}/g) ?? [], l + k);
      assert.doesNotMatch(v, /\bbeta\b/i, l + k);
    }
  }
  assert.equal(fill('Nivel {0} → {1}', 1, 2), 'Nivel 1 → 2');
});
test('page is flag-gated, owner-scoped and uses the canonical reader only', () => {
  const src = readFileSync(new URL('../app/mi-evolucion/page.tsx', import.meta.url), 'utf8');
  assert.match(src, /evolutionMonthlyEnabled\(\)/);
  assert.match(src, /readTrainingPerson\(session,account\.user\.id/);
  assert.match(src, /session\.user\.id!==account\.user\.id/);
  assert.doesNotMatch(src, /createAdmin|service_role/);
  // Only the owner's own share cards are read directly (RLS owner policy); evidence goes through the canonical reader.
  assert.deepEqual(src.match(/\.from\('[a-z_]+'\)/g), [".from('evolution_share_cards')"]);
  assert.match(src, /evolution_share_cards'\)\.select\('id,created_at,expires_at,revoked_at'\)\.eq\('user_id',account\.user\.id\)/);
});
