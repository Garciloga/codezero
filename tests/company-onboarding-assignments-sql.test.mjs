import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const org = '00000000-0000-4000-8000-000000000001';
const u = n => `00000000-0000-4000-8000-${String(1000 + n).padStart(12, '0')}`;
const B1 = '00000000-0000-4000-a000-000000000001';
const hex = 'a'.repeat(64);

async function setup({ seats = 10 } = {}) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create schema extensions; create extension pgcrypto schema extensions;
    create role anon; create role authenticated; create role service_role; create schema codezero_private;
    create table public.organizations(id uuid primary key, active boolean default true);
    create table public.profiles(id uuid primary key, email text, status text default 'active');
    create table public.organization_memberships(organization_id uuid,user_id uuid,role text,active boolean);
    create table public.organization_contracts(organization_id uuid,seat_limit int,active boolean,valid_until timestamptz);
    create table public.organization_audit_log(organization_id uuid,actor_id uuid,target_id uuid,action text,metadata jsonb);
    create table public.organization_teams(organization_id uuid,id uuid default gen_random_uuid(),name text);
    create table public.organization_invitations(id uuid primary key default gen_random_uuid(),organization_id uuid,email text,invited_name text,
      accepted_user_id uuid,accepted_at timestamptz,revoked_at timestamptz,expires_at timestamptz default now()+interval '7 days');
    create table public.company_reserved_seats(organization_id uuid,state text);
    create table public.tt_branches(organization_id uuid,id uuid primary key,code text,active boolean default true);
    create table public.tt_departments(organization_id uuid,id uuid primary key default gen_random_uuid(),name text);
    create table public.hr_employee_contracts(organization_id uuid,user_id uuid,tt_employee_id uuid);
    create table public.tt_employees(organization_id uuid,id uuid default gen_random_uuid(),user_id uuid,employee_number text,display_name text,
      branch_id uuid,department_id uuid,hired_on date,active boolean default true,primary key(organization_id,id),
      unique(organization_id,employee_number),unique(organization_id,user_id));
    create table public.company_import_staging(id uuid primary key default gen_random_uuid(),organization_id uuid,actor_id uuid,request_id uuid,fingerprint text,file_name text);
    create table public.company_import_rows(id uuid primary key default gen_random_uuid(),batch_id uuid,organization_id uuid,created_by uuid,email text,display_name text,
      job_title text,role text,team_id uuid,reports_to uuid,invitation_id uuid,updated_at timestamptz default now());
    create function codezero_private.tt_role(p_org uuid,p_user uuid) returns text language sql stable as
      $$ select role from public.organization_memberships where organization_id=p_org and user_id=p_user and active $$;
    create function codezero_private.platform_internal_org(p uuid) returns boolean language sql as $$ select false $$;
    create function codezero_private.company_verified_email(p uuid) returns text language sql as $$ select lower(email) from public.profiles where id=p $$;
    create function public.company_can_invite(p_org uuid,p_actor uuid,p_team uuid) returns boolean language sql as
      $$ select exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_actor and active and role in ('owner','admin')) $$;
    create function public.company_seat_usage(p_org uuid) returns integer language sql as
      $$ select count(*)::int from public.organization_memberships where organization_id=p_org and active $$;`);
  await db.query('insert into organizations values($1)', [org]);
  await db.query("insert into organization_contracts values($1,$2,true,now()+interval '30 days')", [org, seats]);
  const people = [['owner', true], ['learner', true], ['learner', false]];
  for (const [i, [role, active]] of people.entries()) {
    await db.query('insert into profiles(id,email) values($1,$2)', [u(i), `p${i}@empresa.com`]);
    await db.query('insert into organization_memberships values($1,$2,$3,$4)', [org, u(i), role, active]);
  }
  await db.query("insert into tt_branches values($1,$2,'NTE',true)", [org, B1]);
  await db.query("insert into tt_departments(organization_id,name) values($1,'Almacén')", [org]);
  await db.exec(readFileSync('supabase/migrations/20261127220000_tt_staff_without_email.sql', 'utf8'));
  await db.exec(readFileSync('supabase/migrations/20261128000000_company_onboarding_assignments.sql', 'utf8'));
  return db;
}
const one = async (db, sql, p = []) => (await db.query(sql, p)).rows[0];
const stage = (db, rows, request = crypto.randomUUID()) =>
  db.query('select public.stage_company_import($1,$2,$3,$4,$5,$6::jsonb) r', [org, u(0), request, hex, 'altas.xlsx', JSON.stringify(rows)]);

test('one transactional pool: invitations, reservations and files without account share the contract', async () => {
  const db = await setup({ seats: 5 });
  await db.query("insert into organization_invitations(organization_id,email) values($1,'nueva@empresa.com')", [org]);
  await db.query("insert into company_reserved_seats values($1,'reserved')", [org]);
  assert.equal((await one(db, 'select public.company_seat_usage($1) n', [org])).n, 4);
  await db.query("select public.tt_import_staff_without_email($1,$2,$3::jsonb)", [org, u(0), JSON.stringify([{ employeeNumber: 'OP-1', displayName: 'Ana' }])]);
  assert.equal((await one(db, 'select public.company_seat_usage($1) n', [org])).n, 5, 'the file without account now uses a seat for invitations too');
  await assert.rejects(() => db.query("select public.tt_import_staff_without_email($1,$2,$3::jsonb)", [org, u(0), JSON.stringify([{ employeeNumber: 'OP-2', displayName: 'Luis' }])]), /SEAT_LIMIT_NO_EMAIL/);
  assert.deepEqual((await one(db, 'select public.company_seat_breakdown($1) b', [org])).b, { members: 2, invitations: 1, reserved: 1, withoutAccount: 1 });
});

test('import staging carries the full assignment and refuses former members', async () => {
  const db = await setup();
  await stage(db, [{ email: 'ana@empresa.com', role: 'learner', employee_number: 'E-1', branch_code: 'nte', department: 'almacén', hired_on: '2026-12-01' }]);
  const row = await one(db, 'select employee_number,branch_id,department_id is not null d,hired_on::text h from company_import_rows');
  assert.deepEqual(row, { employee_number: 'E-1', branch_id: B1, d: true, h: '2026-12-01' });
  await assert.rejects(() => stage(db, [{ email: 'p2@empresa.com', role: 'learner' }]), /FORMER_MEMBER/);
  await assert.rejects(() => stage(db, [{ email: 'x@empresa.com', role: 'learner', branch_code: 'NTE' }]), /EMPLOYEE_NUMBER_REQUIRED/);
  await assert.rejects(() => stage(db, [{ email: 'x@empresa.com', role: 'learner', employee_number: 'E-9', branch_code: 'SUR' }]), /UNKNOWN_BRANCH/);
  await assert.rejects(() => stage(db, [{ email: 'x@empresa.com', role: 'learner', employee_number: 'E-8' }, { email: 'y@empresa.com', role: 'learner', employee_number: 'E-8' }]), /DUPLICATE_EMPLOYEE_NUMBER/);
  await db.query("insert into tt_employees(organization_id,user_id,employee_number,display_name) values($1,$2,'E-7','Con cuenta')", [org, u(1)]);
  await assert.rejects(() => stage(db, [{ email: 'x@empresa.com', role: 'learner', employee_number: 'E-7' }]), /EMPLOYEE_NUMBER_TAKEN/);
  assert.equal((await one(db, 'select count(*)::int n from company_import_rows')).n, 1, 'failed chunks leave nothing behind');
});

async function invited(db, email, number, extra = {}) {
  const inv = await one(db, "insert into organization_invitations(organization_id,email,invited_name) values($1,$2,'Invitada') returning id", [org, email]);
  await stage(db, [{ email, role: 'learner', employee_number: number, ...extra }]);
  await db.query('update company_import_rows set invitation_id=$1 where email=$2', [inv.id, email]);
  return inv.id;
}
const accept = (db, inv, user) => db.query('update organization_invitations set accepted_user_id=$2,accepted_at=now() where id=$1', [inv, user]);

test('accepting links the existing file without email and keeps its history', async () => {
  const db = await setup();
  await db.query("select public.tt_import_staff_without_email($1,$2,$3::jsonb)", [org, u(0), JSON.stringify([{ employeeNumber: 'OP-1', displayName: 'Ana Ruiz' }])]);
  const before = (await one(db, "select id from tt_employees where employee_number='OP-1'")).id;
  const inv = await invited(db, 'ana@empresa.com', 'OP-1', { branch_code: 'NTE' });
  const newUser = '00000000-0000-4000-8000-000000009999';
  await db.query("insert into hr_employee_contracts values($1,$2,null)", [org, newUser]);
  await accept(db, inv, newUser);
  const e = await one(db, "select id,user_id,branch_id from tt_employees where employee_number='OP-1'");
  assert.deepEqual(e, { id: before, user_id: newUser, branch_id: B1 });
  assert.equal((await one(db, 'select tt_employee_id from hr_employee_contracts')).tt_employee_id, before);
  assert.equal((await one(db, "select metadata->>'mode' m from organization_audit_log where action='onboarding_assignment_applied'")).m, 'linked');
});

test('accepting creates a new file, and conflicts never block the acceptance', async () => {
  const db = await setup();
  const inv = await invited(db, 'luis@empresa.com', 'E-2', { department: 'Almacén', hired_on: '2026-12-01' });
  const luis = '00000000-0000-4000-8000-000000008888';
  await accept(db, inv, luis);
  const e = await one(db, "select user_id,display_name,hired_on::text h,department_id is not null d from tt_employees where employee_number='E-2'");
  assert.deepEqual(e, { user_id: luis, display_name: 'Invitada', h: '2026-12-01', d: true });
  const inv2 = await invited(db, 'eva@empresa.com', 'E-3');
  await db.query("insert into tt_employees(organization_id,user_id,employee_number,display_name) values($1,$2,'E-3','Otra persona')", [org, u(1)]);
  await accept(db, inv2, '00000000-0000-4000-8000-000000007777');
  assert.equal((await one(db, "select metadata->>'mode' m from organization_audit_log where action='onboarding_assignment_skipped'")).m, 'number_taken');
  assert.equal((await one(db, "select accepted_user_id is not null a from organization_invitations where id=$1", [inv2])).a, true);
});
