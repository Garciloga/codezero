#!/usr/bin/env node
/**
 * Enterprise 860 · bloque 14: concurrencia real y benchmark de reportes sobre PostgreSQL.
 * Crea una base temporal, carga las migraciones del plan sobre un esquema mínimo y lanza
 * operaciones en paralelo con conexiones distintas. Nunca toca QA ni producción.
 *
 *   E860_DATABASE_URL=postgres://postgres@localhost:54329/postgres NODE_PATH=/ruta/a/node_modules \
 *     node scripts/enterprise-860-concurrency.mjs
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const url = process.env.E860_DATABASE_URL;
if (!url) { console.error('Falta E860_DATABASE_URL (PostgreSQL desechable, nunca QA ni producción).'); process.exit(2); }
if (/supabase\.co|pooler\.supabase/i.test(url)) { console.error('Rechazado: esta prueba crea y borra una base; usa un PostgreSQL local.'); process.exit(2); }
const require = createRequire(process.env.NODE_PATH ? process.env.NODE_PATH.split(':')[0] + '/' : import.meta.url);
const { Client, Pool } = require('pg');

const ORG = '00000000-0000-4000-8000-000000000001';
const OWNER = '00000000-0000-4000-8000-000000001000';
const migration = f => readFileSync('supabase/migrations/' + f, 'utf8');
const SCHEMA = `
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role; exception when duplicate_object then null; end $$;
create extension if not exists pgcrypto; create schema codezero_private;
create table public.organizations(id uuid primary key, active boolean default true);
create table public.profiles(id uuid primary key, email text, status text default 'active');
create table public.organization_memberships(organization_id uuid,user_id uuid,role text,active boolean);
create table public.organization_contracts(organization_id uuid,seat_limit int,active boolean,valid_until timestamptz);
create table public.organization_audit_log(organization_id uuid,actor_id uuid,target_id uuid,action text,metadata jsonb);
create table public.organization_teams(organization_id uuid,id uuid default gen_random_uuid(),name text);
create table public.organization_invitations(id uuid primary key default gen_random_uuid(),organization_id uuid,email text,invited_name text,
  accepted_user_id uuid,accepted_at timestamptz,revoked_at timestamptz,expires_at timestamptz default now()+interval '7 days');
create table public.company_reserved_seats(organization_id uuid,state text);
create table public.tt_branches(organization_id uuid,id uuid primary key default gen_random_uuid(),code text,active boolean default true);
create table public.tt_departments(organization_id uuid,id uuid primary key default gen_random_uuid(),name text);
create table public.hr_employee_contracts(organization_id uuid,user_id uuid,tt_employee_id uuid);
create table public.tt_employees(organization_id uuid,id uuid default gen_random_uuid(),user_id uuid,employee_number text,display_name text,
  branch_id uuid,department_id uuid,hired_on date,active boolean default true,primary key(organization_id,id),
  unique(organization_id,employee_number),unique(organization_id,user_id));
create table public.company_import_staging(id uuid primary key default gen_random_uuid(),organization_id uuid,actor_id uuid,request_id uuid,fingerprint text,file_name text,
  unique(organization_id,actor_id,request_id));
create table public.company_import_rows(id uuid primary key default gen_random_uuid(),batch_id uuid,organization_id uuid,created_by uuid,email text,display_name text,
  job_title text,role text,team_id uuid,reports_to uuid,invitation_id uuid,updated_at timestamptz default now());
create table public.tt_employee_assignment_log(id bigserial primary key,organization_id uuid,employee_id uuid,from_branch_id uuid,to_branch_id uuid,
  from_department_id uuid,to_department_id uuid,changed_at timestamptz);
create table public.tt_calculated_timecards(id uuid primary key default gen_random_uuid(),organization_id uuid,employee_id uuid,work_date_local date,effective_start_utc timestamptz);
create index on public.tt_calculated_timecards(organization_id,work_date_local);
create index on public.tt_employee_assignment_log(organization_id,employee_id,changed_at);
create table public.ops_jobs(id uuid);
create function codezero_private.tt_role(p_org uuid,p_user uuid) returns text language sql stable as
  $$ select role from public.organization_memberships where organization_id=p_org and user_id=p_user and active $$;
create function codezero_private.platform_internal_org(p uuid) returns boolean language sql as $$ select false $$;
create function codezero_private.company_verified_email(p uuid) returns text language sql as $$ select lower(email) from public.profiles where id=p $$;
create function public.company_can_invite(p_org uuid,p_actor uuid,p_team uuid) returns boolean language sql as
  $$ select exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_actor and active and role in ('owner','admin')) $$;
create function public.company_seat_usage(p_org uuid) returns integer language sql as $$ select 0 $$;
create function public.tt_report_assignment_scope(p_organization uuid,p_from date,p_to date,p_supervisor uuid,p_team uuid,p_verified_branch uuid,p_pending_incidents boolean default false)
  returns setof public.tt_calculated_timecards language sql stable as
  $$ select * from public.tt_calculated_timecards where organization_id=p_organization and work_date_local between p_from and p_to $$;`;

const ms = t0 => Math.round(Number(process.hrtime.bigint() - t0) / 1e6);
async function settle(n, fn) { const r = await Promise.allSettled(Array.from({ length: n }, (_, i) => fn(i))); return r; }

const admin = new Client({ connectionString: url }); await admin.connect();
const dbName = 'e860_' + Date.now();
await admin.query(`create database ${dbName}`);
const dbUrl = (() => { const u = new URL(url); u.pathname = '/' + dbName; return u.toString(); })();
const pool = new Pool({ connectionString: dbUrl, max: 40 });
const report = { database: 'PostgreSQL desechable', scenarios: {} };
try {
  await pool.query(SCHEMA);
  await pool.query(migration('20261127220000_tt_staff_without_email.sql'));
  await pool.query(migration('20261128000000_company_onboarding_assignments.sql'));
  await pool.query(migration('20261128010000_tt_punch_batch_serialization.sql'));
  await pool.query(migration('20261128030000_tt_report_historical_assignment.sql'));
  await pool.query('insert into organizations values($1)', [ORG]);
  await pool.query("insert into profiles(id,email) values($1,'owner@empresa.test')", [OWNER]);
  await pool.query("insert into organization_memberships values($1,$2,'owner',true)", [ORG, OWNER]);

  // 1) 30 dispositivos quieren el turno de la misma persona a la vez: solo uno lo obtiene.
  const emp = (await pool.query("insert into tt_employees(organization_id,user_id,employee_number,display_name) values($1,$2,'E-0','Dueña') returning id", [ORG, OWNER])).rows[0].id;
  let t0 = process.hrtime.bigint();
  const locks = await settle(30, () => pool.query('select public.tt_acquire_punch_lock($1,$2,$3,30) r', [ORG, emp, randomUUID()]).then(r => r.rows[0].r));
  report.scenarios.punchLock = { attempts: 30, granted: locks.filter(r => r.status === 'fulfilled' && r.value === true).length, errors: locks.filter(r => r.status === 'rejected').length, ms: ms(t0) };

  // 2) Cupo de 20 con 1 miembro: 40 altas sin correo simultáneas → 19 entran, 21 rechazadas con SEAT_LIMIT_NO_EMAIL.
  await pool.query(`create or replace function public.company_seat_usage(p_org uuid) returns integer language sql stable set search_path='' as $$
    select (select count(*) from public.organization_memberships where organization_id=p_org and active)::int
     + (select count(*) from public.tt_employees e where e.organization_id=p_org and e.active and e.user_id is null)::int $$`);
  await pool.query("insert into organization_contracts values($1,20,true,now()+interval '30 days')", [ORG]);
  t0 = process.hrtime.bigint();
  const seats = await settle(40, i => pool.query('select public.tt_import_staff_without_email($1,$2,$3::jsonb) r', [ORG, OWNER, JSON.stringify([{ employeeNumber: 'OP-' + i, displayName: 'Persona ' + i }])]));
  const unlinked = (await pool.query('select count(*)::int n from tt_employees where user_id is null and active')).rows[0].n;
  report.scenarios.seatCapacity = { limit: 20, members: 1, attempts: 40, created: seats.filter(r => r.status === 'fulfilled').length,
    rejectedSeatLimit: seats.filter(r => r.status === 'rejected' && /SEAT_LIMIT/.test(r.reason.message)).length,
    otherErrors: seats.filter(r => r.status === 'rejected' && !/SEAT_LIMIT/.test(r.reason.message)).map(r => r.reason.message).slice(0, 3),
    usageAfter: (await pool.query('select public.company_seat_usage($1) n', [ORG])).rows[0].n, unlinkedFiles: unlinked, ms: ms(t0) };

  // 3) El mismo lote de importación reenviado 20 veces a la vez: un solo lote.
  const request = randomUUID(), fingerprint = 'b'.repeat(64);
  const rows = JSON.stringify(Array.from({ length: 500 }, (_, i) => ({ email: `alta${i}@empresa.test`, role: 'learner', employee_number: 'N-' + i })));
  t0 = process.hrtime.bigint();
  const staged = await settle(20, () => pool.query('select public.stage_company_import($1,$2,$3,$4,$5,$6::jsonb) r', [ORG, OWNER, request, fingerprint, 'altas.xlsx', rows]).then(r => r.rows[0].r));
  const batches = new Set(staged.filter(r => r.status === 'fulfilled').map(r => r.value));
  report.scenarios.importIdempotency = { attempts: 20, distinctBatches: batches.size, rows: (await pool.query('select count(*)::int n from company_import_rows')).rows[0].n,
    errors: staged.filter(r => r.status === 'rejected').map(r => r.reason.message).slice(0, 3), ms: ms(t0) };

  // 4) Benchmark: 5000 tarjetas de 250 personas con transferencias; filtro y columna por departamento histórico.
  const deps = (await pool.query("insert into tt_departments(organization_id,name) select $1,'Depto '||g from generate_series(1,5) g returning id", [ORG])).rows.map(r => r.id);
  await pool.query(`insert into tt_employees(organization_id,employee_number,display_name,department_id,active)
    select $1,'B-'||g,'Persona '||g,($2::uuid[])[1+(g%5)],false from generate_series(1,250) g`, [ORG, deps]);
  await pool.query(`insert into tt_employee_assignment_log(organization_id,employee_id,from_department_id,to_department_id,changed_at)
    select organization_id,id,department_id,($2::uuid[])[1+((substr(employee_number,3)::int+1)%5)],'2026-11-15T12:00:00Z' from tt_employees where organization_id=$1 and employee_number like 'B-%'`, [ORG, deps]);
  await pool.query(`insert into tt_calculated_timecards(organization_id,employee_id,work_date_local,effective_start_utc)
    select e.organization_id,e.id,d::date,d+time '14:00' from tt_employees e cross join generate_series('2026-11-01'::date,'2026-11-20'::date,interval '1 day') d
    where e.organization_id=$1 and e.employee_number like 'B-%'`, [ORG]);
  await pool.query('analyze');
  const cards = (await pool.query('select count(*)::int n from tt_calculated_timecards')).rows[0].n;
  t0 = process.hrtime.bigint();
  const scoped = (await pool.query("select count(*)::int n from public.tt_report_department_scope($1,'2026-11-01','2026-11-30',$2,null,null,null,false)", [ORG, deps[0]])).rows[0].n;
  const scopeMs = ms(t0);
  const ids = (await pool.query('select array_agg(id) a from (select id from tt_calculated_timecards order by work_date_local limit 1000) x')).rows[0].a;
  t0 = process.hrtime.bigint();
  const named = (await pool.query('select count(*)::int n from public.tt_report_departments_at($1,$2)', [ORG, ids])).rows[0].n;
  report.scenarios.historicalReport = { cards, departmentScopeRows: scoped, departmentScopeMs: scopeMs, columnRows: named, columnMsPer1000: ms(t0) };
} finally {
  await pool.end();
  await admin.query(`drop database if exists ${dbName}`);
  await admin.end();
}
const s = report.scenarios;
report.pass = s.punchLock.granted === 1 && s.punchLock.errors === 0
  && s.seatCapacity.created === 19 && s.seatCapacity.usageAfter === 20 && s.seatCapacity.otherErrors.length === 0
  && s.importIdempotency.distinctBatches === 1 && s.importIdempotency.rows === 500 && s.importIdempotency.errors.length === 0
  && s.historicalReport.cards === 5000 && s.historicalReport.columnRows === 1000;
console.log(JSON.stringify(report, null, 2));
process.exit(report.pass ? 0 : 1);
