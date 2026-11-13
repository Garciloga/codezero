import assert from 'node:assert/strict';
import {leaveCyclePaginationFixture} from '../tests/helpers/leave-cycle-pagination-fixture.mjs';

const baseline = process.argv[2];
if (!baseline) throw Error('Usage: node scripts/compare-leave-cycle-pagination.mjs <baseline-cycles-server.ts>');
for (const entries of [12, 2101]) {
  const x = await leaveCyclePaginationFixture({entries});
  try {
    const before = await x.readFrom(baseline), beforeQueries = x.requests.length;
    const after = await x.read(), afterQueries = x.requests.length - beforeQueries;
    if (entries === 12) assert.deepEqual(after, before);
    else {assert.equal(before.ledger.available, 1000); assert.equal(after.ledger.available, 2097.25);}
    console.log(JSON.stringify({entries, identicalBelowCap: entries === 12, beforeQueries, afterQueries,
      ledgerBefore: before.ledger, ledgerAfter: after.ledger}));
  } finally {await x.db.close();}
}
