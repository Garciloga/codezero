import {PGlite} from '@electric-sql/pglite';
import {createClient} from '@supabase/supabase-js';
import {readFileSync} from 'node:fs';

export const BALANCE_FIXTURE = {
  org: '11111111-1111-4111-8111-111111111111',
  employee: '22222222-2222-4222-8222-222222222222',
  other: '33333333-3333-4333-8333-333333333333',
  policy: '44444444-4444-4444-8444-444444444444',
  today: '2026-11-11', firstStart: '2025-01-01',
};

/** Actual repository view, minimal local tables, real Supabase request builder.
 * Auth is mocked by the route tests; this is not a test of production RLS. */
export async function leaveBalanceFixture() {
  const db = new PGlite();
  await db.exec(`
    create table employee_accrual_buckets (
      id uuid primary key, tenant_id uuid, employee_id uuid, policy_id uuid,
      effective_from date, expires_at date, is_closed boolean default false,
      cycle_label text default 'fixture'
    );
    create table leave_ledger_entries (bucket_id uuid, units_delta numeric(12,4), effective_date date);
  `);
  const migration = readFileSync('supabase/migrations/20261109090100_leave_pto_ledger_security_attendance.sql', 'utf8');
  const view = migration.match(/create view public\.leave_bucket_balances[\s\S]*?group by[^;]+;/)?.[0];
  if (!view) throw Error('Balance view missing');
  await db.exec(view);
  const {org, employee, other, policy} = BALANCE_FIXTURE;
  await db.query(`insert into employee_accrual_buckets (id,tenant_id,employee_id,policy_id,effective_from,expires_at)
    select md5('expired-'||n)::uuid,$1,$2,$3,'2025-01-01','2025-12-31' from generate_series(1,240) n`, [org, employee, policy]);
  await db.query(`insert into employee_accrual_buckets (id,tenant_id,employee_id,policy_id,effective_from,expires_at)
    select md5('visible-'||n)::uuid,$1,$2,$3,'2025-01-01',
      case n%3 when 0 then null when 1 then date '2026-11-11' else date '2027-12-31' end
    from generate_series(1,12) n`, [org, employee, policy]);
  for (const [label, tenant, person, effective] of [
    ['foreign-org', other, employee, '2025-01-01'],
    ['foreign-person', org, other, '2025-01-01'],
    ['future', org, employee, '2027-01-01'],
    ['old-employment', org, employee, '2020-01-01'],
  ]) {
    await db.query(`insert into employee_accrual_buckets (id,tenant_id,employee_id,policy_id,effective_from)
      values(md5($1)::uuid,$2,$3,$4,$5)`, [label, tenant, person, policy, effective]);
  }
  await db.exec(`insert into leave_ledger_entries select id,1.2345,'2020-01-01' from employee_accrual_buckets`);
  const requests = [];
  let fail = false;
  const admin = createClient('https://example.supabase.co', 'validation-placeholder', {
    auth: {persistSession: false, autoRefreshToken: false},
    global: {fetch: async (input, options) => {
      const url = new URL(String(input));
      requests.push(url);
      if (fail) return Response.json({message: 'controlled failure'}, {status: 503});
      if (url.pathname !== '/rest/v1/leave_bucket_balances' || options.method !== 'GET') throw Error('Unexpected request');
      const columns = url.searchParams.get('select');
      if (columns !== 'policy_id,bucket_id,effective_from,expires_at,available_units') throw Error('Unexpected columns');
      const clauses = [], values = [];
      for (const column of ['tenant_id', 'employee_id', 'policy_id', 'effective_from']) {
        for (const filter of url.searchParams.getAll(column)) {
          const split = filter.indexOf('.'), operator = filter.slice(0, split), value = filter.slice(split + 1);
          const sqlOperator = {eq: '=', lte: '<=', gte: '>='}[operator];
          if (!sqlOperator) throw Error('Unexpected filter');
          values.push(value); clauses.push(`${column}${sqlOperator}$${values.length}`);
        }
      }
      const expiry = url.searchParams.get('or');
      if (expiry) {
        const match = expiry.match(/^\(expires_at\.is\.null,expires_at\.gte\.(\d{4}-\d{2}-\d{2})\)$/);
        if (!match) throw Error('Unexpected expiry filter');
        values.push(match[1]); clauses.push(`(expires_at is null or expires_at >= $${values.length})`);
      }
      const result = await db.query(`select ${columns} from leave_bucket_balances where ${clauses.join(' and ')}`, values);
      return Response.json(result.rows);
    }},
  });
  return {db, admin, requests, fail: () => {fail = true;}};
}
