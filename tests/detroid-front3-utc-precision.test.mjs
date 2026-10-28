import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizedUtcMicros,utcAfter,utcBefore} from '../lib/detroid/utc-precision.ts';

test('W1: timestamps without fraction equal exact zero microseconds',()=>{
 assert.equal(normalizedUtcMicros('2026-10-27T12:00:00Z'),'2026-10-27T12:00:00.000000Z');
 assert.equal(utcAfter('2026-10-27T12:00:00Z','2026-10-27T12:00:00.000000Z'),false);
 assert.equal(utcBefore('2026-10-27T12:00:00Z','2026-10-27T12:00:00.000000Z'),false);
});
test('W2: fractions are padded to exactly six digits',()=>{
 assert.equal(normalizedUtcMicros('2026-10-27T12:00:00.1Z'),'2026-10-27T12:00:00.100000Z');
 assert.equal(normalizedUtcMicros('2026-10-27T12:00:00.1234Z'),'2026-10-27T12:00:00.123400Z');
});
test('W3: microsecond chronology distinguishes times within same millisecond',()=>{
 assert.equal(utcBefore('2026-10-27T12:00:00.123100Z','2026-10-27T12:00:00.123900Z'),true);
 assert.equal(utcAfter('2026-10-27T12:00:00.123900Z','2026-10-27T12:00:00.123100Z'),true);
});
test('W4: exact same microsecond is neither before nor after',()=>{
 assert.equal(utcBefore('2026-10-27T12:00:00.12Z','2026-10-27T12:00:00.120000Z'),false);
 assert.equal(utcAfter('2026-10-27T12:00:00.12Z','2026-10-27T12:00:00.120000Z'),false);
});
test('W5: strict current-time barrier rejects future submillisecond values',()=>{
 const now='2026-10-27T12:00:00.000Z';
 assert.equal(utcAfter('2026-10-27T12:00:00.000001Z',now),true);
 assert.equal(utcAfter('2026-10-27T12:00:00.000000Z',now),false);
});
test('W6: lower freshness barrier rejects submillisecond-stale snapshots',()=>{
 const lower='2026-10-27T11:58:00.000Z';
 assert.equal(utcBefore('2026-10-27T11:57:59.999999Z',lower),true);
 assert.equal(utcBefore('2026-10-27T11:58:00.000001Z',lower),false);
});
test('W7: subsecond rollover preserves proper sequence',()=>{
 assert.equal(utcBefore('2026-10-27T12:00:00.999999Z','2026-10-27T12:00:01Z'),true);
});
test('W8: midnight rollover preserves proper sequence',()=>{
 assert.equal(utcBefore('2026-10-27T23:59:59.999999Z','2026-10-28T00:00:00Z'),true);
});
test('W9: month and year boundaries compare chronologically',()=>{
 assert.equal(utcBefore('2026-12-31T23:59:59Z','2027-01-01T00:00:00Z'),true);
});
test('W10: reject timezone-offset or missing-Z formats',()=>{
 for(const bad of ['2026-10-27T12:00:00+00:00','2026-10-27T12:00:00','2026-10-27 12:00:00Z'])
  assert.throws(()=>normalizedUtcMicros(bad),/INVALID_UTC_TIMESTAMP/);
});
test('W11: reject unsupported precision or malformed time syntax',()=>{
 for(const bad of ['2026-10-27T12:00:00.1234567Z','2026-10-27T12:00:00.Z',
  '2026-10-27T12:00:00.1z','not-a-date'])
  assert.throws(()=>normalizedUtcMicros(bad),/INVALID_UTC_TIMESTAMP/);
});
