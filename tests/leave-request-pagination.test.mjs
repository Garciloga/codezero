import test from 'node:test';
import assert from 'node:assert/strict';
import {leaveRequestPageFixture as fixture, org, employee, other, id, created, decodeLeaveRequestCursor, encodeLeaveRequestCursor} from './helpers/leave-request-page-fixture.mjs';

test('keyset pages include older history without duplicates across timestamp ties or tenant/employee boundaries', async () => {
  const x = fixture(), seen = []; let cursor = null;
  do {
    const response = await x.get(cursor ? '&cursor=' + encodeURIComponent(cursor) : ''); assert.equal(response.status, 200);
    const result = await response.json(); assert.ok(result.requests.length <= 100);
    seen.push(...result.requests.map(row => row.id)); cursor = result.nextCursor;
  } while (cursor);
  assert.equal(seen.length, 205); assert.equal(new Set(seen).size, 205);
  assert.equal(seen[0], id(205)); assert.equal(seen.at(-1), id(1)); assert.equal(x.reads.length, 3);
  for (const u of x.reads) {
    assert.equal(u.searchParams.get('tenant_id'), 'eq.' + org); assert.equal(u.searchParams.get('employee_id'), 'eq.' + employee);
    assert.equal(u.searchParams.get('start_date'), 'gte.2025-01-01'); assert.equal(u.searchParams.get('order'), 'created_at.desc,id.desc');
  }
});

test('short API pages continue using the exact remaining count', async () => {
  const x = fixture({apiCap: 25}), first = await (await x.get()).json();
  assert.equal(first.requests.length, 25); assert.ok(first.nextCursor);
  const second = await (await x.get('&cursor=' + first.nextCursor)).json(); assert.equal(second.requests.length, 25);
  assert.notEqual(first.requests.at(-1).id, second.requests[0].id);
});

test('cursor validation preserves microseconds and rejects oversized, versioned or injectable input before employment/data reads', async () => {
  const token = encodeLeaveRequestCursor({id: id(1), created_at: created});
  assert.deepEqual(decodeLeaveRequestCursor(token), {id: id(1), createdAt: created});
  for (const raw of ['!', 'a'.repeat(513), Buffer.from(JSON.stringify({v: 2, id: id(1), createdAt: created})).toString('base64url'),
    Buffer.from(JSON.stringify({v: 1, id: id(1) + ',tenant_id.neq.x', createdAt: created})).toString('base64url'),
    Buffer.from(JSON.stringify({v: 1, id: id(1) + '\n', createdAt: created})).toString('base64url')]) {
    const x = fixture(); assert.equal((await x.get('&cursor=' + raw)).status, 400); assert.equal(x.reads.length, 0); assert.equal(x.employment.length, 0);
  }
});

test('auth/employee guards remain authoritative and admin history retains its existing scope', async () => {
  const denied = fixture({denied: true}); assert.equal((await denied.get('&cursor=!')).status, 403); assert.equal(denied.reads.length, 0);
  const self = fixture(); assert.equal((await self.get('&employeeId=' + other)).status, 404); assert.equal(self.reads.length, 0);
  const admin = fixture({isAdmin: true}); const result = await (await admin.get('&employeeId=' + other)).json();
  assert.equal(result.requests.length, 1); assert.ok(!admin.reads[0].searchParams.has('start_date'));
  assert.equal(admin.reads[0].searchParams.get('employee_id'), 'eq.' + other);
});

test('missing counts and backend errors return read failures rather than claim the history is complete', async () => {
  for (const options of [{missingCount: true}, {failure: true}]) {
    const x = fixture(options), response = await x.get(); assert.equal(response.status, 503);
    assert.equal((await response.json()).error, 'LEAVE_READ_FAILED');
  }
});
