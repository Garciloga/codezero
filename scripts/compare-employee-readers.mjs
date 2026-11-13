import assert from 'node:assert/strict';
import {trainingReaderFixture, performanceDossierFixture} from '../tests/helpers/employee-reader-fixtures.mjs';
import {waveCount} from '../tests/helpers/pocket-prisma-fixtures.mjs';
if (!process.env.GARCILOGA_EMPLOYEE_READER_BASELINE_ROOT) throw Error('GARCILOGA_EMPLOYEE_READER_BASELINE_ROOT is required');
for (const options of [{}, {personal: true}, {evidenceRows: 501, profileRows: 501}]) {
  const before = await waveCount(wait => trainingReaderFixture({...options, baseline: true, wait}));
  const after = await waveCount(wait => trainingReaderFixture({...options, wait}));
  assert.deepEqual(after.result, before.result); assert.equal(after.x.calls.length, before.x.calls.length);
  assert.equal(before.x.derivations(), 2); assert.equal(after.x.derivations(), 1);
  assert.ok(after.waves < before.waves);
  console.log(JSON.stringify({scope: 'real reader/projections with mocked transport dependency stages', options,
    beforeWaves: before.waves, afterWaves: after.waves, queries: after.x.calls.length, beforeProfileDerivations: 2, afterProfileDerivations: 1, sameOutput: true}));
}
process.env.GARCILOGA_PERFORMANCE_REVIEWS = '1'; // Local comparison process only.
const before = await waveCount(wait => performanceDossierFixture({baseline: true, wait}));
const after = await waveCount(wait => performanceDossierFixture({wait}));
assert.deepEqual(after.result, before.result); assert.equal(after.x.calls.length, before.x.calls.length);
assert.equal(before.waves, 4); assert.equal(after.waves, 2);
console.log(JSON.stringify({scope: 'real performance-dossier reader and projection with mocked data/RPC transport', beforeWaves: 4, afterWaves: 2, queries: after.x.calls.length, sameOutput: true}));
