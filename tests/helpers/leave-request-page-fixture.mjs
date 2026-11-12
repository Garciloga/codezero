import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {loadTs} from './load-typescript.mjs';
export const {decodeLeaveRequestCursor, encodeLeaveRequestCursor} = loadTs('lib/leave/request-page.ts');
export const org = '11111111-1111-4111-8111-111111111111', employee = '22222222-2222-4222-8222-222222222222';
export const other = '33333333-3333-4333-8333-333333333333';
export const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const created = '2026-11-12T12:00:00.123456+00:00';
export function leaveRequestPageFixture({apiCap = 1000, denied = false, isAdmin = false, failure = false, missingCount = false, readerFile = 'app/api/v1/leave/requests/route.ts'} = {}) {
  const reads = [], employment = [];
  const rows = Array.from({length: 205}, (_, n) => ({id: id(n + 1), tenant_id: org, employee_id: employee,
    policy_id: id(500), created_at: created, start_date: '2026-11-01', end_date: '2026-11-01',
    status: 'APPROVED', net_deductible_units: 1, excluded_dates_breakdown: []}));
  rows.push({...rows[0], id: id(9001), tenant_id: other}, {...rows[0], id: id(9002), employee_id: other}, {...rows[0], id: id(9003), start_date: '2024-01-01'});
  const admin = createClient('https://example.supabase.co', 'validation-placeholder', {
    auth: {persistSession: false, autoRefreshToken: false}, global: {fetch: async (input, options) => {
      const url = new URL(String(input)), q = url.searchParams; reads.push(url); assert.equal(options.method, 'GET');
      if (failure) return Response.json({message: 'fixture error'}, {status: 400});
      let selected = rows.filter(row => ['tenant_id', 'employee_id', 'start_date'].every(column => {
        const filter = q.get(column); if (!filter) return true;
        const split = filter.indexOf('.'), op = filter.slice(0, split), value = filter.slice(split + 1);
        assert.ok(['eq', 'gte'].includes(op)); return op === 'eq' ? row[column] === value : row[column] >= value;
      }));
      const cursor = q.get('or');
      if (cursor) {
        const match = cursor.match(/^\(created_at\.lt\.(.+),and\(created_at\.eq\.(.+),id\.lt\.([0-9a-f-]{36})\)\)$/i);
        assert.ok(match); assert.equal(match[1], match[2]);
        selected = selected.filter(row => row.created_at < match[1] || row.created_at === match[1] && row.id < match[3]);
      }
      selected.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
      const count = selected.length;
      selected = selected.slice(0, Math.min(apiCap, Number(q.get('limit'))));
      const columns=q.get('select').split(',');
      selected=selected.map(row=>Object.fromEntries(columns.map(column=>[column,row[column]])));
      return Response.json(selected, {headers: missingCount ? {} : {'Content-Range': `0-${Math.max(0, selected.length - 1)}/${count}`}});
    }},
  });
  const {GET} = loadTs(readerFile, {
    '../../../../../lib/time-tracking/server': {
      ttActor: async (req, requestedOrg, options) => {
        assert.equal(options.need, 'member'); assert.equal(options.mutating, false); assert.deepEqual(options.rate, ['leave-list', 120]);
        return denied ? {error: Response.json({error: 'FORBIDDEN'}, {status: 403})} : {admin, org, employeeId: employee, isAdmin};
      }, isUuid: value => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value), json: (body, status = 200) => Response.json(body, {status}),
    },
    '../../../../../lib/hr/employment-window-server': {readEmployeeFirstStart: async (...args) => {employment.push(args); return '2025-01-01';}},
    '../../../../../lib/leave/server': {submitLeave() {throw Error('Unexpected write');}},
  });
  return {reads, employment, get: (params = '') => GET(new Request(`https://fixture.invalid/api/v1/leave/requests?organizationId=${org}${params}`))};
}

