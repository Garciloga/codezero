import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { sessionsToRepair, busyRetryDelayMs, PUNCH_LOCK_SECONDS } from '../lib/time-tracking/punch-batch-recovery.mjs';

const org = '00000000-0000-4000-8000-000000000001', emp = '00000000-0000-4000-8000-000000000002';
const L1 = '00000000-0000-4000-9000-000000000001', L2 = '00000000-0000-4000-9000-000000000002';

async function setup() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.tt_employees(organization_id uuid,id uuid,primary key(organization_id,id));`);
  await db.query('insert into tt_employees values($1,$2)', [org, emp]);
  await db.exec(readFileSync('supabase/migrations/20261128010000_tt_punch_batch_serialization.sql', 'utf8'));
  return db;
}
const acquire = async (db, lease, secs = 30) => (await db.query('select public.tt_acquire_punch_lock($1,$2,$3,$4) r', [org, emp, lease, secs])).rows[0].r;

test('one batch per person at a time; the owner can renew and release', async () => {
  const db = await setup();
  assert.equal(await acquire(db, L1), true);
  assert.equal(await acquire(db, L2), false, 'a second device waits');
  assert.equal(await acquire(db, L1), true, 'the same lease renews');
  await db.query('select public.tt_release_punch_lock($1,$2,$3)', [org, emp, L2]);
  assert.equal(await acquire(db, L2), false, 'only the owner releases');
  await db.query('select public.tt_release_punch_lock($1,$2,$3)', [org, emp, L1]);
  assert.equal(await acquire(db, L2), true);
});

test('an expired lease is taken over so a crashed server never blocks the person', async () => {
  const db = await setup();
  assert.equal(await acquire(db, L1), true);
  await db.query("update tt_punch_batch_locks set locked_until=now()-interval '1 second'");
  assert.equal(await acquire(db, L2), true);
  await assert.rejects(() => acquire(db, L1, 600), /INVALID_LEASE/);
});

test('a half-failed batch repairs its sessions on resend', () => {
  const r = sessionsToRepair([
    { verdict: 'ACCEPTED', work_session_id: 's1', punch_type: 'BREAK_START' },
    { verdict: 'ACCEPTED', work_session_id: 's1', punch_type: 'CLOCK_OUT' },
    { verdict: 'REJECTED', work_session_id: 's2', punch_type: 'CLOCK_OUT' },
    { verdict: 'ACCEPTED', work_session_id: null, punch_type: 'CLOCK_OUT' }]);
  assert.deepEqual(r, { touched: ['s1'], closed: ['s1'] });
  assert.deepEqual(sessionsToRepair(null), { touched: [], closed: [] });
  assert.deepEqual([0, 1, 2, 9].map(busyRetryDelayMs), [5000, 10000, 20000, 60000]);
  assert.ok(PUNCH_LOCK_SECONDS >= 5 && PUNCH_LOCK_SECONDS <= 60);
});

test('every punch writer takes the lock and the browser sends from one tab', () => {
  const punches = readFileSync('app/api/v1/punches/route.ts', 'utf8');
  const correction = readFileSync('app/api/v1/punches/correction-request/[id]/review/route.ts', 'utf8');
  const client = readFileSync('app/asistencia/checada.tsx', 'utf8');
  assert.ok(punches.indexOf('tt_acquire_punch_lock') < punches.indexOf('loadEmployeeContext(admin'), 'lock before reading state');
  assert.match(punches, /finally \{\n\s+await a\.admin\.rpc\("tt_release_punch_lock"/);
  assert.match(punches, /sessionsToRepair\(saved\)/);
  assert.match(correction, /withPunchLock\(a\.admin, a\.org, cr\.employee_id/);
  assert.match(correction, /fresh\?\.status !== "PENDING"/);
  assert.match(client, /locks\.request\("tt-flush:" \+ queueKey, \{ ifAvailable: true \}/);
  assert.match(client, /d\.error === "PUNCH_BATCH_BUSY"/);
});
