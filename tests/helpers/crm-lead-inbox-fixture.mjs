import {createClient} from '@supabase/supabase-js';
import {loadTs} from './load-typescript.mjs';
import {loaderQueryFixture} from './loader-query-fixture.mjs';

export const staffId = '11111111-1111-4111-8111-111111111111';
export const otherStaffId = '22222222-2222-4222-8222-222222222222';
export const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
export function leadRows(count) {
  return Array.from({length: count}, (_, i) => ({id: id(i + 1), account_id: id(i + 100001),
    channel: 'web', origin: '/fixture', company: 'Synthetic ' + i, contact_name: 'Fixture',
    contact_email: 'fixture@example.com', contact_phone: null, product: 'search',
    created_at: '2026-11-12T12:00:00Z', repeat_count: i % 3, account_created: i % 2 === 0}));
}
export function stateRows(count, user = staffId) {
  return Array.from({length: count}, (_, i) => ({intake_id: id(i + 1), user_id: user,
    archived_at: i % 3 === 0 ? '2026-11-11T12:00:00Z' : null}));
}
export function inboxReader(file = 'lib/crm-leads-server.ts') {
  return loadTs(file, {'./admin': {createAdminSupabase: () => {throw Error('Unexpected real client');}},
    './crm-leads': loadTs('lib/crm-leads.ts')}).loadLeadInbox;
}

/** Barriers group independent reads without relying on wall-clock latency. */
export function inboxFixture({leads = leadRows(1201), states = stateRows(901), fail = null,
  readerFile, decorate = true, hold = async () => {}, apiCap = Infinity} = {}) {
  const stats = {waves: 0, decorated: 0}, pending = [];
  let scheduled = false;
  const wait = query => new Promise(resolve => {
    pending.push(resolve);
    if (!scheduled) {
      scheduled = true;
      setImmediate(() => {
        stats.waves++; scheduled = false;
        pending.splice(0).forEach(done => done());
      });
    }
  }).then(async () => {
    await hold(query);
    if (fail?.(query)) throw Error('Fixture transport failed');
  });
  const fixture = loaderQueryFixture({crm_lead_intakes: leads, crm_lead_intake_reads: states}, {
    wait, apiCap, observe: (row, table) => table === 'crm_lead_intakes' && decorate ? new Proxy(row, {
      ownKeys(target) {stats.decorated++; return Reflect.ownKeys(target);},
    }) : row,
  });
  const read = inboxReader(readerFile);
  return {...fixture, stats, read: (filter = 'all', maxVisible = 200, user = staffId) => read(fixture.client, user, filter, maxVisible)};
}

/** Actual Supabase SDK serializes requests; only the HTTP transport is mocked. */
export function sdkInboxFixture({leads = leadRows(501), states = stateRows(501), fail = null,
  readerFile, apiCap = Infinity, mutate = (rows) => rows, countOverride = value => value} = {}) {
  const requests = [];
  const client = createClient('https://example.supabase.co', 'validation-placeholder', {
    auth: {persistSession: false, autoRefreshToken: false},
    global: {fetch: async (input, options) => {
      const url = new URL(String(input)), q = url.searchParams, table = url.pathname.split('/').at(-1);
      const headers = new Headers(options.headers);
      requests.push({url, method: options.method, prefer: headers.get('prefer')});
      if (fail?.(url)) return Response.json({message: 'fixture unavailable'}, {status: 503});
      let rows = table === 'crm_lead_intakes' ? [...leads] : [...states];
      if (q.has('user_id')) rows = rows.filter(row => 'eq.' + row.user_id === q.get('user_id'));
      const orders = q.get('order').split(',').map(order => order.split('.'));
      rows.sort((a, b) => {
        for (const [column, direction] of orders) {
          if (a[column] !== b[column]) return (a[column] > b[column] ? 1 : -1) * (direction === 'asc' ? 1 : -1);
        }
        return 0;
      });
      const total = rows.length, start = Number(q.get('offset') ?? 0), limit = Number(q.get('limit'));
      rows = mutate(rows.slice(start, start + Math.min(apiCap, limit)), url);
      const columns = q.get('select').split(',');
      const count = countOverride(total, url);
      const responseHeaders = headers.get('prefer')?.includes('count=exact') && count !== null
        ? {'Content-Range': `${start}-${Math.max(start, start + rows.length - 1)}/${count}`} : {};
      return Response.json(rows.map(row => Object.fromEntries(columns.map(c => [c, row[c]]))), {headers: responseHeaders});
    }},
  });
  const read = inboxReader(readerFile);
  return {requests, read: (filter = 'all', maxVisible = 200, user = staffId) => read(client, user, filter, maxVisible)};
}
