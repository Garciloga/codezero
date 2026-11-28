import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const org = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002';
const u = n => `00000000-0000-4000-8000-${String(1000 + n).padStart(12, '0')}`;
const e = n => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const B = n => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`;
const D1 = '00000000-0000-4000-b000-000000000001';

async function setup() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role; create schema codezero_private;
    create table public.organizations(id uuid primary key);
    create table public.organization_memberships(organization_id uuid,user_id uuid,role text,active boolean);
    create table public.tt_branches(organization_id uuid,id uuid,active boolean default true,primary key(organization_id,id));
    create table public.tt_departments(organization_id uuid,id uuid,primary key(organization_id,id));
    create table public.tt_employees(organization_id uuid,id uuid,active boolean default true,department_id uuid,primary key(organization_id,id));
    create table public.tt_presence_settings(organization_id uuid,branch_id uuid,enabled boolean,primary key(organization_id,branch_id));
    create function codezero_private.tt_append_only() returns trigger language plpgsql as
      $$ begin raise exception 'APPEND_ONLY:%', tg_table_name using errcode='42501'; end $$;
    create function codezero_private.tt_role(p_org uuid,p_user uuid) returns text language sql stable as
      $$ select role from public.organization_memberships where organization_id=p_org and user_id=p_user and active $$;`);
  await db.query('insert into organizations values($1),($2)', [org, other]);
  await db.query("insert into organization_memberships values($1,$2,'owner',true),($1,$3,'manager',true),($4,$5,'owner',true)", [org, u(0), u(1), other, u(9)]);
  for (const n of [1, 2, 3]) await db.query('insert into tt_branches values($1,$2,true)', [org, B(n)]);
  await db.query('insert into tt_branches values($1,$2,false)', [org, B(4)]);
  await db.query('insert into tt_branches values($1,$2,true)', [other, B(5)]);
  await db.query('insert into tt_presence_settings values($1,$2,true),($1,$3,true),($1,$4,false)', [org, B(1), B(2), B(3)]);
  await db.query('insert into tt_departments values($1,$2)', [org, D1]);
  await db.query('insert into tt_employees values($1,$2,true,$3),($1,$4,true,null),($1,$5,true,$3)', [org, e(1), D1, e(2), e(3)]);
  await db.exec(readFileSync('supabase/migrations/20261127230000_tt_multisite_presence.sql', 'utf8'));
  return db;
}
const set = (db, actor, scope, target, mode, branches) =>
  db.query('select public.tt_set_presence_policy($1,$2,$3,$4,$5,$6::uuid[]) r', [org, actor, scope, target, mode, branches]).then(r => r.rows[0].r);
const resolve = (db, emp) => db.query('select public.tt_resolve_presence_policy($1,$2) r', [org, emp]).then(r => r.rows[0]?.r ?? null);

test('hierarchy: employee overrides department, department overrides organization, none means legacy', async () => {
  const db = await setup();
  assert.equal(await resolve(db, e(1)), null);
  await set(db, u(0), 'ORGANIZATION', null, 'REQUIRED', [B(1)]);
  await set(db, u(0), 'DEPARTMENT', D1, 'REQUIRED', [B(1), B(2)]);
  await set(db, u(0), 'EMPLOYEE', e(3), 'NOT_REQUIRED', []);
  assert.deepEqual(await resolve(db, e(2)), { source: 'ORGANIZATION', mode: 'REQUIRED', authorizedBranchIds: [B(1)] });
  assert.deepEqual((await resolve(db, e(1))).authorizedBranchIds, [B(1), B(2)]);
  assert.equal((await resolve(db, e(1))).source, 'DEPARTMENT');
  assert.deepEqual(await resolve(db, e(3)), { source: 'EMPLOYEE', mode: 'NOT_REQUIRED', authorizedBranchIds: [] });
  await db.query('select public.tt_clear_presence_policy($1,$2,$3,$4)', [org, u(0), 'EMPLOYEE', e(3)]);
  assert.equal((await resolve(db, e(3))).source, 'DEPARTMENT');
});

test('validation: admins only, branches of the company, active and with presence configured', async () => {
  const db = await setup();
  await assert.rejects(() => set(db, u(1), 'ORGANIZATION', null, 'REQUIRED', [B(1)]), /FORBIDDEN/);
  await assert.rejects(() => set(db, u(9), 'ORGANIZATION', null, 'REQUIRED', [B(1)]), /FORBIDDEN/);
  await assert.rejects(() => set(db, u(0), 'ORGANIZATION', null, 'REQUIRED', []), /BRANCHES_REQUIRED/);
  await assert.rejects(() => set(db, u(0), 'ORGANIZATION', null, 'REQUIRED', [B(4)]), /INVALID_BRANCH/);
  await assert.rejects(() => set(db, u(0), 'ORGANIZATION', null, 'REQUIRED', [B(5)]), /INVALID_BRANCH/);
  await assert.rejects(() => set(db, u(0), 'ORGANIZATION', null, 'REQUIRED', [B(3)]), /BRANCH_PRESENCE_NOT_CONFIGURED/);
  await assert.rejects(() => set(db, u(0), 'DEPARTMENT', e(1), 'REQUIRED', [B(1)]), /INVALID_TARGET/);
  await assert.rejects(() => set(db, u(0), 'ORGANIZATION', e(1), 'REQUIRED', [B(1)]), /INVALID_TARGET/);
  const ok = await set(db, u(0), 'ORGANIZATION', null, 'REQUIRED', [B(2), B(1), B(1)]);
  assert.equal(ok.branches, 2, 'duplicates collapse');
});

test('every change is kept in an immutable history with the previous value', async () => {
  const db = await setup();
  await set(db, u(0), 'ORGANIZATION', null, 'REQUIRED', [B(1)]);
  await set(db, u(0), 'ORGANIZATION', null, 'REQUIRED', [B(1), B(2)]);
  await db.query('select public.tt_clear_presence_policy($1,$2,$3,null)', [org, u(0), 'ORGANIZATION']);
  const h = (await db.query('select action,mode,previous_mode,cardinality(authorized_branch_ids) n,cardinality(previous_branch_ids) p from tt_presence_policy_history order by id')).rows;
  assert.deepEqual(h.map(r => [r.action, r.n, r.p]), [['SET', 1, null], ['SET', 2, 1], ['CLEARED', null, 2]]);
  await assert.rejects(() => db.query('delete from tt_presence_policy_history'), /APPEND_ONLY/);
  await assert.rejects(() => db.query("update tt_presence_policy_history set action='SET'"), /APPEND_ONLY/);
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    await assert.rejects(() => db.query('select * from public.tt_presence_policies'), /permission denied/);
    await assert.rejects(() => db.query('select public.tt_resolve_presence_policy(null,null)'), /permission denied/);
    await db.exec('reset role');
  }
});
