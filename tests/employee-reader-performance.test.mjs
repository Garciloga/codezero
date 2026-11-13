import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {trainingReaderFixture, performanceDossierFixture, org, actor, subject} from './helpers/employee-reader-fixtures.mjs';
const tick = () => new Promise(resolve => setImmediate(resolve));
const previousFlag = process.env.GARCILOGA_PERFORMANCE_REVIEWS;
before(() => {process.env.GARCILOGA_PERFORMANCE_REVIEWS = '1';});
after(() => {if (previousFlag === undefined) delete process.env.GARCILOGA_PERFORMANCE_REVIEWS; else process.env.GARCILOGA_PERFORMANCE_REVIEWS = previousFlag;});

test('training history and catalog start together only after all membership/position reads', async t => {
  let releaseOrganization, releaseHistory;
  const organization = new Promise(resolve => {releaseOrganization = resolve;}), history = new Promise(resolve => {releaseHistory = resolve;});
  t.after(() => {releaseOrganization(); releaseHistory();});
  const x = trainingReaderFixture({wait: q => q.table === 'organizations' ? organization : q.table === 'learning_evidence_history' ? history : Promise.resolve()});
  const pending = x.render(); await tick(); await tick();
  assert.deepEqual(x.calls.map(q => q.table), ['organization_memberships', 'organizations']);
  releaseOrganization(); await tick(); await tick();
  assert.deepEqual(x.calls.map(q => q.table), ['organization_memberships', 'organizations', 'organization_memberships', 'learning_evidence_history', 'learning_job_profiles']);
  releaseHistory(); const result = await pending;
  assert.equal(x.derivations(), 1); assert.equal(result.competencyView.profileVersion, 2);
  assert.equal(result.competencyView.readAt, '2026-11-11T12:00:00.000Z');
  assert.equal(result.summary.competencies[0].level, result.competencyView.competencies[0].validatedLevel);
});

test('training keeps personal scope, both paginated collections, latest profile and no cross-request cache', async () => {
  const x = trainingReaderFixture({personal: true, evidenceRows: 501, profileRows: 501});
  const result = await x.render(); assert.equal(result.evidence.length, 501); assert.equal(result.profiles.length, 501);
  assert.equal(result.profile.version, 501); assert.equal(x.derivations(), 1);
  for (const table of ['learning_evidence_history', 'learning_job_profiles']) assert.deepEqual(x.calls.filter(q => q.table === table).map(q => q.range), [[0,499],[500,999]]);
  const read = x.calls.find(q => q.table === 'learning_evidence_history');
  assert.ok(read.filters.some(f => f.column === 'organization_id' && f.kind === 'is' && f.value === null));
  assert.ok(read.filters.some(f => f.column === 'user_id' && f.value === actor));
  const count = x.calls.length; await x.render(); assert.equal(x.calls.length, count * 2); assert.equal(x.derivations(), 2);
});

test('training repeats guards and preserves failures, scoped deduplication and future-date exclusion', async () => {
  const revoked = trainingReaderFixture(); await revoked.render(); revoked.rows.organization_memberships[0].active = false;
  const count = revoked.calls.length; assert.equal(await revoked.render(), null); assert.equal(revoked.calls.length, count + 1);
  for (const table of ['organization_memberships', 'organizations', 'learning_evidence_history', 'learning_job_profiles']) {
    const x = trainingReaderFixture({errorTable: table}); await assert.rejects(x.render(), /TRAINING_DATA_UNAVAILABLE/); assert.equal(x.derivations(), 0);
  }
  const x = trainingReaderFixture(); const first = x.rows.learning_evidence_history[0];
  x.rows.learning_evidence_history.push({...first}, {...first, id: 'future', independent_key: 'future', observed_at: '2030-01-01'});
  const result = await x.render(); assert.equal(result.evidence.length, 3); assert.equal(x.derivations(), 1);
  x.rows.learning_evidence_history.push({...first, independent_key: 'corrupt'});
  await assert.rejects(x.render(), /CONFLICTING_EVIDENCE_ID/); assert.equal(x.derivations(), 1);
});

test('performance dossier starts independent dependent reads together after cycles/plans', async t => {
  let releaseCycles, releaseReviews;
  const cycles = new Promise(resolve => {releaseCycles = resolve;}), reviews = new Promise(resolve => {releaseReviews = resolve;});
  t.after(() => {releaseCycles(); releaseReviews();});
  const x = performanceDossierFixture({wait: q => q.table === 'perf_review_cycles' ? cycles : q.table === 'perf_reviews' ? reviews : Promise.resolve()});
  const pending = x.render(); await tick(); await tick(); assert.equal(x.calls.length, 2);
  releaseCycles(); await tick(); await tick(); assert.equal(x.calls.length, 5);
  assert.deepEqual(x.calls.find(q => q.table === 'perf_skills_gap').args, {p_cycle: 'cycle-a', p_subject: subject});
  const query = x.calls.find(q => q.table === 'perf_reviews');
  assert.deepEqual(query.filters.find(f => f.kind === 'in').value, ['self', 'manager']);
  assert.ok(query.filters.some(f => f.column === 'organization_id' && f.value === org));
  releaseReviews(); const result = await pending;
  assert.deepEqual(result.review, {selfSubmitted: true, managerSubmitted: true}); assert.equal(result.plans[0].progress, 50);
  assert.ok(!JSON.stringify(result).includes('private-peer')); assert.ok(!JSON.stringify(result).includes('peer_score'));
});

test('performance feature, organization, active person and role guards precede every read', async () => {
  for (const options of [{workspace: false}, {wrongOrganization: true}, {active: false}, {role: 'learner'}]) {
    const x = performanceDossierFixture(options); assert.equal(await x.render(), null); assert.equal(x.calls.length, 0);
  }
  process.env.GARCILOGA_PERFORMANCE_REVIEWS = '0';
  try {const x = performanceDossierFixture(); assert.equal(await x.render(), null); assert.equal(x.calls.length, 0);}
  finally {process.env.GARCILOGA_PERFORMANCE_REVIEWS = '1';}
});

test('performance conditional reads and unavailable sources retain their distinct contracts', async () => {
  const missing = performanceDossierFixture({errorTable: 'perf_review_cycles'});
  assert.equal(await missing.render(), null); assert.equal(missing.calls.length, 2);
  const noCycles = performanceDossierFixture({noCycles: true}); assert.equal((await noCycles.render()).cycle, null);
  assert.ok(!noCycles.calls.some(q => ['perf_reviews', 'perf_skills_gap'].includes(q.table)));
  const noPlans = performanceDossierFixture({noPlans: true}); assert.deepEqual((await noPlans.render()).plans, []);
  assert.ok(!noPlans.calls.some(q => q.table === 'perf_plan_key_results'));
  for (const errorTable of ['perf_development_plans', 'perf_reviews', 'perf_plan_key_results', 'perf_skills_gap']) {
    const x = performanceDossierFixture({errorTable}); const result = await x.render();
    if (errorTable === 'perf_development_plans') assert.equal(result.plans, null);
    if (errorTable === 'perf_reviews') assert.equal(result.review, null);
    if (errorTable === 'perf_plan_key_results') assert.equal(result.plans[0].progress, null);
    if (errorTable === 'perf_skills_gap') {assert.equal(result.gaps, null); assert.equal(result.gapsIncomplete, true);}
  }
  const rejected = performanceDossierFixture({wait: q => q.table === 'perf_reviews' ? Promise.reject(Error('transport unavailable')) : Promise.resolve()});
  await assert.rejects(rejected.render(), /transport unavailable/);
});
