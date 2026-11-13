import assert from 'node:assert/strict';
import {pocketFixture, prismaFixture, waveCount} from '../tests/helpers/pocket-prisma-fixtures.mjs';

if (!process.env.GARCILOGA_LOADER_BASELINE_ROOT) throw Error('GARCILOGA_LOADER_BASELINE_ROOT is required');
process.env.CODEZERO_PRISMA_ANALYTICS = '1'; // Only this local comparison process.
for (const make of [pocketFixture, prismaFixture]) {
  const before = await waveCount(wait => make({baseline: true, wait}));
  const after = await waveCount(wait => make({wait}));
  assert.deepEqual(after.result, before.result);
  assert.equal(before.waves, 4); assert.equal(after.waves, 2);
  assert.equal(after.x.calls.length, before.x.calls.length);
  if (make === pocketFixture) assert.deepEqual(after.x.props, before.x.props);
  console.log(JSON.stringify({loader: make.name, beforeWaves: before.waves, afterWaves: after.waves,
    queries: after.x.calls.length, sameOutput: true, scope: 'mocked outer dependency stages, not network latency'}));
}
const before = prismaFixture({baseline: true, count: 200, perPerson: 50});
const previous = await before.render(), beforeInspections = before.inspections();
const after = prismaFixture({count: 200, perPerson: 50});
const current = await after.render(), afterInspections = after.inspections();
assert.deepEqual(current, previous);
assert.equal(after.calls.length, before.calls.length);
assert.equal(beforeInspections, 2010000); assert.equal(afterInspections, 10000);
console.log(JSON.stringify({loader: 'Prisma evidence assembly', people: 200, evidenceRows: 10000,
  beforeUserIdInspections: beforeInspections, afterUserIdInspections: afterInspections,
  sameOutput: true, scope: 'instrumented property reads after mocked transport; excludes SQL and domain projections'}));
