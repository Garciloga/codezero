import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewProgressFixture} from './helpers/review-progress-fixture.mjs';

test('review progress keeps stage order, repeated actions, names, decisions and escaped feedback', () => {
  const x = reviewProgressFixture({count: 3, votesPerStage: 2});
  const repeated = {...x.votes[0], id: 'repeated-vote'};
  x.votes.push(repeated, {id: 'foreign', submission_id: 'not-visible', stage_index: 0, feedback: 'DO_NOT_RENDER'},
    {id: 'out-of-stage', submission_id: 'submission-0', stage_index: 7, feedback: 'DO_NOT_RENDER'});
  Object.freeze(x.votes); Object.freeze(x.runs);
  const html = x.render();
  for (const label of ['Aprobación completa', 'Cambios solicitados', 'En revisión', 'paso actual', 'completado', 'en espera', 'manager-b', 'Responsable', 'Aprobó', 'Solicitó cambios']) assert.ok(html.includes(label), label);
  assert.ok(!html.includes('DO_NOT_RENDER'));
  assert.ok(html.indexOf('Feedback 0-0-0') < html.indexOf('Feedback 0-0-1'));
  assert.equal((html.match(/Feedback 0-0-0/g) ?? []).length, 2);
  assert.ok(html.includes('&lt;dato ficticio &amp; protegido&gt;'));
});

test('empty runs skip vote indexing and default/empty votes preserve progress', () => {
  const x = reviewProgressFixture({count: 1});
  assert.equal(x.render({runs: []}), ''); assert.equal(x.inspections(), 0);
  for (const votes of [[], undefined]) {
    const html = x.render({votes}); assert.ok(html.includes('Aprobación de mis proyectos'));
    assert.ok(!html.includes('Feedback'));
  }
});

test('large review histories inspect each vote submission ID once and retain every action', () => {
  const x = reviewProgressFixture(); const html = x.render();
  assert.equal(x.votes.length, 6000); assert.equal(x.inspections(), 6000);
  assert.equal((html.match(/Feedback /g) ?? []).length, 6000);
});
