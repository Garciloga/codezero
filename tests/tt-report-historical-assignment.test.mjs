/** Enterprise 860 · bloque 10: filtro y columna del departamento que la persona tenía en la fecha. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const org = '00000000-0000-4000-8000-000000000001', emp = '00000000-0000-4000-8000-000000000002';
const OPS = '00000000-0000-4000-a000-000000000001', ALM = '00000000-0000-4000-a000-000000000002', VTA = '00000000-0000-4000-a000-000000000003';

async function setup() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema codezero_private;
    create table public.ops_jobs(id uuid); create table public.tt_departments(organization_id uuid,id uuid,name text);
    create table public.tt_employees(organization_id uuid,id uuid,branch_id uuid,department_id uuid);
    create table public.tt_employee_assignment_log(id bigserial primary key,organization_id uuid,employee_id uuid,from_branch_id uuid,to_branch_id uuid,
      from_department_id uuid,to_department_id uuid,changed_at timestamptz);
    create table public.tt_calculated_timecards(id uuid primary key default gen_random_uuid(),organization_id uuid,employee_id uuid,work_date_local date,effective_start_utc timestamptz);
    create function public.tt_report_assignment_scope(p_organization uuid,p_from date,p_to date,p_supervisor uuid,p_team uuid,p_verified_branch uuid,p_pending_incidents boolean default false)
      returns setof public.tt_calculated_timecards language sql stable as
      $$ select * from public.tt_calculated_timecards where organization_id=p_organization and work_date_local between p_from and p_to $$;`);
  await db.query(`insert into tt_departments values($1,$2,'Operaciones'),($1,$3,'Almacén'),($1,$4,'Ventas')`, [org, OPS, ALM, VTA]);
  // Hoy está en Ventas: Operaciones → Almacén el 10 nov, Almacén → Ventas el 20 nov.
  await db.query('insert into tt_employees values($1,$2,null,$3)', [org, emp, VTA]);
  await db.query(`insert into tt_employee_assignment_log(organization_id,employee_id,from_department_id,to_department_id,changed_at)
    values($1,$2,$3,$4,'2026-11-10T15:00:00Z'),($1,$2,$4,$5,'2026-11-20T15:00:00Z')`, [org, emp, OPS, ALM, VTA]);
  for (const [day, start] of [['2026-11-05', '2026-11-05T14:00:00Z'], ['2026-11-12', null], ['2026-11-25', '2026-11-25T14:00:00Z']])
    await db.query('insert into tt_calculated_timecards(organization_id,employee_id,work_date_local,effective_start_utc) values($1,$2,$3,$4)', [org, emp, day, start]);
  await db.exec(readFileSync('supabase/migrations/20261128030000_tt_report_historical_assignment.sql', 'utf8'));
  return db;
}

test('department at a date follows the assignment log, before, between and after transfers', async () => {
  const db = await setup();
  const at = async t => (await db.query('select department_id d from public.tt_assignment_at($1,$2,$3)', [org, emp, t])).rows[0].d;
  assert.equal(await at('2026-11-01T00:00:00Z'), OPS, 'before any change: the origin of the first change');
  assert.equal(await at('2026-11-15T00:00:00Z'), ALM);
  assert.equal(await at('2026-11-28T00:00:00Z'), VTA);
});

test('historical filter and column use the department of each card date, not the current one', async () => {
  const db = await setup();
  const scope = async dept => (await db.query("select work_date_local::text d from public.tt_report_department_scope($1,'2026-11-01','2026-11-30',$2,null,null,null,false) order by 1", [org, dept])).rows.map(r => r.d);
  assert.deepEqual(await scope(OPS), ['2026-11-05']);
  assert.deepEqual(await scope(ALM), ['2026-11-12'], 'a card without effective start uses midday of its date');
  assert.deepEqual(await scope(VTA), ['2026-11-25']);
  const ids = (await db.query('select id from tt_calculated_timecards order by work_date_local')).rows.map(r => r.id);
  const names = (await db.query('select department_name n from public.tt_report_departments_at($1,$2) d join tt_calculated_timecards c on c.id=d.card_id order by c.work_date_local', [org, ids])).rows.map(r => r.n);
  assert.deepEqual(names, ['Operaciones', 'Almacén', 'Ventas']);
  const other = '00000000-0000-4000-8000-000000000099';
  assert.equal((await db.query('select count(*)::int n from public.tt_report_departments_at($1,$2)', [other, ids])).rows[0].n, 0, 'another organization sees nothing');
});

test('employee without changes keeps the current department; queue and route accept only "historical"', async () => {
  const db = await setup();
  const solo = '00000000-0000-4000-8000-000000000003';
  await db.query('insert into tt_employees values($1,$2,null,$3)', [org, solo, OPS]);
  assert.equal((await db.query("select department_id d from public.tt_assignment_at($1,$2,now())", [org, solo])).rows[0].d, OPS);
  const route = readFileSync('app/api/v1/timecards/history/export/route.ts', 'utf8');
  assert.match(route, /departmentScope && departmentScope !== "historical"/);
  assert.match(route, /departmentScope != null && departmentScope !== "historical"/);
  assert.match(route, /if \(!a\.isAdmin\) return json\(\{error:"FORBIDDEN"\},403\)/);
  assert.match(route, /need:"admin",rate:\["attendance-report-request"/);
  assert.match(route, /\.eq\("created_by",actor\.userId\)/, 'only the requester downloads queued reports');
  const sql = readFileSync('supabase/migrations/20261128030000_tt_report_historical_assignment.sql', 'utf8');
  assert.match(sql, /ATTENDANCE_REPORT_PERMISSION_REVOKED/, 'snapshot rechecks the requester role');
  assert.match(sql, /v_historical and history\.department_id = v_department/);
});
