import test from 'node:test';
import assert from 'node:assert/strict';
import {teamRecommendationProjection, enrichTeamRecommendations, teamRecommendationServiceV2, TEAM_RECOMMENDATIONS_CONTRACT_V2} from '../lib/detroid/enterprise/team-recommendations.ts';
import {createCompetencyCatalogPort, MATRIX_REVISION} from '../lib/detroid/competency-catalog-port.ts';

const NOW = '2026-11-20T00:00:00.000Z';
const members = Array.from({length: 20}, (_, i) => 'user_' + (i + 1));
const facts = () => ({organizationId: 'org_a', teamId: 'team_a', cohortMonth: '2026-10', sealedAt: '2026-11-01T00:00:00.000Z', activeTeamMemberIds: members,
  evaluations: [{organizationId: 'org_a', teamId: 'team_a', assignmentId: 'a1', revision: 1, audit: [], requests: {},
    submissions: members.slice(0, 12).map((u, i) => ({participantId: u, revision: 2, status: 'reviewed', submittedAt: '2026-10-10T00:00:00.000Z', deliverables: [],
      review: {outcome: 'reviewed', reviewerId: 'rev_1', reviewedAt: '2026-10-20T00:00:00.000Z', notes: 'n', rubricFindings: [], learningNotes: [],
        developmentActions: (i < 6 ? ['handoffs'] : []).concat(i < 7 ? ['triage'] : []).map(k => ({activityKey: k, rationale: 'r'}))}}))}]});
const catalog = (org = 'org_a', rev = 'cat_1', triagePub = 'published') => ({organizationId: org, revision: rev, checkedAt: NOW, complete: true, items: [
  {id: 'handoffs', publication: 'published', featureEnabled: true, competencies: ['communication', 'collaboration']},
  {id: 'triage', publication: triagePub, featureEnabled: true, competencies: ['diagnosis']}]});
const v1 = () => teamRecommendationProjection(facts(), new Set(['handoffs', 'triage']), 'org_a', 'team_a', '2026-10', NOW);
const port = (...a) => createCompetencyCatalogPort(catalog(...a), 'org_a', new Date(NOW));

test('v2 adds canonical competencies with provenance; v1 data preserved', () => {
  const r = enrichTeamRecommendations(v1(), port());
  assert.equal(r.contract, TEAM_RECOMMENDATIONS_CONTRACT_V2);
  assert.deepEqual(r.items.map(i => [i.activityKey, i.share.percent, i.competencyKeys]),
    [['triage', 60, ['diagnosis']], ['handoffs', 50, ['collaboration', 'communication']]]);
  assert.equal(r.provenance.matrixRevision, MATRIX_REVISION);
  assert.equal(r.guarantees.awardsCompetency, false);
  assert.ok(!JSON.stringify(r).includes('user_'));
});
test('activity withdrawn in competencias catalog is dropped, not invented', () => {
  const r = enrichTeamRecommendations(v1(), port('org_a', 'cat_1', 'archived'));
  assert.deepEqual(r.items.map(i => i.activityKey), ['handoffs']);
});
test('port from another organization is refused', () => {
  const other = createCompetencyCatalogPort(catalog('org_b'), 'org_b', new Date(NOW));
  assert.throws(() => enrichTeamRecommendations(v1(), other), /PORT_MISMATCH/);
});

function access(revokeAt) {
  let n = 0;
  return {calls: () => n, async loadAccessSnapshot(userId, organizationId) {
    n++;
    return {profile: {id: userId, status: 'active'}, organization: {id: organizationId, active: true},
      membership: {userId, organizationId, role: 'manager', active: true},
      laboratoryGrants: n === revokeAt ? [] : [{userId, organizationId, permission: 'review', teamId: 'team_a', active: true}]};
  }};
}
const deps = (acc, competencyPort = async () => port()) => ({access: acc, clock: () => NOW, competencyPort,
  source: {async getSealedTeamReviews() { return facts(); }},
  catalog: {async findActivity(key) { return {key, active: true}; }}});

test('v2 service end to end with three authorization checks', async () => {
  const acc = access(0);
  const r = await teamRecommendationServiceV2(deps(acc)).report('mgr_1', 'org_a', 'team_a', '2026-10');
  assert.equal(r.items.length, 2); assert.equal(acc.calls(), 3);
});
test('revocation after the competency read blocks the v2 response', async () => {
  await assert.rejects(teamRecommendationServiceV2(deps(access(3))).report('mgr_1', 'org_a', 'team_a', '2026-10'), /NOT_FOUND/);
});
test('competency port outage or stale catalog fails closed', async () => {
  await assert.rejects(teamRecommendationServiceV2(deps(access(0), async () => { throw new Error('x'); })).report('mgr_1', 'org_a', 'team_a', '2026-10'), /UNAVAILABLE/);
  const stale = async () => createCompetencyCatalogPort({...catalog(), checkedAt: '2026-11-19T00:00:00.000Z'}, 'org_a', new Date(NOW));
  await assert.rejects(teamRecommendationServiceV2(deps(access(0), stale)).report('mgr_1', 'org_a', 'team_a', '2026-10'), /UNAVAILABLE/);
});
