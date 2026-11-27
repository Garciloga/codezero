import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const org = '00000000-0000-4000-8000-000000000001';
const u = n => `00000000-0000-4000-8000-${String(1000 + n).padStart(12, '0')}`;
const e = n => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const B1 = '00000000-0000-4000-a000-000000000001', B2 = '00000000-0000-4000-a000-000000000002';
const D1 = '00000000-0000-4000-b000-000000000001', D2 = '00000000-0000-4000-b000-000000000002';

async function setup({ admins = 2 } = {}) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role; create schema codezero_private;
    create table public.organization_memberships(organization_id uuid,user_id uuid,role text,active boolean);
    create table public.organization_audit_log(organization_id uuid,actor_id uuid,target_id uuid,action text,metadata jsonb,created_at timestamptz default now());
    create table public.tt_organization_settings(organization_id uuid primary key,default_timezone text);
    create table public.tt_branches(organization_id uuid,id uuid,active boolean default true,primary key(organization_id,id));
    create table public.tt_departments(organization_id uuid,id uuid,primary key(organization_id,id));
    create table public.tt_employees(organization_id uuid,id uuid,active boolean default true,branch_id uuid,department_id uuid,primary key(organization_id,id));
    create function codezero_private.tt_append_only() returns trigger language plpgsql as
      $$ begin raise exception 'APPEND_ONLY:%', tg_table_name using errcode='42501'; end $$;
    create function codezero_private.tt_role(p_org uuid,p_user uuid) returns text language sql stable as
      $$ select role from public.organization_memberships where organization_id=p_org and user_id=p_user and active $$;`);
  await db.query(`insert into tt_branches values($1,$2,true),($1,$3,true); insert into tt_departments values($1,$4),($1,$5)`.split(';')[0], [org, B1, B2]);
  await db.query('insert into tt_departments values($1,$2),($1,$3)', [org, D1, D2]);
  await db.query("insert into organization_memberships values($1,$2,'owner',true),($1,$3,'manager',true),($1,$4,'learner',true)", [org, u(0), u(1), u(2)]);
  if (admins > 1) await db.query("insert into organization_memberships values($1,$2,'admin',true)", [org, u(3)]);
  for (let n = 1; n <= 5; n++) await db.query('insert into tt_employees values($1,$2,$3,$4,$5)', [org, e(n), n !== 5, B1, D1]);
  await db.exec(readFileSync('supabase/migrations/20261127210000_tt_employee_transfers.sql', 'utf8'));
  return db;
}
const today = async db => (await db.query(`select codezero_private.tt_local_today('${org}') d`)).rows[0].d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const request = (db, actor, emps, { branch = B2, dept = null, kind = 'PERMANENT', from, ends = null, reason = 'Apertura de sucursal' } = {}) =>
  db.query('select public.tt_request_transfers($1,$2,$3::uuid[],$4,$5,$6,$7,$8,$9) r', [org, actor, emps, branch, dept, kind, from, ends, reason]).then(r => r.rows[0].r);
const decide = (db, actor, batch, decision, comment = null) =>
  db.query('select public.tt_decide_transfers($1,$2,$3,$4,$5) r', [org, actor, batch, decision, comment]).then(r => r.rows[0].r);
const emp = async (db, n) => (await db.query('select branch_id,department_id from tt_employees where id=$1', [e(n)])).rows[0];

test('batch transfer needs a different approver, applies today and logs every change', async () => {
  const db = await setup(); const d = await today(db);
  const { batchId, count } = await request(db, u(1), [e(1), e(2), e(3)], { from: d });
  assert.equal(count, 3);
  assert.equal((await emp(db, 1)).branch_id, B1, 'nothing changes before approval');
  await assert.rejects(() => decide(db, u(1), batchId, 'APPROVE'), /FORBIDDEN/);
  const r = await decide(db, u(0), batchId, 'APPROVE');
  assert.equal(r.applied, 3);
  for (const n of [1, 2, 3]) assert.equal((await emp(db, n)).branch_id, B2);
  const log = (await db.query("select source,from_branch_id,to_branch_id,transfer_id from tt_employee_assignment_log order by id")).rows;
  assert.equal(log.length, 3); assert.ok(log.every(l => l.source === 'TRANSFER' && l.from_branch_id === B1 && l.to_branch_id === B2 && l.transfer_id));
  await assert.rejects(() => decide(db, u(0), batchId, 'APPROVE'), /ALREADY_DECIDED/);
});

test('requester cannot self-approve when another admin exists; sole admin can and is flagged', async () => {
  const db = await setup(); const d = await today(db);
  const a = await request(db, u(0), [e(1)], { from: d });
  await assert.rejects(() => decide(db, u(0), a.batchId, 'APPROVE'), /SELF_APPROVAL_FORBIDDEN/);
  await decide(db, u(3), a.batchId, 'APPROVE');
  const solo = await setup({ admins: 1 });
  const b = await request(solo, u(0), [e(1)], { from: await today(solo) });
  await decide(solo, u(0), b.batchId, 'APPROVE');
  assert.equal((await solo.query('select sole_admin_self_approval s from tt_employee_transfers')).rows[0].s, true);
});

test('future and temporary transfers are applied and reverted by the scheduled job', async () => {
  const db = await setup(); const d = await today(db);
  const future = await request(db, u(1), [e(1)], { from: addDays(d, 3) });
  await decide(db, u(0), future.batchId, 'APPROVE');
  assert.equal((await emp(db, 1)).branch_id, B1, 'future transfer waits');
  const temp = await request(db, u(1), [e(2)], { kind: 'TEMPORARY', branch: null, dept: D2, from: addDays(d, -3), ends: addDays(d, -1) });
  await decide(db, u(0), temp.batchId, 'APPROVE');
  // Approval applies it (already in effect) and the same run ends it (end date passed).
  assert.equal((await emp(db, 2)).department_id, D1);
  const log = (await db.query("select source from tt_employee_assignment_log where employee_id=$1 order by id", [e(2)])).rows.map(r => r.source);
  assert.deepEqual(log, ['TRANSFER', 'TRANSFER_END']);
  assert.equal((await db.query("select status from tt_employee_transfers where batch_id=$1", [temp.batchId])).rows[0].status, 'ENDED');
});

test('temporary revert is skipped when someone changed the assignment meanwhile', async () => {
  const db = await setup(); const d = await today(db);
  const temp = await request(db, u(1), [e(3)], { kind: 'TEMPORARY', from: d, ends: d });
  await decide(db, u(0), temp.batchId, 'APPROVE');
  assert.equal((await emp(db, 3)).branch_id, B2);
  await db.query('update tt_employees set branch_id=$1 where id=$2', [B1, e(3)]);
  await db.exec(`create or replace function codezero_private.tt_local_today(p_org uuid) returns date language sql stable as $$ select current_date+1 $$`);
  await db.query('select codezero_private.tt_apply_due_transfers()');
  const t = (await db.query("select status,revert_skipped from tt_employee_transfers where batch_id=$1", [temp.batchId])).rows[0];
  assert.deepEqual([t.status, t.revert_skipped], ['ENDED', true]);
  assert.equal((await emp(db, 3)).branch_id, B1);
  const sources = (await db.query("select source from tt_employee_assignment_log where employee_id=$1 order by id", [e(3)])).rows.map(r => r.source);
  assert.deepEqual(sources, ['TRANSFER', 'DIRECT'], 'direct edits are logged too');
});

test('validation, one open transfer per person, immutability and no client access', async () => {
  const db = await setup(); const d = await today(db);
  await assert.rejects(() => request(db, u(2), [e(1)], { from: d }), /FORBIDDEN/);
  await assert.rejects(() => request(db, u(1), [e(5)], { from: d }), /EMPLOYEE_INACTIVE/);
  await assert.rejects(() => request(db, u(1), [e(1)], { branch: B1, from: d }), /SAME_ASSIGNMENT/);
  await assert.rejects(() => request(db, u(1), [e(1)], { branch: null, from: d }), /DESTINATION_REQUIRED/);
  await assert.rejects(() => request(db, u(1), [e(1)], { kind: 'TEMPORARY', from: d }), /INVALID_END_DATE/);
  await assert.rejects(() => request(db, u(1), [e(1)], { from: d, reason: 'x' }), /REASON_REQUIRED/);
  await assert.rejects(() => request(db, u(1), [e(1), e(1)], { from: d }), /INVALID_BATCH/);
  const a = await request(db, u(1), [e(1)], { from: addDays(d, 10) });
  await assert.rejects(() => request(db, u(1), [e(1)], { branch: B2, dept: D2, from: d }), /TRANSFER_OPEN/);
  await assert.rejects(() => decide(db, u(0), a.batchId, 'REJECT'), /COMMENT_REQUIRED/);
  await decide(db, u(0), a.batchId, 'REJECT', 'No hay vacante en destino');
  await assert.rejects(() => db.query("update tt_employee_transfers set reason='cambiado en silencio'"), /TRANSFER_IMMUTABLE/);
  await assert.rejects(() => db.query('delete from tt_employee_transfers'), /APPEND_ONLY/);
  await db.query('update tt_employees set department_id=$1 where id=$2', [D2, e(4)]);
  await assert.rejects(() => db.query('delete from tt_employee_assignment_log'), /APPEND_ONLY/);
  await assert.rejects(() => db.query('update tt_employee_assignment_log set source=$1', ['TRANSFER']), /APPEND_ONLY/);
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    await assert.rejects(() => db.query('select * from public.tt_employee_transfers'), /permission denied/);
    await assert.rejects(() => db.query("select public.tt_request_transfers(null,null,null,null,null,null,null,null,null)"), /permission denied/);
    await db.exec('reset role');
  }
});
