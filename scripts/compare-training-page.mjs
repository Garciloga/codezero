import assert from 'node:assert/strict';
import {trainingFixture} from '../tests/helpers/training-page-fixture.mjs';
import {waveCount} from '../tests/helpers/pocket-prisma-fixtures.mjs';
if (!process.env.GARCILOGA_TRAINING_BASELINE_ROOT) throw Error('GARCILOGA_TRAINING_BASELINE_ROOT is required');
for (const options of [{}, {diploma: false}, {personal: true, diploma: false}]) {
  const before = await waveCount(wait => trainingFixture({...options, baseline: true, wait}));
  const after = await waveCount(wait => trainingFixture({...options, wait}));
  assert.equal(after.result, before.result); assert.deepEqual(after.x.props, before.x.props);
  assert.equal(after.x.calls.length, before.x.calls.length);
  assert.equal(before.waves - after.waves, options.personal ? 1 : options.diploma === false ? 2 : 3);
  console.log(JSON.stringify({options, beforeWaves: before.waves, afterWaves: after.waves,
    queries: after.x.calls.length, sameHtmlAndProps: true, scope: 'mocked page read dependency waves, includes authorization reads'}));
}
