import test from 'node:test';
import assert from 'node:assert/strict';
import {replaySeason} from '../lib/prisma-evolution/narrative/season-runtime.ts';
import {personalPositionProgress} from '../lib/prisma-evolution/position-trees.ts';
import {F1_POSITIONS} from '../lib/prisma-evolution/position-content/client-operations/index.ts';
import {f1PersonalProgress, f1AggregateProgress} from '../lib/prisma-evolution/position-content/client-operations/progress.ts';
import {playSeason} from './prisma-position-f1-helpers.mjs';

const playedOf = async (p, policy, opts) => { const r = await playSeason(p, policy, opts); return replaySeason(r.arc, r.attempt); };

test('F1 progress: full 36-chapter seasons report 100 % with fictional basis', async () => {
  for (const p of F1_POSITIONS) {
    const played = await playedOf(p, 'random', {seed: 7});
    assert.throws(() => personalPositionProgress(p, played), /INVALID_POSITION_HISTORY/, 'base function stays 6-only (unchanged)');
    const x = f1PersonalProgress(p, played);
    assert.equal(x.totalStages, 36); assert.equal(x.stagesFinished, 36);
    assert.equal(x.completionPercent, 100); assert.equal(x.weightedExposurePercent, 100); assert.equal(x.monthsCompleted, 12);
    assert.ok(x.decisions >= 6 * 3 + 30 * 3);
    assert.equal(x.basis, 'fictional_simulation'); assert.equal(x.notJobPerformance, true); assert.equal(x.notCompetencyEvidence, true);
  }
});

test('F1 progress: partial seasons use the 36-chapter denominators', async () => {
  const played = (await playedOf('onboarding', 'first')).slice(0, 18);
  const x = f1PersonalProgress('onboarding', played);
  assert.equal(x.stagesFinished, 18); assert.equal(x.completionPercent, 50); assert.equal(x.monthsCompleted, 6);
  assert.equal(x.weightedExposurePercent, Math.round(171 / 666 * 100));
});

test('F1 progress: history shapes recoveries, legacy and unresolved debts', async () => {
  const contain = f1PersonalProgress('customer_support', await playedOf('customer_support', 'shortcut'));
  const honor = f1PersonalProgress('customer_support', await playedOf('customer_support', 'careful'));
  assert.ok(contain.legacyFaced >= 5); assert.ok(contain.unresolvedCount > 0); assert.ok(contain.historicalLinks >= 5);
  assert.ok(honor.recovered >= 0 && honor.unresolvedCount <= contain.unresolvedCount);
  const det = f1PersonalProgress('customer_support', await playedOf('customer_support', 'shortcut'));
  assert.deepEqual(det, contain, 'deterministic');
});

test('F1 progress: rejects foreign or out-of-order history', async () => {
  const played = await playedOf('customer_success', 'first');
  assert.throws(() => f1PersonalProgress('executive_assistant', played), /INVALID_POSITION_HISTORY/);
  assert.throws(() => f1PersonalProgress('customer_success', [played[1], played[0]]), /INVALID_POSITION_HISTORY/);
});

test('F1 aggregate: suppresses small cells, refuses mixed orgs, exposes no raw data', async () => {
  const p = f1PersonalProgress('administrative_assistant', await playedOf('administrative_assistant', 'first'));
  const rows = Array.from({length: 6}, () => ({...p, organizationId: 'org-a'}));
  assert.deepEqual(f1AggregateProgress('org-a', rows.slice(0, 4)), []);
  const v = f1AggregateProgress('org-a', rows);
  assert.equal(v.length, 1); assert.equal(v[0].participants, 6); assert.equal(v[0].possibleStages, 216);
  assert.equal(v[0].averageCompletion, 100); assert.equal(v[0].notJobPerformance, true); assert.equal(v[0].comparisonIsNotRanking, true);
  const json = JSON.stringify(v);
  for (const k of ['events', 'choice', 'organizationId', 'attempt']) assert.ok(!json.includes(k), k);
  assert.throws(() => f1AggregateProgress('org-b', rows), /INVALID_ANALYTICS_SCOPE/);
  assert.throws(() => f1AggregateProgress('', rows), /INVALID_ANALYTICS_SCOPE/);
});
