import test from 'node:test';
import assert from 'node:assert/strict';
import {trainingFixture, org, user} from './helpers/training-page-fixture.mjs';
const tick = () => new Promise(resolve => setImmediate(resolve));

test('training authorizes the person before starting the five independent page reads', async t => {
  let releasePerson, releaseCertificate;
  const person = new Promise(resolve => {releasePerson = resolve;}), certificate = new Promise(resolve => {releaseCertificate = resolve;});
  t.after(() => {releasePerson(); releaseCertificate();});
  const x = trainingFixture({wait: q => q.table === 'person' ? person : q.table === 'certificates' ? certificate : Promise.resolve()});
  const pending = x.render(); await tick(); await tick();
  assert.deepEqual(x.calls.map(q => q.table), ['organization_memberships']);
  releasePerson(); await tick(); await tick();
  assert.equal(x.calls.length, 6);
  releaseCertificate(); const html = await pending;
  assert.ok(html.includes('Diploma registrado'));
  assert.equal(x.props.milestone.kind, 'approved');
  assert.equal(x.props.reviews.runs.length, 1); assert.equal(x.props.reviews.votes.length, 1);
  assert.equal(x.props.reinforcement.records.length, 1);
  assert.equal(x.props.competencies.org, org);
  for (const q of x.calls.filter(q => ['learning_assignments', 'learning_project_review_runs', 'learning_project_review_votes'].includes(q.table))) {
    assert.ok(q.filters.some(f => f.column === 'organization_id' && f.value === org));
    assert.ok(q.filters.some(f => ['user_id', 'learner_id'].includes(f.column) && f.value === user));
  }
});

test('training rejects missing session/membership/person and respects the assigned-position guard', async () => {
  for (const [options, message, maxReads] of [
    [{enabled: false}, 'NOT_FOUND', 0], [{authenticated: false}, 'REDIRECT:/login', 0],
    [{member: false}, 'NOT_FOUND', 1], [{person: false}, 'NOT_FOUND', 1],
    [{lock: true}, 'NOT_FOUND', 2], [{lock: true, assigned: true}, 'REDIRECT:/positions', 2],
  ]) {
    const x = trainingFixture(options); await assert.rejects(x.render(), new RegExp(message));
    assert.equal(x.calls.length, maxReads); assert.ok(!x.calls.some(q => q.table === 'certificates'));
  }
});

test('training skips conditional reads, rejects unavailable routes and retains review pagination', async () => {
  const personal = trainingFixture({personal: true, diploma: false}); await personal.render();
  assert.ok(!personal.calls.some(q => ['organization_memberships', 'certificates', 'learning_assignments'].includes(q.table)));
  for (const q of personal.calls) assert.ok(!q.filters.some(f => f.column === 'organization_id'));
  for (const params of [{route: 'unknown'}, {activity: 'unknown'}]) {
    const invalid = trainingFixture({params}); await assert.rejects(invalid.render(), /NOT_FOUND/);
    assert.deepEqual(invalid.calls.map(q => q.table), ['organization_memberships']);
  }
  const large = trainingFixture({reviewRows: 501}); await large.render();
  assert.equal(large.props.reviews.runs.length, 501); assert.equal(large.props.reviews.votes.length, 501);
  for (const table of ['learning_project_review_runs', 'learning_project_review_votes']) {
    assert.deepEqual(large.calls.filter(q => q.table === table).map(q => q.range), [[0, 499], [500, 999]]);
  }
});

test('training retains fatal data/review errors and the optional reinforcement fallback', async () => {
  for (const [errorTable, message] of [['certificates', 'TRAINING_DATA_UNAVAILABLE'], ['learning_practice_submissions', 'TRAINING_DATA_UNAVAILABLE'],
    ['learning_project_review_runs', 'PROJECT_APPROVAL_UNAVAILABLE'], ['learning_project_review_votes', 'PROJECT_APPROVAL_UNAVAILABLE']]) {
    const x = trainingFixture({errorTable}); await assert.rejects(x.render(), new RegExp(message));
  }
  const optional = trainingFixture({errorTable: 'learning_assignments'}); await optional.render();
  assert.equal(optional.props.reinforcement, undefined); assert.equal(optional.props.reviews.runs.length, 1);
});


test('training history downloads only IDs while retaining its own-user scope and 1000-row display cap', async () => {
  const x = trainingFixture({submissionRows: 1200, projectSubmissions: true});
  const html = await x.render(); assert.ok(html.includes('1000 entregas registradas en tu historial.'));
  assert.equal(x.transferredSubmissions.length, 1000);
  assert.ok(x.transferredSubmissions.every(row => Object.keys(row).join(',') === 'id' && row.id !== 'foreign-submission'));
});
