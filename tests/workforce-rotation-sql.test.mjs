import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { summarizeWorkforceRotation } from '../lib/workforce/rotation-metrics.mjs';

const org = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const u = n => `00000000-0000-4000-8000-${String(1000 + n).padStart(12, '0')}`;

async function setup() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.organization_memberships(organization_id uuid,user_id uuid,role text,active boolean,primary key(organization_id,user_id));
    create table public.hr_employee_contracts(id uuid primary key default gen_random_uuid(),organization_id uuid,user_id uuid,
      started_on date not null,ended_on date,contract_status text not null default 'ACTIVE');
    create table public.hr_employee_contract_versions(id uuid primary key default gen_random_uuid(),organization_id uuid,
      contract_id uuid,version_no int,effective_date date,department text);`);
  await db.exec(readFileSync('supabase/migrations/20261127193000_hr_workforce_rotation.sql', 'utf8'));
  return db;
}
const member = (db, o, n, role = 'learner', active = true) =>
  db.query('insert into organization_memberships values($1,$2,$3,$4)', [o, u(n), role, active]);
async function contract(db, n, start, end = null, { status = null, department = null, o = org } = {}) {
  const st = status ?? (end ? 'ENDED' : 'ACTIVE');
  const { rows } = await db.query('insert into hr_employee_contracts(organization_id,user_id,started_on,ended_on,contract_status) values($1,$2,$3,$4,$5) returning id', [o, u(n), start, end, st]);
  if (department) await db.query('insert into hr_employee_contract_versions(organization_id,contract_id,version_no,effective_date,department) values($1,$2,1,$3,$4)', [o, rows[0].id, start, department]);
}
const rotation = async (db, from, to, actor = u(0)) =>
  (await db.query('select public.hr_workforce_rotation($1,$2,$3,$4) r', [org, actor, from, to])).rows[0].r;

test('period counts reconcile and feed the existing rotation engine', async () => {
  const db = await setup();
  await member(db, org, 0, 'owner');
  await contract(db, 0, '2025-01-01');
  for (let n = 1; n <= 9; n++) { await member(db, org, n); await contract(db, n, '2025-06-01', null, { department: n <= 5 ? 'Ventas' : 'Operación' }); }
  await member(db, org, 10, 'learner', false); await contract(db, 10, '2025-06-01', '2026-11-10', { department: 'Ventas' });
  await member(db, org, 11, 'learner', false); await contract(db, 11, '2026-11-03', '2026-11-20', { department: 'Operación' });
  await member(db, org, 12); await contract(db, 12, '2026-11-15', null, { department: 'Ventas' });
  await member(db, org, 13); await contract(db, 13, '2024-01-01', '2024-12-31'); await contract(db, 13, '2026-11-18', null);
  await contract(db, 14, '2026-12-01', null);
  await contract(db, 15, '2026-11-05', null, { status: 'DRAFT' });
  await contract(db, 16, '2026-11-05', null, { o: other });
  const r = await rotation(db, '2026-11-01', '2026-12-01');
  assert.equal(r.openingHeadcount, 11);
  assert.equal(r.closingHeadcount, 12);
  assert.deepEqual(r.events.map(e => e.type).sort(), ['DEPARTURE', 'DEPARTURE', 'HIRE', 'HIRE', 'REHIRE']);
  assert.equal(r.activeMembersWithoutContract, 0);
  const sales = r.departments.find(d => d.name === 'Ventas');
  assert.deepEqual([sales.openingHeadcount, sales.closingHeadcount, sales.hires, sales.departures], [6, 6, 1, 1]);
  for (const d of r.departments) assert.equal(d.openingHeadcount + d.hires + d.rehires - d.departures, d.closingHeadcount);
  const summary = summarizeWorkforceRotation({ organizationId: org, startUtc: '2026-11-01T00:00:00Z', endUtc: '2026-12-01T00:00:00Z',
    openingHeadcount: r.openingHeadcount, closingHeadcount: r.closingHeadcount, complete: true,
    events: r.events.map(e => ({ ...e, organizationId: org })) });
  assert.equal(summary.status, 'AVAILABLE');
  assert.equal(summary.departures, 2);
  assert.equal(summary.rehires, 1);
  assert.equal(summary.rotationPercent, 100 * 2 / 11.5);
});

test('members without a current contract are reported, not silently counted', async () => {
  const db = await setup();
  await member(db, org, 0, 'owner'); await contract(db, 0, '2025-01-01');
  await member(db, org, 1); await member(db, org, 2, 'learner', false);
  const r = await rotation(db, '2026-11-01', '2026-12-01');
  assert.equal(r.activeMembersWithoutContract, 1);
});

test('only active owners/admins of the same company can read it, with bounded periods', async () => {
  const db = await setup();
  await member(db, org, 0, 'owner'); await member(db, org, 1, 'manager'); await member(db, org, 2, 'admin', false);
  await member(db, other, 3, 'owner');
  for (const actor of [u(1), u(2), u(3)]) await assert.rejects(() => rotation(db, '2026-11-01', '2026-12-01', actor), /FORBIDDEN/);
  await assert.rejects(() => rotation(db, '2026-11-01', '2026-11-01'), /INVALID_PERIOD/);
  await assert.rejects(() => rotation(db, '2025-01-01', '2026-12-01'), /INVALID_PERIOD/);
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    await assert.rejects(() => db.query("select public.hr_workforce_rotation($1,$2,'2026-11-01','2026-12-01')", [org, u(0)]), /permission denied/);
    await db.exec('reset role');
  }
});
