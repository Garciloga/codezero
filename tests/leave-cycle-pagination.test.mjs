import test from 'node:test';
import assert from 'node:assert/strict';
import {leaveCyclePaginationFixture, cycleFixtureIds as ids} from './helpers/leave-cycle-pagination-fixture.mjs';

test('cycle ledger reads past 1,000 rows, preserves chronological ties and four-decimal accounting', async t => {
  const x = await leaveCyclePaginationFixture(); t.after(() => x.db.close());
  const result = await x.read();
  assert.deepEqual(result.ledger, {accrued: 1297, taken: 2, carryover: 3, adjustments: -0.5, pending: 0.25, available: 2097.25});
  assert.equal(x.requests.length, 9);
  const pages = x.requests.filter(u => u.pathname.endsWith('/leave_ledger_entries'));
  assert.equal(pages.length, 5); assert.ok(pages.slice(1).every(u => u.searchParams.has('or')));
  for (const u of pages) {
    assert.equal(u.searchParams.get('tenant_id'), 'eq.' + ids.org);
    assert.equal(u.searchParams.get('employee_id'), 'eq.' + ids.employee);
    assert.equal(u.searchParams.get('policy_id'), 'eq.' + ids.policy);
    assert.equal(u.searchParams.get('order'), 'effective_date.asc,id.asc');
  }
});

test('server pages below the requested size still complete; pre-cycle entries affect available but not current accruals', async t => {
  const x = await leaveCyclePaginationFixture({entries: 1001, apiCap: 100}); t.after(() => x.db.close());
  const result = await x.read(); assert.equal(result.ledger.available, 1001); assert.equal(result.ledger.accrued, 201);
});

test('later errors, missing count and empty pages never return an incomplete cycle summary', async t => {
  for (const options of [{failLater: true}, {missingCount: true}, {emptyLater: true}]) {
    const x = await leaveCyclePaginationFixture(options);
    try {
      await assert.rejects(x.read(), /CYCLE_LEDGER_UNAVAILABLE/);
      if (!options.missingCount) assert.ok(x.requests.some(u => u.pathname.endsWith('/leave_ledger_entries') && u.searchParams.has('or')));
    } finally {await x.db.close();}
  }
});

test('existing 1,000-bucket and 2,500-entry ceilings retain the same error and allow exact boundaries', async t => {
  for (const options of [{buckets: 1001, entries: 1}, {entries: 2501}]) {
    const x = await leaveCyclePaginationFixture(options);
    try {
      await assert.rejects(x.read(), /CYCLE_HISTORY_TOO_LARGE/);
      const table = options.buckets ? '/employee_accrual_buckets' : '/leave_ledger_entries';
      assert.equal(x.requests.filter(u => u.pathname.endsWith(table)).length, 1);
    } finally {await x.db.close();}
  }
  const allowed = await leaveCyclePaginationFixture({buckets: 1000, entries: 2500}); t.after(() => allowed.db.close());
  const result = await allowed.read();
  assert.equal(result.unavailableReason, null); assert.equal(result.ledger.available, 2496.25);
});
