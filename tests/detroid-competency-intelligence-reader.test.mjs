import test from 'node:test';
import assert from 'node:assert/strict';
import {readPositionRoutes, readCompetencyEvolution, readDevelopmentPlanDraft, latestJobProfiles} from '../lib/detroid/competency-intelligence-reader.ts';
import {competencyEvolution} from '../lib/detroid/competency-evolution.ts';
import {createCompetencyCatalogPort} from '../lib/detroid/competency-catalog-port.ts';
import {DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
import {validDevelopmentGoals} from '../lib/development-plan.ts';
import {TRAINING_ACTIVITIES} from '../lib/role-training-content.ts';

const U = '00000000-0000-4000-8000-000000000001', MGR = '00000000-0000-4000-8000-000000000002', OUT = '00000000-0000-4000-8000-000000000003';
const ORG = '00000000-0000-4000-8000-000000000011';
const NOW = new Date('2026-10-27T20:00:00.000Z');
const prof = (k, version = 1) => ({...structuredClone(DEFAULT_JOB_PROFILES.find(p => p.position_key === k)), version});
let n = 0;
const ev = (at, scores, extra = {}) => ({id: 'e' + (++n), submission_id: null, user_id: U, organization_id: ORG, activity_key: 'a' + n, independent_key: 'k' + n,
  kind: 'project', competency_scores: scores, assistance: 'independent', review_source: 'manager', observed_at: at, reevaluation_of: null,
  critical_errors: [], feedback: null, approval_submission_id: null, ...extra});

// Same query-transport fixture style as tests/detroid-training-reader.test.mjs (filters, ordering,
// pagination, injected errors). It does not certify Postgres/RLS.
function fixture() {
  const tables = {
    organization_memberships: [{organization_id: ORG, user_id: U, active: true, learning_position_key: 'customer_success'},
      {organization_id: ORG, user_id: MGR, active: true, learning_position_key: 'manager_team_lead'}],
    organizations: [{id: ORG, active: true}], profiles: [{id: U, learning_position_key: 'customer_success'}],
    learning_evidence_history: [
      ev('2026-08-05T00:00:00.000Z', {communication: 3, negotiation: 2}), ev('2026-08-12T00:00:00.000Z', {communication: 3, negotiation: 2}),
      ev('2026-09-20T00:00:00.000Z', {communication: 3, negotiation: 2}), ev('2026-09-25T00:00:00.000Z', {planning: 3}),
      ev('2026-09-01T00:00:00.000Z', {data: 3}, {organization_id: '00000000-0000-4000-8000-000000000099'})], // other org: never returned
    learning_job_profiles: [prof('customer_success', 1), prof('customer_success', 2), prof('account_manager', 1), prof('project_manager', 1)],
  };
  const calls = [], errors = new Set();
  const supabase = {from(table) {
    const call = {table, filters: [], orders: [], range: null}; calls.push(call);
    const execute = () => {
      if (errors.has(table)) return {data: null, error: Error('provider failure')};
      let rows = tables[table].filter(row => call.filters.every(([k, v]) => row[k] === v));
      rows = [...rows].sort((a, b) => { for (const [k, asc] of call.orders) { if (a[k] === b[k]) continue; return (a[k] < b[k] ? -1 : 1) * (asc ? 1 : -1); } return 0; });
      if (call.range) rows = rows.slice(call.range[0], call.range[1] + 1);
      return {data: structuredClone(rows), error: null};
    };
    const q = {select() { return q; }, eq(k, v) { call.filters.push([k, v]); return q; }, is(k, v) { return q.eq(k, v); },
      order(k, {ascending = true} = {}) { call.orders.push([k, ascending]); return q; }, range(a, b) { call.range = [a, b]; return q; },
      async maybeSingle() { const r = execute(); return {...r, data: r.data?.[0] ?? null}; },
      then(res, rej) { return Promise.resolve(execute()).then(res, rej); }};
    return q;
  }};
  return {tables, calls, errors, session: user => ({supabase, user: {id: user}, profile: {id: user, status: 'active'}})};
}
const catalog = () => createCompetencyCatalogPort({organizationId: ORG, revision: 'c1', checkedAt: '2026-10-27T19:59:50.000Z', complete: true,
  items: [{id: 'negotiation_lab', publication: 'published', featureEnabled: true, competencies: ['negotiation', 'planning']}]}, ORG, NOW);

test('latestJobProfiles keeps the newest published version per position', () => {
  const m = latestJobProfiles([prof('customer_success', 1), prof('customer_success', 3), prof('account_manager', 2)]);
  assert.equal(m.get('customer_success').version, 3); assert.equal(m.size, 2);
});
test('position routes: own data through the existing reader, latest profile versions', async () => {
  const f = fixture();
  const r = await readPositionRoutes(f.session(U), {userId: U, organizationId: ORG, targetPositionKeys: ['account_manager'],
    candidateActivityKeys: ['negotiation_lab'], catalog: catalog(), now: NOW});
  assert.equal(r.currentPosition.profileVersion, 2); // customer_success v2, not v1
  assert.equal(r.routes[0].positionKey, 'account_manager');
  assert.deepEqual(r.routes[0].opportunities.map(o => o.activityKey), ['negotiation_lab']);
  assert.ok(f.calls.some(c => c.table === 'learning_evidence_history' && c.filters.some(([k, v]) => k === 'organization_id' && v === ORG)));
  await assert.rejects(readPositionRoutes(f.session(U), {userId: U, organizationId: ORG, targetPositionKeys: ['astronaut'],
    candidateActivityKeys: [], catalog: catalog(), now: NOW}), /INVALID_POSITION_TARGETS/);
});
test('owner-private projections: another user gets null and nothing is queried', async () => {
  const f = fixture();
  assert.equal(await readPositionRoutes(f.session(MGR), {userId: U, organizationId: ORG, targetPositionKeys: ['account_manager'],
    candidateActivityKeys: [], catalog: catalog(), now: NOW}), null);
  assert.equal(await readCompetencyEvolution(f.session(MGR), {userId: U, organizationId: ORG, fromMonth: '2026-08', toMonth: '2026-10', now: NOW}), null);
  assert.equal(f.calls.length, 0);
});
test('evolution equals the pure projection over the reader\'s canonical evidence; other-org rows never enter', async () => {
  const f = fixture();
  const r = await readCompetencyEvolution(f.session(U), {userId: U, organizationId: ORG, fromMonth: '2026-08', toMonth: '2026-10', now: NOW});
  const expected = competencyEvolution({scope: {userId: U, organizationId: ORG}, evidence: f.tables.learning_evidence_history.filter(e => e.organization_id === ORG),
    profile: prof('customer_success', 2), fromMonth: '2026-08', toMonth: '2026-10', now: NOW});
  assert.deepEqual(r, expected);
  assert.equal(r.series.find(s => s.key === 'data').status, 'no_evidence');
  assert.deepEqual(r.series.find(s => s.key === 'communication').points.map(p => p.level), [0, 3, 3]);
});
test('plan draft for a member (RLS decides access) produces goals the plan API accepts', async () => {
  const f = fixture();
  const d = await readDevelopmentPlanDraft(f.session(MGR), {userId: U, organizationId: ORG, targetPositionKey: 'account_manager',
    activities: TRAINING_ACTIVITIES.map(a => ({key: a.key, competencies: a.competencies})), catalog: catalog(), now: NOW});
  assert.equal(d.status, 'drafted'); assert.ok(validDevelopmentGoals(d.goals));
  assert.equal(d.rationale[0].targetPosition, 'account_manager');
});
test('non-member actor gets null; provider errors fail closed', async () => {
  const f = fixture();
  assert.equal(await readDevelopmentPlanDraft(f.session(OUT), {userId: U, organizationId: ORG, targetPositionKey: null, activities: [], catalog: catalog(), now: NOW}), null);
  f.errors.add('learning_evidence_history');
  await assert.rejects(readCompetencyEvolution(f.session(U), {userId: U, organizationId: ORG, fromMonth: '2026-08', toMonth: '2026-10', now: NOW}), /TRAINING_DATA_UNAVAILABLE/);
});
