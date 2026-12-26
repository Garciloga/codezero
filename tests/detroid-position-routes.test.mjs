import test from 'node:test';
import assert from 'node:assert/strict';
import {projectPositionRoutes, POSITION_ROUTES_CONTRACT_VERSION} from '../lib/detroid/position-routes.ts';
import {createCompetencyCatalogPort} from '../lib/detroid/competency-catalog-port.ts';
import {competencyProfile, DEFAULT_JOB_PROFILES, COMPETENCIES} from '../lib/competency-matrix.ts';

const NOW = new Date('2026-10-27T20:00:00.000Z');
const profile = key => structuredClone(DEFAULT_JOB_PROFILES.find(p => p.position_key === key));
let n = 0;
const ev = (scores, extra = {}) => ({id: 'e' + (++n), user_id: 'u1', organization_id: null, activity_key: 'a' + n, independent_key: 'k' + n,
  kind: 'project', competency_scores: scores, assistance: 'independent', review_source: 'manager',
  observed_at: '2026-10-01T00:00:00.000Z', critical_errors: [], ...extra});
// communication: covered at 3 (3 reviewed); negotiation: evidence at level 2 (gap); planning: 2 records (insufficient); rest: none.
const evidence = [ev({communication: 3, negotiation: 2}), ev({communication: 3, negotiation: 2}), ev({communication: 3, negotiation: 2}),
  ev({planning: 3}), ev({planning: 3})];
const summary = competencyProfile(evidence, profile('customer_success'), NOW);
const catalog = () => createCompetencyCatalogPort({organizationId: 'org_a', revision: 'cat_1', checkedAt: '2026-10-27T19:59:30.000Z', complete: true, items: [
  {id: 'negotiation_lab', publication: 'published', featureEnabled: true, competencies: ['negotiation', 'planning']},
  {id: 'comms_basics', publication: 'published', featureEnabled: true, competencies: ['communication']},
  {id: 'draft_course', publication: 'draft', featureEnabled: true, competencies: ['negotiation']},
  {id: 'data_course', publication: 'published', featureEnabled: true, competencies: ['data']}]}, 'org_a', NOW);
const run = (over = {}) => projectPositionRoutes({summary, currentProfile: profile('customer_success'),
  targetProfiles: [profile('account_manager')], candidateActivityKeys: ['negotiation_lab', 'comms_basics', 'draft_course', 'data_course'],
  catalog: catalog(), ...over});

test('route compares the target position against reviewed evidence with four honest states', () => {
  const r = run();
  assert.equal(r.contractVersion, POSITION_ROUTES_CONTRACT_VERSION); assert.equal(r.kind, 'position_route_what_if');
  const route = r.routes[0]; const by = Object.fromEntries(route.competencies.map(c => [c.key, c]));
  assert.equal(by.communication.state, 'covered');
  assert.equal(by.negotiation.state, 'gap_with_evidence'); assert.equal(by.negotiation.targetExpected, 3);
  assert.equal(by.planning.state, 'insufficient_evidence');
  assert.equal(by.technical.state, 'no_evidence');
  assert.equal(route.competencies.length, Object.keys(COMPETENCIES).length);
  assert.equal(Object.values(route.counts).reduce((a, b) => a + b, 0), Object.keys(COMPETENCIES).length);
});
test('marks competencies the current position already expects at the same level or higher', () => {
  const by = Object.fromEntries(run().routes[0].competencies.map(c => [c.key, c]));
  assert.equal(by.communication.alreadyExpectedInCurrentPosition, true); // 3 in both
  assert.equal(by.negotiation.alreadyExpectedInCurrentPosition, false); // 2 -> 3
});
test('opportunities: only published activities that address open gaps, best coverage first; drafts never appear', () => {
  const ops = run().routes[0].opportunities;
  assert.deepEqual(ops.map(o => o.activityKey), ['negotiation_lab', 'data_course']);
  assert.deepEqual(ops[0].addresses, ['negotiation', 'planning']);
  assert.ok(!ops.some(o => o.activityKey === 'comms_basics')); // communication already covered
});
test('ladder stage reuses the existing career ladder and is only an educational milestone', () => {
  const route = run().routes[0];
  assert.equal(route.ladder.stage, null); // not enough reviewed evidence yet for any stage
  assert.equal(route.ladder.nextStage, 'Inicial');
  const g = run().guarantees;
  assert.deepEqual(g, {hypothetical: true, ranksPeople: false, predictsHiring: false, grantsTitle: false, awardsCompetency: false});
});
test('several targets at once; duplicates, same-as-current and malformed profiles rejected', () => {
  assert.equal(run({targetProfiles: [profile('account_manager'), profile('project_manager')]}).routes.length, 2);
  assert.throws(() => run({targetProfiles: [profile('account_manager'), profile('account_manager')]}), /INVALID_POSITION_TARGETS/);
  assert.throws(() => run({targetProfiles: [profile('customer_success')]}), /INVALID_POSITION_TARGETS/);
  const bad = profile('account_manager'); bad.expected.negotiation = 9;
  assert.throws(() => run({targetProfiles: [bad]}), /INVALID_POSITION_PROFILE/);
  assert.throws(() => run({targetProfiles: []}), /INVALID_POSITION_TARGETS/);
});
test('tampered summary and malformed candidate keys fail closed', () => {
  const s = structuredClone(summary); s.competencies.pop();
  assert.throws(() => run({summary: s}), /INVALID_COMPETENCY_SUMMARY/);
  assert.throws(() => run({candidateActivityKeys: ['ok', 'ok']}), /INVALID_ROUTE_CANDIDATES/);
  assert.throws(() => run({candidateActivityKeys: ['bad key']}), /INVALID_ROUTE_CANDIDATES/);
});
test('output carries matrix/catalog provenance and no person identifiers', () => {
  const r = run();
  assert.match(r.provenance.matrixRevision, /^[0-9a-f]{32}$/); assert.equal(r.provenance.catalogRevision, 'cat_1');
  assert.ok(!JSON.stringify(r).includes('u1'));
});
