import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {LAUNCH_GATES, evaluateLaunch, fromEvidenceRow, toEvidenceRow} from '../lib/launch-readiness.ts';

// Isolated in-memory PostgreSQL. Nothing connects to Supabase QA or production.
const sql = readFileSync(new URL('../supabase/drafts/2026-10/20261021120000_launch_gate_evidence_draft.sql', import.meta.url), 'utf8');
const sha = 'c'.repeat(40);
const cols = 'gate_id,sha,status,recorded_at,source,passed,total,reviewer,artifact_sha256,note';
const insert = (db, row) => db.query(
  `insert into public.launch_gate_evidence(${cols}) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict (sha,gate_id,recorded_at,artifact_sha256) do nothing`,
  cols.split(',').map(c => row[c]));
const rejects = async (promise, pattern) => assert.match(String((await promise.then(() => null, e => e))?.message), pattern);

async function setup() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    grant usage on schema public to anon,authenticated,service_role;
    -- Same default privileges Supabase applies to new public objects.
    alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
    alter default privileges in schema public grant all on sequences to anon,authenticated,service_role;`);
  await db.exec(sql);
  await db.exec(sql); // idempotent re-apply
  return db;
}

test('launch evidence draft: service role appends, clients are denied, history is immutable', async () => {
  const db = await setup();
  try {
    await db.exec('set role service_role');
    let n = 0;
    const rows = LAUNCH_GATES.filter(g => g.mandatory).map(g => toEvidenceRow({
      gateId: g.id, sha, status: 'pass', recordedAt: g.kind === 'owner' ? '2026-10-21T12:00:00Z' : '2026-10-21T10:00:00Z', source: 'pglite',
      artifactSha256: (++n).toString(16).padStart(64, '0'),
      ...(g.minimumTotal ? {passed: g.minimumTotal, total: g.minimumTotal} : {}),
      ...(g.kind === 'human' || g.kind === 'owner' ? {reviewer: 'Persona revisora'} : {})
    }));
    for (const row of rows) await insert(db, row);
    await insert(db, rows[0]); // duplicate publish is ignored
    const {rows: stored} = await db.query(`select ${cols} from public.launch_gate_evidence where sha=$1`, [sha]);
    assert.equal(stored.length, rows.length);
    const report = evaluateLaunch(sha, stored.map(r => fromEvidenceRow({...r, recorded_at: new Date(r.recorded_at).toISOString()})));
    assert.equal(report.decision, 'GO', 'round trip through PostgreSQL keeps evidence valid');

    // service_role has no UPDATE/DELETE grant; the trigger also stops the table owner.
    await rejects(db.query(`update public.launch_gate_evidence set status='fail'`), /permission denied/);
    await rejects(db.query(`delete from public.launch_gate_evidence`), /permission denied/);
    await rejects(db.query(`truncate public.launch_gate_evidence`), /permission denied/);
    await db.exec('reset role');
    await rejects(db.query(`truncate public.launch_gate_evidence`), /LAUNCH_EVIDENCE_APPEND_ONLY/);
    await rejects(db.query(`update public.launch_gate_evidence set status='fail'`), /LAUNCH_EVIDENCE_APPEND_ONLY/);
    await rejects(db.query(`delete from public.launch_gate_evidence`), /LAUNCH_EVIDENCE_APPEND_ONLY/);
    await db.exec('set role service_role');
    await rejects(insert(db, {...rows[0], sha: 'HEAD', recorded_at: '2026-10-21T11:00:00Z'}), /check constraint/);
    await rejects(insert(db, {...rows[0], gate_id: 'X1-NOPE', recorded_at: '2026-10-21T11:00:00Z'}), /check constraint/);
    await rejects(insert(db, {...rows[0], passed: 36, total: 35, recorded_at: '2026-10-21T11:00:00Z'}), /launch_gate_counts/);
    await rejects(insert(db, {...rows[0], status: 'ok', recorded_at: '2026-10-21T11:00:00Z'}), /check constraint/);

    for (const role of ['anon', 'authenticated']) {
      await db.exec(`reset role; set role ${role}`);
      await rejects(db.query('select * from public.launch_gate_evidence'), /permission denied/);
      await rejects(insert(db, {...rows[0], recorded_at: '2026-10-21T11:00:00Z'}), /permission denied/);
      await rejects(db.query(`select nextval('public.launch_gate_evidence_id_seq')`), /permission denied/);
    }
  } finally {
    await db.close();
  }
});

test('row mapping is lossless and omits empty optional fields', () => {
  const e = {gateId: 'F14-UNIT-SUITE', sha, status: 'pass', recordedAt: '2026-10-21T10:00:00Z', source: 'local:npm test', passed: 409, total: 409, artifactSha256: 'd'.repeat(64)};
  assert.deepEqual(fromEvidenceRow(toEvidenceRow(e)), e);
  assert.equal(toEvidenceRow(e).reviewer, null);
});
