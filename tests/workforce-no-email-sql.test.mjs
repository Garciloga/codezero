import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const org = '00000000-0000-4000-8000-000000000001';
const u = n => `00000000-0000-4000-8000-${String(1000 + n).padStart(12, '0')}`;
const B1 = '00000000-0000-4000-a000-000000000001';

async function setup({ seats = 10, members = 2 } = {}) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create schema extensions; create extension pgcrypto schema extensions;
    create role anon; create role authenticated; create role service_role; create schema codezero_private;
    create table public.organizations(id uuid primary key);
    create table public.organization_memberships(organization_id uuid,user_id uuid,role text,active boolean);
    create table public.organization_contracts(organization_id uuid,seat_limit int,active boolean,valid_until timestamptz);
    create table public.organization_audit_log(organization_id uuid,actor_id uuid,target_id uuid,action text,metadata jsonb);
    create table public.tt_branches(organization_id uuid,id uuid,code text,active boolean default true);
    create table public.tt_departments(organization_id uuid,id uuid default gen_random_uuid(),name text);
    create table public.hr_employee_contracts(organization_id uuid,user_id uuid,tt_employee_id uuid);
    create table public.tt_employees(organization_id uuid,id uuid default gen_random_uuid(),user_id uuid,employee_number text,display_name text,
      branch_id uuid,department_id uuid,hired_on date,active boolean default true,primary key(organization_id,id),
      unique(organization_id,employee_number),unique(organization_id,user_id));
    create function codezero_private.tt_role(p_org uuid,p_user uuid) returns text language sql stable as
      $$ select role from public.organization_memberships where organization_id=p_org and user_id=p_user and active $$;
    create function codezero_private.platform_internal_org(p uuid) returns boolean language sql as $$ select false $$;
    create function public.company_seat_usage(p uuid) returns integer language sql as
      $$ select count(*)::int from public.organization_memberships where organization_id=p and active $$;`);
  await db.query('insert into organizations values($1)', [org]);
  await db.query('insert into organization_contracts values($1,$2,true,now()+interval \'30 days\')', [org, seats]);
  const roles = ['owner', 'supervisor', 'learner', 'learner'];
  for (let i = 0; i < members; i++) await db.query('insert into organization_memberships values($1,$2,$3,true)', [org, u(i), roles[i]]);
  await db.query("insert into tt_branches values($1,$2,'NTE',true)", [org, B1]);
  await db.query("insert into tt_departments(organization_id,name) values($1,'Almacén')", [org]);
  await db.exec(readFileSync('supabase/migrations/20261127220000_tt_staff_without_email.sql', 'utf8'));
  return db;
}
const rpc = (db, sql, p) => db.query(sql, p).then(r => r.rows[0]?.r);
const importRows = (db, actor, rows) => rpc(db, 'select public.tt_import_staff_without_email($1,$2,$3::jsonb) r', [org, actor, JSON.stringify(rows)]);
const verify = (db, operator, number, pin) => rpc(db, 'select public.tt_verify_kiosk_pin($1,$2,$3,$4) r', [org, operator, number, pin]);

test('bulk import is all-or-nothing and resolves branch and department', async () => {
  const db = await setup();
  assert.deepEqual(await importRows(db, u(0), [
    { employeeNumber: 'OP-1', displayName: 'Ana Ruiz', branchCode: 'NTE', department: 'almacén', hiredOn: '2026-11-01' },
    { employeeNumber: 'OP-2', displayName: 'Luis Pérez' }]), { created: 2 });
  const rows = (await db.query("select employee_number,branch_id,department_id is not null d,user_id from tt_employees order by 1")).rows;
  assert.equal(rows[0].branch_id, B1); assert.equal(rows[0].d, true); assert.equal(rows[0].user_id, null);
  await assert.rejects(() => importRows(db, u(0), [{ employeeNumber: 'OP-3', displayName: 'Ok' }, { employeeNumber: 'OP-1', displayName: 'Repetido' }]), /EMPLOYEE_NUMBER_EXISTS/);
  await assert.rejects(() => importRows(db, u(0), [{ employeeNumber: 'OP-4', displayName: 'Ok' }, { employeeNumber: 'OP-4', displayName: 'Otro' }]), /DUPLICATE_IN_FILE/);
  await assert.rejects(() => importRows(db, u(0), [{ employeeNumber: 'OP-5', displayName: 'Ok', branchCode: 'XXX' }]), /UNKNOWN_BRANCH/);
  await assert.rejects(() => importRows(db, u(1), [{ employeeNumber: 'OP-6', displayName: 'Ok' }]), /FORBIDDEN/);
  assert.equal((await db.query('select count(*)::int n from tt_employees')).rows[0].n, 2, 'failed batches leave nothing behind');
});

test('contract capacity counts members plus active staff without account', async () => {
  const db = await setup({ seats: 4, members: 2 });
  await importRows(db, u(0), [{ employeeNumber: 'OP-1', displayName: 'Ana' }, { employeeNumber: 'OP-2', displayName: 'Luis' }]);
  await assert.rejects(() => importRows(db, u(0), [{ employeeNumber: 'OP-3', displayName: 'Eva' }]), /SEAT_LIMIT_NO_EMAIL/);
  await db.query("update tt_employees set active=false where employee_number='OP-2'");
  await importRows(db, u(0), [{ employeeNumber: 'OP-3', displayName: 'Eva' }]);
  await assert.rejects(() => db.query("update tt_employees set active=true where employee_number='OP-2'"), /SEAT_LIMIT_NO_EMAIL/);
});

test('kiosk PIN: hashed, individual, generic failures and lockout after 5 attempts', async () => {
  const db = await setup();
  await importRows(db, u(0), [{ employeeNumber: 'OP-1', displayName: 'Ana Ruiz' }, { employeeNumber: 'OP-2', displayName: 'Luis' }]);
  const id = (await db.query("select id from tt_employees where employee_number='OP-1'")).rows[0].id;
  await assert.rejects(() => db.query('select public.tt_set_kiosk_pin($1,$2,$3,$4)', [org, u(0), id, '111111']), /WEAK_PIN/);
  await assert.rejects(() => db.query('select public.tt_set_kiosk_pin($1,$2,$3,$4)', [org, u(1), id, '482913']), /FORBIDDEN/);
  await db.query('select public.tt_set_kiosk_pin($1,$2,$3,$4)', [org, u(0), id, '482913']);
  const stored = (await db.query('select pin_hash from tt_employee_kiosk_pins')).rows[0].pin_hash;
  assert.ok(stored.startsWith('$2') && !stored.includes('482913'));
  const ok = await verify(db, u(1), 'OP-1', '482913');
  assert.deepEqual([ok.ok, ok.employeeId, ok.displayName], [true, id, 'Ana Ruiz']);
  assert.equal((await verify(db, u(2), 'OP-1', '482913')).reason, 'FORBIDDEN', 'a plain collaborator cannot operate the kiosk');
  assert.equal((await verify(db, u(1), 'NOPE', '482913')).reason, 'KIOSK_PIN_INVALID', 'unknown number looks the same');
  assert.equal((await verify(db, u(1), 'OP-2', '482913')).reason, 'KIOSK_PIN_INVALID', 'no PIN looks the same');
  for (let i = 0; i < 4; i++) assert.equal((await verify(db, u(1), 'OP-1', '000001')).reason, 'KIOSK_PIN_INVALID');
  assert.equal((await verify(db, u(1), 'OP-1', '000001')).reason, 'KIOSK_PIN_LOCKED');
  assert.equal((await verify(db, u(1), 'OP-1', '482913')).reason, 'KIOSK_PIN_LOCKED', 'even the right PIN waits for the lock');
  await db.query("update tt_employee_kiosk_pins set locked_until=now()-interval '1 second'");
  assert.equal((await verify(db, u(1), 'OP-1', '482913')).ok, true);
  assert.equal((await db.query('select failed_attempts from tt_employee_kiosk_pins')).rows[0].failed_attempts, 0);
});

test('linking keeps the same record, needs an active member without a record', async () => {
  const db = await setup({ members: 4 });
  await importRows(db, u(0), [{ employeeNumber: 'OP-1', displayName: 'Ana' }, { employeeNumber: 'OP-2', displayName: 'Luis' }]);
  const [a, b] = (await db.query("select id from tt_employees order by employee_number")).rows.map(r => r.id);
  await db.query('insert into hr_employee_contracts values($1,$2,null)', [org, u(2)]);
  await db.query('select public.tt_link_employee_account($1,$2,$3,$4)', [org, u(0), a, u(2)]);
  assert.equal((await db.query('select user_id from tt_employees where id=$1', [a])).rows[0].user_id, u(2));
  assert.equal((await db.query('select tt_employee_id from hr_employee_contracts')).rows[0].tt_employee_id, a);
  await assert.rejects(() => db.query('select public.tt_link_employee_account($1,$2,$3,$4)', [org, u(0), a, u(3)]), /ALREADY_LINKED/);
  await assert.rejects(() => db.query('select public.tt_link_employee_account($1,$2,$3,$4)', [org, u(0), b, u(2)]), /ACCOUNT_HAS_EMPLOYEE/);
  await assert.rejects(() => db.query('select public.tt_link_employee_account($1,$2,$3,$4)', [org, u(0), b, u(9)]), /NOT_A_MEMBER/);
  await assert.rejects(() => db.query('select public.tt_link_employee_account($1,$2,$3,$4)', [org, u(1), b, u(3)]), /FORBIDDEN/);
});

test('no client role can read PINs or call the functions', async () => {
  const db = await setup();
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    await assert.rejects(() => db.query('select * from public.tt_employee_kiosk_pins'), /permission denied/);
    await assert.rejects(() => db.query("select public.tt_verify_kiosk_pin(null,null,'x','123456')"), /permission denied/);
    await db.exec('reset role');
  }
});
