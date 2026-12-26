import test from 'node:test';
import assert from 'node:assert/strict';
import {teamRecommendationProjection, teamRecommendationService, TEAM_RECOMMENDATIONS_CONTRACT} from '../lib/detroid/enterprise/team-recommendations.ts';

const NOW = '2026-11-20T00:00:00.000Z';
const members = Array.from({length: 20}, (_, i) => 'user_' + (i + 1));
function review(status, actions) {
  return {outcome: status, reviewerId: 'reviewer_1', reviewedAt: '2026-10-20T00:00:00.000Z', notes: 'Fictional private notes.',
    rubricFindings: [], learningNotes: ['private learning note'],
    developmentActions: actions.map(k => ({activityKey: k, rationale: 'private rationale for ' + k}))};
}
function fixture(org = 'org_a', team = 'team_a') {
  // 12 reviewed people: 6 suggested "handoffs", 3 "negotiation" (k-unsafe), all 12 "escalation" (100% -> suppressed).
  const submissions = members.slice(0, 12).map((u, i) => {
    const acts = ['escalation'];
    if (i < 6) acts.push('handoffs');
    if (i < 3) acts.push('negotiation');
    return {participantId: u, revision: 2, status: i % 4 === 0 ? 'needs_changes' : 'reviewed', submittedAt: '2026-10-10T00:00:00.000Z',
      deliverables: [], review: review(i % 4 === 0 ? 'needs_changes' : 'reviewed', acts)};
  });
  submissions.push({participantId: 'user_13', revision: 1, status: 'submitted', submittedAt: '2026-10-10T00:00:00.000Z', deliverables: [], review: null});
  return {organizationId: org, teamId: team, cohortMonth: '2026-10', sealedAt: '2026-11-01T00:00:00.000Z', activeTeamMemberIds: members,
    evaluations: [{organizationId: org, teamId: team, assignmentId: 'assignment_1', revision: 1, audit: [], requests: {}, submissions}]};
}
const ACTIVE = new Set(['handoffs', 'negotiation', 'escalation']);
const project = (f = fixture(), active = ACTIVE) => teamRecommendationProjection(f, active, 'org_a', 'team_a', '2026-10', NOW);

test('releases only k-safe coarse shares and leaks no people, notes or counts', () => {
  const r = project();
  assert.equal(r.contract, TEAM_RECOMMENDATIONS_CONTRACT);
  assert.equal(r.status, 'released');
  assert.deepEqual(r.items, [{activityKey: 'handoffs', share: {percent: 50, status: 'released'}}]);
  const json = JSON.stringify(r);
  for (const secret of ['user_', 'reviewer_1', 'assignment_1', 'private', 'negotiation', 'escalation']) assert.ok(!json.includes(secret), secret);
  assert.deepEqual(r.guarantees, {requiresHumanDecision: true, assignsActivity: false, enrollsUsers: false,
    awardsCompetency: false, isEmploymentEvaluation: false, simulationOnly: true});
});
test('withdrawn catalog activity is never suggested', () => {
  const r = project(fixture(), new Set(['negotiation', 'escalation']));
  assert.equal(r.status, 'suppressed'); assert.deepEqual(r.items, []);
});
test('small reviewed population suppresses everything', () => {
  const f = fixture(); f.evaluations[0].submissions = f.evaluations[0].submissions.slice(0, 8);
  assert.equal(project(f).status, 'suppressed');
});
test('departed members are not counted as current team', () => {
  const f = fixture(); f.activeTeamMemberIds = members.slice(6); // the 6 "handoffs" people left
  assert.equal(project(f).status, 'suppressed');
});
test('cross-organization or cross-team evaluation aborts instead of filtering', () => {
  for (const [k, v] of [['organizationId', 'org_b'], ['teamId', 'team_b']]) {
    const f = fixture(); f.evaluations[0][k] = v;
    assert.throws(() => project(f), /SOURCE_INVALID/);
  }
});
test('self-review, mismatched outcome and review on submitted are rejected', () => {
  let f = fixture(); f.evaluations[0].submissions[1].review.reviewerId = 'user_2';
  assert.throws(() => project(f), /SOURCE_INVALID/);
  f = fixture(); f.evaluations[0].submissions[1].review.outcome = 'needs_changes';
  assert.throws(() => project(f), /SOURCE_INVALID/);
  f = fixture(); f.evaluations[0].submissions[12].review = review('reviewed', ['handoffs']);
  assert.throws(() => project(f), /SOURCE_INVALID/);
});
test('unsealed period and late-sealed snapshot are refused', () => {
  assert.throws(() => teamRecommendationProjection(fixture(), ACTIVE, 'org_a', 'team_a', '2026-10', '2026-10-30T00:00:00.000Z'), /NOT_SEALED/);
  const f = fixture(); f.sealedAt = '2026-10-15T00:00:00.000Z';
  assert.throws(() => project(f), /SOURCE_INVALID/);
});

function access(grants) {
  let calls = 0;
  return {calls: () => calls, async loadAccessSnapshot(userId, organizationId) {
    calls++;
    const g = typeof grants === 'function' ? grants(calls) : grants;
    return {profile: {id: userId, status: 'active'}, organization: {id: organizationId, active: true},
      membership: {userId, organizationId, role: 'manager', active: true}, laboratoryGrants: g};
  }};
}
const reviewGrant = (teamId = 'team_a') => [{userId: 'mgr_1', organizationId: 'org_a', permission: 'review', teamId, active: true}];
const deps = (acc, f = fixture()) => ({access: acc, clock: () => NOW,
  source: {async getSealedTeamReviews(o, t, m) { return o === f.organizationId && t === f.teamId && m === f.cohortMonth ? f : null; }},
  catalog: {async findActivity(key) { return ACTIVE.has(key) ? {key, active: true} : null; }}});

test('service requires team-scoped review grant; read grant or another team is denied', async () => {
  const ok = await teamRecommendationService(deps(access(reviewGrant()))).report('mgr_1', 'org_a', 'team_a', '2026-10');
  assert.equal(ok.items[0].activityKey, 'handoffs');
  await assert.rejects(teamRecommendationService(deps(access([{...reviewGrant()[0], permission: 'read'}]))).report('mgr_1', 'org_a', 'team_a', '2026-10'), /NOT_FOUND/);
  await assert.rejects(teamRecommendationService(deps(access(reviewGrant('team_b')))).report('mgr_1', 'org_a', 'team_a', '2026-10'), /NOT_FOUND/);
});
test('revocation between read and response blocks the report', async () => {
  const acc = access(n => n === 1 ? reviewGrant() : []);
  await assert.rejects(teamRecommendationService(deps(acc)).report('mgr_1', 'org_a', 'team_a', '2026-10'), /NOT_FOUND/);
  assert.equal(acc.calls(), 2);
});
test('catalog outage fails closed', async () => {
  const d = deps(access(reviewGrant())); d.catalog = {async findActivity() { throw new Error('down'); }};
  await assert.rejects(teamRecommendationService(d).report('mgr_1', 'org_a', 'team_a', '2026-10'), /UNAVAILABLE/);
});
