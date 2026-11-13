import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {createClient} from '@supabase/supabase-js';
import {loadTs} from './load-typescript.mjs';

export const cycleFixtureIds = {
  org: '11111111-1111-4111-8111-111111111111', employee: '22222222-2222-4222-8222-222222222222',
  policy: '44444444-4444-4444-8444-444444444444', bucket: '00000000-0000-4000-8000-000000000001',
};
export async function leaveCyclePaginationFixture({entries = 2101, buckets = 1, apiCap = 1000,
  failLater = false, missingCount = false, emptyLater = false, readerFile = 'lib/leave/cycles-server.ts'} = {}) {
  const db = new PGlite(), requests = [], ids = cycleFixtureIds;
  await db.exec(`
    create table employee_accrual_buckets (id uuid primary key, tenant_id uuid, employee_id uuid, policy_id uuid,
      effective_from date, expires_at date, cycle_label text);
    create table leave_ledger_entries (id uuid primary key, tenant_id uuid, employee_id uuid, policy_id uuid,
      bucket_id uuid, effective_date date, transaction_type text, units_delta numeric(8,4));
  `);
  await db.query(`insert into employee_accrual_buckets
    select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,$1,$2,$3,'2025-01-01','2027-01-01','fixture'
    from generate_series(1,$4::int) n`, [ids.org, ids.employee, ids.policy, buckets]);
  await db.query(`insert into leave_ledger_entries
    select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,$1,$2,$3,$4,
      case when n<=800 then date '2025-12-31' else date '2026-11-01' end,
      case n when 2098 then 'TAKEN_DEDUCTION' when 2099 then 'CARRYOVER_IN'
        when 2100 then 'MANUAL_ADJUSTMENT' when 2101 then 'PENDING_HOLD' else 'ACCRUAL_GRANT' end,
      case n when 2098 then -2 when 2099 then 3 when 2100 then -0.5 when 2101 then -0.25 else 1 end
    from generate_series(1,$5::int) n`, [ids.org, ids.employee, ids.policy, ids.bucket, entries]);
  const admin = createClient('https://example.supabase.co', 'validation-placeholder', {
    auth: {persistSession: false, autoRefreshToken: false},
    global: {fetch: async (input, options) => {
      const url = new URL(String(input)), table = url.pathname.split('/').at(-1), q = url.searchParams;
      requests.push(url); assert.equal(options.method, 'GET');
      if (table === 'tt_employees') {
        assert.equal(q.get('organization_id'), 'eq.' + ids.org); assert.equal(q.get('id'), 'eq.' + ids.employee);
        return Response.json([{id: ids.employee, user_id: ids.employee, hired_on: '2025-01-01', terminated_on: null}]);
      }
      if (table === 'employee_time_off_policy_assignments') {
        assert.equal(q.get('tenant_id'), 'eq.' + ids.org); assert.equal(q.get('employee_id'), 'eq.' + ids.employee);
        return Response.json([{policy_id: ids.policy, effective_from: '2025-01-01', effective_to: null}]);
      }
      if (table === 'time_off_policies') return Response.json([{id: ids.policy, name: 'Fixture', policy_config: {
        allowance_cycle: {basis: 'CALENDAR', startMonth: 1, durationMonths: 12, fixedUnits: 24}, unit_settings: {tracking_unit: 'DAYS'},
      }}]);
      assert.ok(['employee_accrual_buckets', 'leave_ledger_entries'].includes(table));
      const cursor = q.get('or');
      if (table === 'leave_ledger_entries' && cursor && failLater) return Response.json({message: 'fixture error'}, {status: 503});
      const columns = q.get('select').split(',');
      const allowed = new Set(['id', 'effective_from', 'expires_at', 'cycle_label', 'bucket_id', 'effective_date', 'transaction_type', 'units_delta']);
      assert.ok(columns.every(c => allowed.has(c)));
      const clauses = [], values = [];
      for (const column of ['tenant_id', 'employee_id', 'policy_id', 'effective_from', 'effective_date', 'id']) {
        for (const filter of q.getAll(column)) {
          const split = filter.indexOf('.'), operator = filter.slice(0, split), value = filter.slice(split + 1);
          const sqlOperator = {eq: '=', lte: '<=', gt: '>'}[operator]; assert.ok(sqlOperator);
          values.push(value); clauses.push(`${column}${sqlOperator}$${values.length}`);
        }
      }
      if (cursor) {
        const match = cursor.match(/^\(effective_date\.gt\.(\d{4}-\d{2}-\d{2}),and\(effective_date\.eq\.(\d{4}-\d{2}-\d{2}),id\.gt\.([0-9a-f-]{36})\)\)$/);
        assert.ok(match); assert.equal(match[1], match[2]);
        values.push(match[1], match[3]);
        clauses.push(`(effective_date>$${values.length-1} or (effective_date=$${values.length-1} and id>$${values.length}))`);
      }
      const where = clauses.join(' and ');
      const total = Number((await db.query(`select count(*) as n from ${table} where ${where}`, values)).rows[0].n);
      const orders = (q.get('order') ?? '').split(',').filter(Boolean).map(order => {
        const [column, direction] = order.split('.'); assert.ok(['id', 'effective_date'].includes(column)); assert.ok(['asc', 'desc'].includes(direction));
        return `${column} ${direction}`;
      });
      // Reproducible admissible tie order for the old query, which omitted id.
      if (!orders.some(order => order.startsWith('id '))) orders.push('id asc');
      const limit = Math.min(apiCap, Number(q.get('limit') ?? 1000));
      const projection = columns.map(column => ['effective_date', 'effective_from', 'expires_at'].includes(column) ? `${column}::text as ${column}` : column).join(',');
      let data = (await db.query(`select ${projection} from ${table} where ${where} order by ${orders.join(',')} limit ${limit}`, values)).rows;
      if (cursor && emptyLater) data = [];
      const wantsCount = new Headers(options.headers).get('prefer')?.includes('count=exact');
      return Response.json(data, {headers: wantsCount && !missingCount ? {'Content-Range': `0-${Math.max(0,data.length-1)}/${total}`} : {}});
    }},
  });
  const readerFor = file => loadTs(file, {
    '../hr/employment-window-server': {readEmploymentGuard: async () => ({firstStart: '2025-01-01', windows: [{start: '2025-01-01', end: null}]})},
    '../time-tracking/paged-rows': loadTs('lib/time-tracking/paged-rows.ts'),
    './cycles': loadTs('lib/leave/cycles.ts'), '../hr/employee-contracts': loadTs('lib/hr/employee-contracts.ts'),
    '../hr/employment-dates': loadTs('lib/hr/employment-dates.ts'),
  }).loadLeaveCycleSummary;
  const args = {admin, org: ids.org, employeeId: ids.employee, month: '2026-11', today: '2026-11-12'};
  return {db, requests, read: () => readerFor(readerFile)(args), readFrom: file => readerFor(file)(args)};
}
