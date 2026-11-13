import assert from 'node:assert/strict';
import {leaveRequestPageFixture} from '../tests/helpers/leave-request-page-fixture.mjs';

const readerFile = process.argv[2];
if (!readerFile) throw Error('Usage: node scripts/compare-leave-request-pagination.mjs <baseline-route.ts>');
const before = leaveRequestPageFixture({readerFile}), first = await (await before.get()).json();
const after = leaveRequestPageFixture(), ids = []; let cursor = null, maximumPageRows = 0;
do {
  const response = await after.get(cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
  assert.equal(response.status, 200);
  const page = await response.json(); maximumPageRows = Math.max(maximumPageRows, page.requests.length);
  ids.push(...page.requests.map(row => row.id)); cursor = page.nextCursor;
} while (cursor);
assert.equal(first.requests.length, 100); assert.equal(first.nextCursor, undefined);
assert.equal(ids.length, 205); assert.equal(new Set(ids).size, 205); assert.equal(maximumPageRows, 100);
console.log(JSON.stringify({beforeVisibleRows: first.requests.length, beforeHadNextCursor: false,
  afterAccessibleRows: ids.length, afterPages: after.reads.length, maximumPageRows,
  distinctRows: new Set(ids).size, beforeQueries: before.reads.length}));
