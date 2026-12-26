import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mobilityFit, positionCounts } from '../lib/expansion/internal-mobility.mjs';
test('5.3 counts hide small groups and never name people', () => {
  assert.deepEqual(positionCounts(['a', 'a', 'b', 'a', null, '']), [{ key: 'a', people: 3 }, { key: 'b', people: null }]);
});
test('5.3 fit is a coverage label, not a probability', () => {
  assert.equal(mobilityFit(0, 0), 'no_profile'); assert.equal(mobilityFit(4, 5), 'close'); assert.equal(mobilityFit(1, 2), 'building'); assert.equal(mobilityFit(1, 5), 'far');
  const page = fs.readFileSync('app/growth/mobility/page.tsx', 'utf8');
  assert.match(page, /no son vacantes, no predice contrataciones/);
  assert.doesNotMatch(page, /display_name|full_name|email/);
});
