import test from 'node:test';
import assert from 'node:assert/strict';
import {inboxFixture, sdkInboxFixture, leadRows, stateRows, staffId, otherStaffId, id} from './helpers/crm-lead-inbox-fixture.mjs';

test('lead inbox starts both independent histories and keeps each page chain sequential', async () => {
  const x = inboxFixture();
  const result = await x.read('everything');
  assert.equal(x.calls.length, 5); assert.equal(x.stats.waves, 3);
  assert.deepEqual(x.calls.slice(0, 2).map(c => c.table), ['crm_lead_intakes', 'crm_lead_intake_reads']);
  for (const table of ['crm_lead_intakes', 'crm_lead_intake_reads']) {
    const pages = x.calls.filter(c => c.table === table);
    assert.deepEqual(pages.map(c => c.range), table === 'crm_lead_intakes' ? [[0,499],[500,999],[1000,1499]] : [[0,499],[500,999]]);
  }
  assert.equal(result.filteredTotal, 1201); assert.equal(result.items.length, 200);
  assert.equal(x.stats.decorated, 200);
});

test('every filter preserves complete counters, order, read/archive state and export rows', async () => {
  const expected = {all: 900, pending: 300, read: 600, archived: 301, everything: 1201};
  for (const [filter, count] of Object.entries(expected)) {
    const x = inboxFixture(); const result = await x.read(filter, 10000);
    assert.equal(result.filteredTotal, count); assert.equal(result.items.length, count);
    assert.equal(result.pending, 300); assert.equal(result.total, 900); assert.equal(result.archived, 301);
    assert.equal(result.truncated, false);
    assert.deepEqual(result.items.map(row => row.id), [...result.items.map(row => row.id)].sort().reverse());
    for (const row of result.items) {
      const n = Number(row.id.slice(-12));
      assert.equal(row.read, n <= 901);
      assert.equal(row.archived, n <= 901 && (n - 1) % 3 === 0);
      assert.equal(row.archived_at, row.archived ? '2026-11-11T12:00:00Z' : null);
    }
  }
});

test('per-staff state never leaks between parallel invocations; empty inputs remain empty', async () => {
  const x = inboxFixture({leads: leadRows(2), states: stateRows(1, otherStaffId)});
  const [own, other] = await Promise.all([x.read('everything', 200, staffId), x.read('everything', 200, otherStaffId)]);
  assert.equal(own.pending, 2); assert.equal(own.archived, 0);
  assert.equal(other.pending, 1); assert.equal(other.archived, 1);
  assert.equal(own.items.find(row => row.id === id(1)).read, false);
  assert.equal(other.items.find(row => row.id === id(1)).read, true);
  const empty = await inboxFixture({leads: [], states: []}).read();
  assert.deepEqual(empty, {items: [], filteredTotal: 0, pending: 0, total: 0, archived: 0, truncated: false});
});

test('visibility caps retain slice semantics and avoid decorating discarded items', async () => {
  for (const cap of [0, 1, 2.9, -1, NaN, Infinity]) {
    const x = inboxFixture({leads: leadRows(4), states: []}); const result = await x.read('all', cap);
    assert.deepEqual(result.items.map(row => row.id), [id(4),id(3),id(2),id(1)].slice(0,cap));
    assert.equal(x.stats.decorated, result.items.length); assert.equal(result.filteredTotal, 4);
  }
});

test('10,000-row ceilings keep truncation for either history and preserve export refusal signal', async () => {
  for (const table of ['leads', 'states']) {
    const x = inboxFixture({leads: leadRows(table === 'leads' ? 10001 : 2), states: stateRows(table === 'states' ? 10001 : 0), decorate: false});
    const result = await x.read('everything', 10000);
    assert.equal(result.truncated, true);
    const pages = x.calls.filter(c => c.table === (table === 'leads' ? 'crm_lead_intakes' : 'crm_lead_intake_reads'));
    assert.equal(pages.length, 20); assert.deepEqual(pages.at(-1).range, [9500,9999]);
    assert.equal(result.items.length, table === 'leads' ? 10000 : 2);
  }
});

test('actual SDK retains projections, stable ordering, paging, staff filters and GET-only reads', async () => {
  const x = sdkInboxFixture({states: [...stateRows(501), ...stateRows(2, otherStaffId)]});
  const result = await x.read('everything', 10000);
  assert.equal(result.items.length, 501); assert.equal(result.archived, 167); assert.equal(x.requests.length, 4);
  for (const {url, method} of x.requests) {
    assert.equal(method, 'GET'); const q = url.searchParams;
    assert.equal(q.get('limit'), '500');
    if (url.pathname.endsWith('/crm_lead_intake_reads')) {
      assert.equal(q.get('user_id'), 'eq.' + staffId);
      assert.equal(q.get('select'), 'intake_id,archived_at'); assert.equal(q.get('order'), 'intake_id.asc');
    } else {
      assert.equal(q.get('order'), 'created_at.desc,id.desc');
      assert.equal(q.get('select'), 'id,account_id,channel,origin,company,contact_name,contact_email,contact_phone,product,created_at,repeat_count,account_created');
    }
  }
});

test('errors on initial or later pages of either history reject the whole inbox', async () => {
  for (const table of ['crm_lead_intakes', 'crm_lead_intake_reads']) {
    for (const offset of [0, 500]) {
      const x = sdkInboxFixture({fail: url => url.pathname.endsWith('/' + table) && Number(url.searchParams.get('offset') ?? 0) === offset});
      await assert.rejects(x.read(), new RegExp(table === 'crm_lead_intakes' ? '^Error: LEADS_UNAVAILABLE$' : '^Error: LEAD_STATES_UNAVAILABLE$'));
    }
  }
});

test('after either history fails, a pending peer page may settle but no more pages start', async () => {
  for (const failedTable of ['crm_lead_intakes', 'crm_lead_intake_reads']) {
    let release;
    const held = new Promise(resolve => {release = resolve;});
    const x = inboxFixture({leads: leadRows(1201), states: stateRows(1201),
      fail: q => q.table === failedTable,
      hold: q => q.table === failedTable ? Promise.resolve() : held});
    try {
      await assert.rejects(x.read(), /Fixture transport failed/);
      assert.equal(x.calls.length, 2);
    } finally {release();}
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(x.calls.length, 2);
  }
});
