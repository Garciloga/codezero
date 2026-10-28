import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {COMPETENCY_PRESENTATION_CONTRACTS} from '../lib/detroid/presentation-contracts.ts';
import {createCompetencyCatalogPort, COMPETENCY_CATALOG_PORT_CONTRACT} from '../lib/detroid/competency-catalog-port.ts';

const root = new URL('../', import.meta.url);
const squash = s => s.replace(/\s+/g, '');
test('every entry points at a real export and payload type', () => {
  const ids = new Set();
  for (const c of COMPETENCY_PRESENTATION_CONTRACTS) {
    assert.ok(!ids.has(c.id), c.id); ids.add(c.id);
    const [file, fn] = c.producer.split('#');
    assert.ok(existsSync(new URL(file, root)), file);
    const src = readFileSync(new URL(file, root), 'utf8');
    assert.match(src, new RegExp('export (async )?function ' + fn + '\\b'), c.producer);
    if (!c.payloadType.startsWith('ReturnType')) assert.match(src, new RegExp('export type ' + c.payloadType.replace('[]', '') + '\\b'), c.payloadType);
    assert.ok(c.privacy.length && c.presentation.length, c.id);
  }
});
test('contractVersion entries are really emitted by their producers (and discriminators match)', () => {
  for (const c of COMPETENCY_PRESENTATION_CONTRACTS.filter(x => x.versioning.kind === 'contract_version')) {
    const src = squash(readFileSync(new URL(c.producer.split('#')[0], root), 'utf8'));
    const v = c.versioning;
    // Accept a literal, or a named constant whose declared value is exactly v.value.
    const named = [...src.matchAll(/contractVersion:([A-Z_]+)/g)].map(m => m[1]);
    const constOk = named.some(name => {
      const file = c.producer.split('#')[0];
      const files = [file, 'lib/detroid/competency-view.ts'].map(p => squash(readFileSync(new URL(p, root), 'utf8')));
      return files.some(f => f.includes(`exportconst${name}=${v.value}asconst`));
    });
    assert.ok(src.includes(`contractVersion:${v.value}`) || constOk, c.id);
    if (v.discriminator) assert.ok(src.includes(`kind:'${v.discriminator}'`), c.id);
  }
});
test('catalog port contract matches the live value', () => {
  const port = createCompetencyCatalogPort({organizationId: 'org_a', revision: 'r1', checkedAt: '2026-10-27T20:00:00.000Z', complete: true,
    items: [{id: 'a', publication: 'published', featureEnabled: true, competencies: ['data']}]}, 'org_a', new Date('2026-10-27T20:00:30.000Z'));
  assert.equal(port.resolve('a').contract, COMPETENCY_CATALOG_PORT_CONTRACT);
  assert.equal(COMPETENCY_PRESENTATION_CONTRACTS.find(c => c.id === 'competencies.catalog-port').versioning.value, COMPETENCY_CATALOG_PORT_CONTRACT);
});
test('unversioned outputs are explicit gaps', () => {
  assert.deepEqual(COMPETENCY_PRESENTATION_CONTRACTS.filter(c => c.versioning.kind === 'unversioned').map(c => c.id),
    ['competencies.learning-recommendations', 'competencies.decision-signals', 'competencies.reviewed-links']);
});
