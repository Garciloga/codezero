import test from 'node:test';
import assert from 'node:assert/strict';
import {draftDevelopmentGoals, DEVELOPMENT_PLAN_DRAFT_CONTRACT_VERSION} from '../lib/detroid/development-plan-draft.ts';
import {projectPositionRoutes} from '../lib/detroid/position-routes.ts';
import {createCompetencyCatalogPort} from '../lib/detroid/competency-catalog-port.ts';
import {competencyProfile, DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
import {validDevelopmentGoals} from '../lib/development-plan.ts';
import {TRAINING_ACTIVITIES, findTrainingActivity} from '../lib/role-training-content.ts';

const NOW = new Date('2026-10-27T20:00:00.000Z');
const profile = k => structuredClone(DEFAULT_JOB_PROFILES.find(p => p.position_key === k));
let n = 0;
const ev = (scores, extra = {}) => ({id: 'e' + (++n), user_id: 'u1', organization_id: null, activity_key: 'a' + n, independent_key: 'k' + n,
  kind: 'project', competency_scores: scores, assistance: 'independent', review_source: 'manager', observed_at: '2026-10-01T00:00:00.000Z', critical_errors: [], ...extra});
const evidence = [ev({communication: 3, negotiation: 2}), ev({communication: 3, negotiation: 2}), ev({communication: 3, negotiation: 2}), ev({planning: 3}), ev({planning: 3})];
const summary = competencyProfile(evidence, profile('customer_success'), NOW);
const activities = TRAINING_ACTIVITIES.map(a => ({key: a.key, competencies: a.competencies}));
const route = () => projectPositionRoutes({summary, currentProfile: profile('customer_success'), targetProfiles: [profile('account_manager')],
  candidateActivityKeys: [], catalog: createCompetencyCatalogPort({organizationId: 'org_a', revision: 'c1', checkedAt: '2026-10-27T19:59:50.000Z',
    complete: true, items: [{id: 'x', publication: 'published', featureEnabled: true, competencies: ['data']}]}, 'org_a', NOW)}).routes[0];

test('drafts up to three goals the existing API would accept, using the real training catalog', () => {
  const d = draftDevelopmentGoals({summary, route: route(), activities});
  assert.equal(d.contractVersion, DEVELOPMENT_PLAN_DRAFT_CONTRACT_VERSION); assert.equal(d.status, 'drafted');
  assert.ok(d.goals.length >= 1 && d.goals.length <= 3);
  assert.ok(validDevelopmentGoals(d.goals));
  // Same invariant app/api/development-plan enforces before calling the RPC.
  for (const g of d.goals) assert.ok(findTrainingActivity(g.activity)?.competencies.includes(g.key), g.activity + ' trains ' + g.key);
});
test('priority: reviewed gap first, then insufficient evidence, then none; covered never appears', () => {
  const d = draftDevelopmentGoals({summary, route: route(), activities});
  assert.equal(d.rationale[0].key, 'negotiation'); assert.equal(d.rationale[0].state, 'gap_with_evidence');
  assert.equal(d.goals[0].baseline, 2); assert.equal(d.goals[0].target, 3);
  assert.equal(d.rationale[1].state, 'insufficient_evidence');
  assert.ok(!d.goals.some(g => g.key === 'communication'));
  assert.ok(d.rationale.every(r => r.targetPosition === 'account_manager'));
});
test('without a route it works from the current job profile expectations', () => {
  const d = draftDevelopmentGoals({summary, route: null, activities});
  assert.ok(d.goals.length > 0 && validDevelopmentGoals(d.goals));
  assert.ok(d.rationale.every(r => r.targetPosition === null));
});
test('never invents activities: no matching activity means no goal for that competency', () => {
  const d = draftDevelopmentGoals({summary, route: route(), activities: [{key: 'only-data', competencies: ['data']}]});
  assert.ok(d.goals.every(g => g.key === 'data' && g.activity === 'only-data'));
  assert.equal(draftDevelopmentGoals({summary, route: route(), activities: []}).status, 'nothing_to_suggest');
});
test('a route computed for different levels (stale or another person) is rejected', () => {
  const r = route(); r.competencies.find(c => c.key === 'negotiation').currentLevel = 4;
  assert.throws(() => draftDevelopmentGoals({summary, route: r, activities}), /STALE_POSITION_ROUTE/);
});
test('draft is never persisted, proposed, accepted or a performance judgement', () => {
  assert.deepEqual(draftDevelopmentGoals({summary, route: route(), activities}).guarantees,
    {persists: false, requiresManagerProposal: true, requiresLearnerAcceptance: true, assignsActivity: false, performanceJudgement: false});
});
