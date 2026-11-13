import test from 'node:test';
import assert from 'node:assert/strict';
import {toTeamPeople} from '../lib/home-team-people.ts';
import {homePeopleFixture} from './helpers/home-team-people-fixture.mjs';

test('home keeps people order, first matching row, scope and existing evidence rules', () => {
  const x = homePeopleFixture(3);
  x.insight.rows.reverse(); x.insight.rows.push({...x.insight.rows[2], percent: 99});
  x.people.push({user_id: 'not-in-insights', display_name: 'Excluded'});
  Object.freeze(x.people); Object.freeze(x.insight.rows);
  const result = toTeamPeople(x.people, x.insight);
  assert.deepEqual(result.map(p => p.user_id), ['person-0', 'person-1', 'person-2']);
  assert.equal(result[0].percent, 0); assert.equal(result[0].alert, 'Revisión pendiente');
  assert.equal(result[0].job_title, null); assert.equal(result[0].overdue, 2);
  assert.equal(result[0].strongest, 'Comunicación'); assert.equal(result[0].weakest, 'Planificación');
  assert.deepEqual(result[0].competencies, [{name: 'Competencia con evidencia', score: 75}]);
});

test('home retains unavailable/empty data behavior without inventing progress', () => {
  const x = homePeopleFixture(1); x.insight.rows[0].percent = null;
  x.insight.rows[0].strengths = []; x.insight.rows[0].gaps = [];
  x.insight.errors = ['assignments'];
  const [person] = toTeamPeople(x.people, x.insight);
  assert.equal(person.percent, null); assert.equal(person.overdue, 0);
  assert.equal(person.strongest, null); assert.equal(person.weakest, null);
  assert.deepEqual(toTeamPeople([], {get rows() {throw Error('empty people must skip rows');}}), []);
  assert.deepEqual(toTeamPeople(x.people, {rows: [], errors: []}), []);
});

test('home builds a local linear index and does not retain an earlier request', () => {
  const x = homePeopleFixture(); assert.equal(toTeamPeople(x.people, x.insight).length, 1000);
  assert.ok(x.inspections() <= x.insight.rows.length * 2, 'row-ID work stays linear');
  const fresh = homePeopleFixture(1); fresh.insight.rows[0].percent = 42;
  assert.equal(toTeamPeople(fresh.people, fresh.insight)[0].percent, 42);
});
