import {loadTs} from './load-typescript.mjs';
export const overtimeOrg = 'fixture-org';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export function overtimeMetricsFixture({readerFile = 'lib/time-tracking/overtime-metrics.ts', employees = 1201,
  cards = 1501, planned = 1501, apiCap = 1000, errorTable, failAfterFirst = false,
  missingCount = false, emptyAfterFirst = false, repeatPage = false} = {}) {
  const calls = [], frequencies = new Map();
  const common = {organization_id: overtimeOrg};
  const rows = {
    tt_employees: Array.from({length: employees}, (_, n) => ({...common, id: id(n + 1), display_name: `Persona ${n}`, active: true})),
    tt_calculated_timecards: Array.from({length: cards}, (_, n) => ({...common, id: id(n + 1), employee_id: id(1), work_date_local: '2026-11-10', overtime_minutes: 1})),
    tt_overtime_requests: Array.from({length: planned}, (_, n) => ({...common, id: id(n + 1), employee_id: id(1), status: 'APPROVED', work_date_local: n < 500 ? '2026-11-10' : '2026-11-11', requested_minutes: 2})),
  };
  // Rows from another company and out-of-scope dates/status must never enter a page or count.
  rows.tt_employees.push({...common, id: id(900001), organization_id: 'other-org', active: true}, {...common, id: id(900002), active: false});
  rows.tt_calculated_timecards.push({...common, id: id(900001), employee_id: id(1), work_date_local: '2026-11-20', overtime_minutes: 999});
  rows.tt_overtime_requests.push({...common, id: id(900001), employee_id: id(1), work_date_local: '2026-11-11', status: 'PENDING', requested_minutes: 999});
  const admin = {from(table) {
    const q = {table, filters: []};
    const builder = {then(resolve, reject) {
      calls.push(q); const number = (frequencies.get(table) ?? 0) + 1; frequencies.set(table, number);
      if (table === errorTable && (!failAfterFirst || number > 1)) return Promise.resolve({data: null, error: {message: 'fixture error'}, count: null}).then(resolve, reject);
      if (table === 'tt_organization_settings') return Promise.resolve({data: {week_starts_on: 1}, error: null}).then(resolve, reject);
      if (table === 'tt_approval_settings') return Promise.resolve({data: {weekly_overtime_limit_minutes: 540, warning_percent: 80}, error: null}).then(resolve, reject);
      let data = rows[table].filter(row => q.filters.every(([method, key, value]) => {
        if (method === 'eq') return row[key] === value;
        if (method === 'gt') return repeatPage ? true : row[key] > value;
        if (method === 'gte') return row[key] >= value;
        if (method === 'lt') return row[key] < value;
        return true;
      }));
      const count = q.filters.some(f => f[0] === 'select' && f[2]?.count === 'exact') && !missingCount ? data.length : null;
      if (q.filters.some(f => f[0] === 'order')) data.sort((a, b) => a.id.localeCompare(b.id));
      const maximum = q.filters.find(f => f[0] === 'limit')?.[1] ?? Infinity;
      data = data.slice(0, Math.min(maximum, apiCap));
      if (emptyAfterFirst && number > 1) data = [];
      return Promise.resolve({data, error: null, count}).then(resolve, reject);
    }};
    for (const method of ['select', 'eq', 'gt', 'gte', 'lt', 'order', 'limit', 'maybeSingle']) {
      builder[method] = (...args) => {q.filters.push([method, ...args]); return builder;};
    }
    return builder;
  }};
  const read = loadTs(readerFile, {
    '../leave/engine': {dateInZone: () => '2026-11-12'}, './server': {weekStartOf: () => '2026-11-09'},
  }).loadOvertimeMetrics;
  return {calls, read: () => read(admin, overtimeOrg, 'America/Mexico_City')};
}
