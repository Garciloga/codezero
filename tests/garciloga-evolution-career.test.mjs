import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {COMPETENCIES, competencyProfile} from '../lib/competency-matrix.ts';
import {projectPositionRoutes} from '../lib/detroid/position-routes.ts';
import {createCompetencyCatalogPort, MATRIX_REVISION} from '../lib/detroid/competency-catalog-port.ts';
import {careerLive, evolutionCareerEnabled} from '../lib/evolution/career-live.ts';
import {classifyEvidence, skillProofEligible, summarizeEvidenceClasses, EVIDENCE_CLASS_ORDER} from '../lib/evolution/evidence-classes.ts';
import {careerLiveCopy, careerStepLabel} from '../lib/localization/career-live.ts';
import {CAREER_STEPS} from '../lib/career-ladder.ts';

const USER = '00000000-0000-4000-8000-000000000001';
const NOW = new Date('2026-10-15T12:00:00.000Z');
const KEYS = Object.keys(COMPETENCIES);
const profile = (key, lvl) => ({position_key: key, version: 1, expected: Object.fromEntries(KEYS.map(k => [k, lvl[k] ?? 1])), weights: Object.fromEntries(KEYS.map(k => [k, 'medium']))});
let n = 0;
const ev = (scores, extra = {}) => ({id: 'e' + (++n), user_id: USER, organization_id: null, activity_key: 'a' + n, independent_key: 'k' + n,
  kind: 'project', competency_scores: scores, assistance: 'independent', review_source: 'manager', observed_at: '2026-09-0' + (n % 9 + 1) + 'T00:00:00.000Z', critical_errors: [], ...extra});
const evidence = [ev({communication: 3}), ev({communication: 3}), ev({communication: 3}), ev({negotiation: 2}), ev({data: 1}, {review_source: 'self'})];
const current = profile('agent', {}), lead = profile('team_lead', {communication: 3, negotiation: 3, data: 2}), analyst = profile('analyst', {data: 3});
const catalog = createCompetencyCatalogPort({organizationId: 'personal', revision: 'r1', checkedAt: NOW.toISOString(), complete: true,
  items: [{id: 'neg_case', publication: 'published', featureEnabled: true, competencies: ['negotiation']}, {id: 'data_case', publication: 'published', featureEnabled: true, competencies: ['data']}]}, 'personal', NOW);
const projection = projectPositionRoutes({summary: competencyProfile(evidence, current, NOW), currentProfile: current, targetProfiles: [lead, analyst],
  candidateActivityKeys: ['neg_case', 'data_case'], catalog});

