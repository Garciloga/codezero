import test from 'node:test';
import assert from 'node:assert/strict';
import {competencyEvolution, COMPETENCY_EVOLUTION_CONTRACT_VERSION} from '../lib/detroid/competency-evolution.ts';
import {competencyProfile, COMPETENCIES} from '../lib/competency-matrix.ts';

const USER = '00000000-0000-4000-8000-000000000001', OTHER = '00000000-0000-4000-8000-000000000002';
const ORG = '00000000-0000-4000-8000-000000000011';
const NOW = new Date('2026-10-15T12:00:00.000Z');
let n = 0;
const ev = (at, scores, extra = {}) => ({id: 'e' + (++n), user_id: USER, organization_id: null, activity_key: 'a' + n, independent_key: 'k' + n,
  kind: 'project', competency_scores: scores, assistance: 'independent', review_source: 'manager', observed_at: at, critical_errors: [], ...extra});
// Communication reaches verified level 3 in August. Negotiation reaches 3 in September,
// then the same independent case is re-recorded in October with a critical error (drops).
const evidence = [
  ev('2026-08-05T00:00:00.000Z', {communication: 3}), ev('2026-08-12T00:00:00.000Z', {communication: 3}), ev('2026-08-20T00:00:00.000Z', {communication: 3}),
  ev('2026-09-03T00:00:00.000Z', {negotiation: 3}), ev('2026-09-10T00:00:00.000Z', {negotiation: 3}),
  ev('2026-09-18T00:00:00.000Z', {negotiation: 3}, {independent_key: 'neg-case'}),
  ev('2026-10-02T00:00:00.000Z', {negotiation: 3}, {independent_key: 'neg-case', critical_errors: ['omitted risk']}),
];
const run = (over = {}) => competencyEvolution({scope: {userId: USER, organizationId: null}, evidence, profile: null,
  fromMonth: '2026-07', toMonth: '2026-10', now: NOW, ...over});
const series = (r, k) => r.series.find(s => s.key === k);

test('one series per canonical competency over monthly checkpoints; current month capped at now', () => {
  const r = run();
  assert.equal(r.contractVersion, COMPETENCY_EVOLUTION_CONTRACT_VERSION); assert.equal(r.kind, 'competency_level_evolution');
  assert.equal(r.series.length, Object.keys(COMPETENCIES).length);
  assert.deepEqual(r.checkpoints, ['2026-07-31T23:59:59.999Z', '2026-08-31T23:59:59.999Z', '2026-09-30T23:59:59.999Z', NOW.toISOString()]);
});
test('each point equals the canonical profile as of that checkpoint (no second scoring)', () => {
  const r = run();
  for (const [i, at] of r.checkpoints.entries()) {
    const canonical = competencyProfile([...evidence], null, new Date(at));
    for (const s of r.series) assert.equal(s.points[i].level, canonical.competencies.find(c => c.key === s.key).level, s.key + '@' + at);
  }
});
test('level changes carry direction and the evidence that explains them', () => {
  const comm = series(run(), 'communication');
  assert.deepEqual(comm.points.map(p => p.level), [0, 3, 3, 3]);
  assert.equal(comm.status, 'changed');
  assert.deepEqual(comm.changes, [{at: '2026-08-31T23:59:59.999Z', from: 0, to: 3, direction: 'up', evidenceIds: ['e1', 'e2', 'e3']}]);
  const neg = series(run(), 'negotiation');
  assert.deepEqual(neg.points.map(p => p.level), [0, 0, 3, 0]);
  assert.deepEqual(neg.changes.map(c => [c.direction, c.evidenceIds]), [['up', ['e4', 'e5', 'e6']], ['down', ['e7']]]);
  assert.equal(series(run(), 'technical').status, 'no_evidence');
});
test('evidence from another person or another context aborts instead of being filtered', () => {
  assert.throws(() => run({evidence: [...evidence, ev('2026-09-01T00:00:00.000Z', {data: 3}, {user_id: OTHER})]}), /INVALID_EVOLUTION_EVIDENCE/);
  assert.throws(() => run({evidence: [...evidence, ev('2026-09-01T00:00:00.000Z', {data: 3}, {organization_id: ORG})]}), /INVALID_EVOLUTION_EVIDENCE/);
  assert.throws(() => run({evidence: [evidence[0], evidence[0]]}), /INVALID_EVOLUTION_EVIDENCE/);
});
test('organization context is reported; ranges are bounded and never in the future', () => {
  const orgEv = evidence.map(e => ({...e, organization_id: ORG}));
  assert.deepEqual(run({scope: {userId: USER, organizationId: ORG}, evidence: orgEv}).context, {kind: 'organization', id: ORG});
  assert.throws(() => run({fromMonth: '2024-01', toMonth: '2026-10'}), /INVALID_EVOLUTION_RANGE/);
  assert.throws(() => run({fromMonth: '2026-10', toMonth: '2026-12'}), /INVALID_EVOLUTION_RANGE/);
  assert.throws(() => run({fromMonth: '2026-09', toMonth: '2026-08'}), /INVALID_EVOLUTION_RANGE/);
  assert.throws(() => run({scope: {userId: 'not-a-uuid', organizationId: null}}), /INVALID_EVOLUTION_SCOPE/);
});
test('descriptive only: owner-private and no forecast, ranking or employment inference', () => {
  const r = run();
  assert.equal(r.visibility, 'owner_private');
  assert.deepEqual(r.guarantees, {descriptive: true, forecasts: false, ranksPeople: false, causalClaims: false, employmentInference: false});
});
