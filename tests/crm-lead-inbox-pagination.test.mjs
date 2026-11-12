import test from 'node:test';
import assert from 'node:assert/strict';
import {sdkInboxFixture, leadRows, stateRows, staffId, otherStaffId, id} from './helpers/crm-lead-inbox-fixture.mjs';

const errorFor = table => new RegExp(table === 'crm_lead_intakes' ? 'LEADS_UNAVAILABLE' : 'LEAD_STATES_UNAVAILABLE');
const tables = ['crm_lead_intakes', 'crm_lead_intake_reads'];

test('short API pages still load complete intake and personal-state histories without gaps', async () => {
  const x = sdkInboxFixture({leads: leadRows(1201), states: [...stateRows(901), ...stateRows(20, otherStaffId)], apiCap: 100});
  const result = await x.read('everything', 10000);
  assert.equal(result.items.length, 1201); assert.equal(new Set(result.items.map(row => row.id)).size, 1201);
  assert.deepEqual(result.items.map(row => row.id), leadRows(1201).map(row => row.id).reverse());
  assert.equal(result.pending, 300); assert.equal(result.total, 900); assert.equal(result.archived, 301);
  assert.equal(result.truncated, false); assert.equal(x.requests.length, 23);
  for (const table of tables) {
    const pages = x.requests.filter(r => r.url.pathname.endsWith('/' + table));
    const count = table === tables[0] ? 13 : 10;
    assert.deepEqual(pages.map(r => Number(r.url.searchParams.get('offset') ?? 0)), Array.from({length: count}, (_, i) => i * 100));
    assert.equal(pages[0].prefer, 'count=exact'); assert.ok(pages.slice(1).every(r => !r.prefer));
    if (table === tables[1]) assert.ok(pages.every(r => r.url.searchParams.get('user_id') === 'eq.' + staffId));
  }
});

test('exact 500-row multiples finish without empty tail requests and empty histories still work', async () => {
  const x = sdkInboxFixture({leads: leadRows(1000), states: stateRows(1000)});
  const result = await x.read('everything', 10000);
  assert.equal(result.items.length, 1000); assert.equal(x.requests.length, 4);
  assert.equal(result.truncated, false);
  const empty = sdkInboxFixture({leads: [], states: []});
  assert.deepEqual(await empty.read(), {items: [], filteredTotal: 0, pending: 0, total: 0, archived: 0, truncated: false});
  assert.equal(empty.requests.length, 2);
});

test('missing, negative and contradictory initial counts reject rather than certify a partial history', async () => {
  for (const table of tables) {
    for (const value of [null, -1, 0, 100]) {
      const x = sdkInboxFixture({countOverride: (total, url) => url.pathname.endsWith('/' + table) ? value : total});
      await assert.rejects(x.read(), errorFor(table));
    }
  }
});

test('empty later pages and repeated record IDs in either history fail closed', async () => {
  for (const table of tables) {
    for (const mode of ['empty', 'repeated']) {
      const x = sdkInboxFixture({apiCap: 100, mutate: (rows, url) => {
        if (!url.pathname.endsWith('/' + table) || Number(url.searchParams.get('offset') ?? 0) !== 100) return rows;
        if (mode === 'empty') return [];
        return rows.map((row, index) => table === tables[0] ? {...row, id: id(501 - index)} : {...row, intake_id: id(index + 1)});
      }});
      await assert.rejects(x.read(), errorFor(table));
    }
  }
});

test('the original conservative 10,000-row boundary is retained with small API pages', async () => {
  for (const table of tables) {
    const x = sdkInboxFixture({leads: leadRows(table === tables[0] ? 10000 : 1),
      states: stateRows(table === tables[1] ? 10001 : 0), apiCap: 300});
    const result = await x.read('everything', 10000);
    assert.equal(result.truncated, true);
    const pages = x.requests.filter(r => r.url.pathname.endsWith('/' + table));
    assert.equal(pages.length, 34);
    assert.equal(pages.at(-1).url.searchParams.get('offset'), '9900');
    assert.equal(pages.at(-1).url.searchParams.get('limit'), '100');
    assert.equal(result.items.length, table === tables[0] ? 10000 : 1);
  }
});

test('short API pages preserve visible limits and personal read/archive filters', async () => {
  const leads = leadRows(205), states = stateRows(204);
  for (const [filter, total] of Object.entries({all: 137, pending: 1, read: 136, archived: 68, everything: 205})) {
    const x = sdkInboxFixture({leads, states, apiCap: 37});
    const result = await x.read(filter, 20);
    assert.equal(result.filteredTotal, total); assert.equal(result.items.length, Math.min(total, 20));
    assert.equal(result.pending, 1); assert.equal(result.archived, 68); assert.equal(result.total, 137);
  }
});
