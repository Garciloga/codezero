import test from 'node:test';
import assert from 'node:assert/strict';
import {createCompetencyCatalogPort, MATRIX_REVISION, COMPETENCY_CATALOG_PORT_CONTRACT} from '../lib/detroid/competency-catalog-port.ts';
import {COMPETENCIES} from '../lib/competency-matrix.ts';

const NOW = new Date('2026-10-27T20:00:00.000Z');
const catalog = (over = {}) => ({organizationId: 'org_a', revision: 'cat_rev_1', checkedAt: '2026-10-27T19:59:30.000Z', complete: true,
  items: [
    {id: 'handoffs', publication: 'published', featureEnabled: true, competencies: ['communication', 'collaboration']},
    {id: 'draft_course', publication: 'draft', featureEnabled: true, competencies: ['planning']},
    {id: 'disabled', publication: 'published', featureEnabled: false, competencies: ['data']},
    {id: 'old', publication: 'archived', featureEnabled: true, competencies: ['data']},
  ], ...over});

test('resolves only published, enabled activities to canonical keys, marked non-evidence', () => {
  const port = createCompetencyCatalogPort(catalog(), 'org_a', NOW);
  assert.equal(port.contract, COMPETENCY_CATALOG_PORT_CONTRACT);
  assert.deepEqual(port.resolve('handoffs'), {contract: COMPETENCY_CATALOG_PORT_CONTRACT, activityKey: 'handoffs',
    competencyKeys: ['collaboration', 'communication'], matrixRevision: MATRIX_REVISION, catalogRevision: 'cat_rev_1',
    kind: 'formative_context', isEvidence: false});
  for (const k of ['draft_course', 'disabled', 'old', 'missing', '__proto__', 'bad key']) assert.equal(port.resolve(k), null, k);
});
test('matrix revision is derived from the canonical matrix, not a copy', () => {
  assert.match(MATRIX_REVISION, /^[0-9a-f]{32}$/);
  const port = createCompetencyCatalogPort(catalog(), 'org_a', NOW);
  for (const k of port.resolve('handoffs').competencyKeys) assert.ok(Object.hasOwn(COMPETENCIES, k));
});
test('off-matrix key anywhere rejects the whole snapshot', () => {
  const c = catalog(); c.items[3] = {...c.items[3], competencies: ['leadership']};
  assert.throws(() => createCompetencyCatalogPort(c, 'org_a', NOW), /INVALID_CATALOG_SNAPSHOT/);
});
test('duplicates, empty competencies and bad publication are rejected', () => {
  for (const mutate of [c => c.items.push({...c.items[0]}), c => { c.items[0].competencies = []; },
    c => { c.items[0].competencies = ['data', 'data']; }, c => { c.items[0].publication = 'live'; }]) {
    const c = catalog(); mutate(c);
    assert.throws(() => createCompetencyCatalogPort(c, 'org_a', NOW), /INVALID_CATALOG_SNAPSHOT/);
  }
});
test('cross-organization, stale, future or incomplete catalog fails closed', () => {
  for (const over of [{organizationId: 'org_b'}, {checkedAt: '2026-10-27T19:50:00.000Z'},
    {checkedAt: '2026-10-27T20:05:00.000Z'}, {complete: false}, {revision: ''}]) {
    assert.throws(() => createCompetencyCatalogPort(catalog(over), 'org_a', NOW), /CATALOG_UNAVAILABLE/, JSON.stringify(over));
  }
});
test('assertCurrent detects matrix or catalog drift before responding', () => {
  const port = createCompetencyCatalogPort(catalog(), 'org_a', NOW);
  port.assertCurrent(MATRIX_REVISION, 'cat_rev_1');
  assert.throws(() => port.assertCurrent('0'.repeat(32), 'cat_rev_1'), /STALE/);
  assert.throws(() => port.assertCurrent(MATRIX_REVISION, 'cat_rev_2'), /STALE/);
});
test('port is frozen and results are defensive copies', () => {
  const port = createCompetencyCatalogPort(catalog(), 'org_a', NOW);
  assert.ok(Object.isFrozen(port));
  port.resolve('handoffs').competencyKeys.push('data');
  assert.deepEqual(port.resolve('handoffs').competencyKeys, ['collaboration', 'communication']);
});