test('goal view separates position, goal and alternatives', () => {
  const c = careerLive(projection, 'team_lead');
  assert.equal(c.currentPosition, 'agent'); assert.equal(c.goal.positionKey, 'team_lead');
  assert.deepEqual(c.alternatives.map(a => a.positionKey), ['analyst']);
  assert.ok(c.goal.acquired.includes('communication'));
  assert.ok(!c.goal.pending.some(p => p.key === 'communication'));
  assert.deepEqual(c.guarantees, {hypothetical: true, promisesPromotion: false, predictsHiring: false, awardsCompetency: false});
});
test('30/60/90 plan sequences only existing gaps and catalog activities, without repeats', () => {
  const c = careerLive(projection, 'team_lead');
  assert.deepEqual(c.plan.map(s => s.window), [30, 60, 90]);
  const planned = c.plan.flatMap(s => s.competencies).sort();
  assert.deepEqual(planned, c.goal.pending.map(p => p.key).sort());
  const acts = c.plan.flatMap(s => s.activities);
  assert.equal(new Set(acts).size, acts.length);
  assert.ok(acts.every(a => ['neg_case', 'data_case'].includes(a)));
  assert.ok(c.plan[1].competencies.includes('negotiation')); // 1 evidence → insufficient → 60 days
});
test('rejects unknown goals and foreign projections', () => {
  assert.throws(() => careerLive(projection, 'ceo'), /INVALID_CAREER_GOAL/);
  assert.throws(() => careerLive({kind: 'x'}, 'team_lead'), /INVALID_CAREER_PROJECTION/);
});
test('evidence classes reuse isValidated; only human validations are SkillProof-eligible', () => {
  assert.equal(classifyEvidence(evidence[0]), 'human_validation');
  assert.equal(classifyEvidence(evidence[4]), 'learning_evidence');
  assert.equal(skillProofEligible(ev({data: 3}, {critical_errors: ['x']})), false);
  const s = summarizeEvidenceClasses({evidence: [...evidence, ev({data: 2}, {independent_key: 'k1'})], completedSimulations: null, certificates: 2});
  assert.deepEqual(s.counts, {simulation: null, learning_evidence: 1, human_validation: 5, formal_certification: 2});
  assert.equal(s.skillProofCases, 4); // k1 counted once
  assert.deepEqual(EVIDENCE_CLASS_ORDER, ['simulation', 'learning_evidence', 'human_validation', 'formal_certification']);
  assert.equal(summarizeEvidenceClasses({evidence: [], completedSimulations: -3, certificates: 0}).counts.simulation, 0);
});
test('flag defaults off', () => {
  assert.equal(evolutionCareerEnabled({}), false);
  assert.equal(evolutionCareerEnabled({CODEZERO_EVOLUTION_CAREER: '1'}), true);
});
function shape(v) { return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v; }
function strings(v, path = '') { return typeof v === 'string' ? [[path, v]] : Object.entries(v).flatMap(([k, x]) => strings(x, path + '.' + k)); }
test('translation coverage for career copy and ladder steps in es/en/pt/fr', () => {
  const es = careerLiveCopy('es');
  for (const l of ['en', 'pt', 'fr']) {
    const c = careerLiveCopy(l);
    assert.deepEqual(shape(c), shape(es), l);
    const esMap = new Map(strings(es));
    for (const [p, v] of strings(c)) {
      assert.ok(v.trim(), l + p);
      assert.deepEqual(v.match(/\{\d\}/g) ?? [], esMap.get(p).match(/\{\d\}/g) ?? [], l + p);
      assert.doesNotMatch(v, /\bbeta\b/i, l + p);
    }
    for (const step of CAREER_STEPS) assert.ok(careerStepLabel(l, step).trim());
  }
  assert.equal(careerStepLabel('en', 'Senior'), 'Senior');
  assert.equal(careerStepLabel('en', 'Dirección'), 'Leadership');
});
test('page is flag-gated, owner-scoped, user-session only, with explicit disclaimers', () => {
  const src = readFileSync(new URL('../app/mi-carrera/page.tsx', import.meta.url), 'utf8');
  assert.match(src, /evolutionCareerEnabled\(\)/);
  assert.match(src, /session\.user\.id!==account\.user\.id/);
  assert.match(src, /readTrainingPerson\(session,account\.user\.id/);
  assert.doesNotMatch(src, /createAdmin|service_role/);
  assert.match(src, /t\.disclaimer/);
  assert.ok(MATRIX_REVISION);
});
test('F3: agreed development-plan goals use canonical progress; commented plans and other people excluded', async () => {
  const {activePlanGoals} = await import('../lib/evolution/career-live.ts');
  const plan = (id, extra) => ({id, organization_id: 'o', user_id: USER, proposed_by: 'lead', goals: [{key: 'communication', target: 3, baseline: 0, activity: 'x'}, {key: 'negotiation', target: 3, baseline: 0, activity: 'y'}],
    due_at: '2026-10-01T00:00:00Z', state: 'accepted', revision: 1, history: [], created_at: '2026-09-01T00:00:00Z', updated_at: '2026-09-01T00:00:00Z', ...extra});
  const summary = competencyProfile(evidence, current, NOW);
  const goals = activePlanGoals([plan('p1'), plan('p2', {state: 'commented'}), plan('p3', {user_id: 'other'})], USER, summary, NOW);
  assert.deepEqual(goals.map(g => [g.planId, g.key, g.met, g.overdue]), [['p1', 'communication', true, false], ['p1', 'negotiation', false, true]]);
});
