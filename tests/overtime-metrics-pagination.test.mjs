import test from 'node:test';
import assert from 'node:assert/strict';
import {overtimeMetricsFixture, overtimeOrg} from './helpers/overtime-metrics-fixture.mjs';
import {loadTs} from './helpers/load-typescript.mjs';

test('metrics consume all authorized rows past the API cap and never count planned time already logged', async () => {
  const x = overtimeMetricsFixture(), result = await x.read();
  assert.equal(result.items.length, 1201);
  assert.equal(result.items[0].confirmedMinutes, 1501);
  assert.equal(result.items[0].plannedMinutes, 2002);
  assert.equal(result.items[0].projectedMinutes, 3503);
  assert.equal(x.calls.length, 13);
  for (const q of x.calls) assert.ok(q.filters.some(f => f[0] === 'eq' && f[1] === 'organization_id' && f[2] === overtimeOrg));
  for (const table of ['tt_employees', 'tt_calculated_timecards', 'tt_overtime_requests']) {
    const pages = x.calls.filter(q => q.table === table);
    assert.equal(pages.filter(q => q.filters.some(f => f[0] === 'select' && f[2]?.count === 'exact')).length, 1);
    assert.ok(pages.every(q => q.filters.some(f => f[0] === 'order' && f[1] === 'id')));
    assert.ok(pages.every(q => q.filters.some(f => f[0] === 'limit' && f[1] === 500)));
    for (const page of pages.slice(1)) assert.ok(page.filters.some(f => f[0] === 'gt' && f[1] === 'id'));
  }
});

test('short server pages continue by cursor until the initial count is satisfied', async () => {
  const x = overtimeMetricsFixture({employees: 201, cards: 251, planned: 601, apiCap: 100});
  const result = await x.read();
  assert.equal(result.items.length, 201); assert.equal(result.items[0].confirmedMinutes, 251);
  assert.equal(result.items[0].plannedMinutes, 202);
});

test('missing counts, incomplete later pages, repeated cursors and transport errors never return partial totals', async () => {
  for (const options of [{missingCount: true}, {emptyAfterFirst: true}, {repeatPage: true},
    {errorTable: 'tt_calculated_timecards', failAfterFirst: true}]) {
    const x = overtimeMetricsFixture(options);
    await assert.rejects(x.read(), /OVERTIME_METRICS_UNAVAILABLE/);
  }
});

test('existing row ceilings still fail closed, without fetching all oversized datasets', async () => {
  for (const options of [{employees: 2000}, {cards: 10000}, {planned: 10000}]) {
    const x = overtimeMetricsFixture(options);
    await assert.rejects(x.read(), /OVERTIME_METRICS_UNAVAILABLE/);
    const table = options.employees ? 'tt_employees' : options.cards ? 'tt_calculated_timecards' : 'tt_overtime_requests';
    assert.equal(x.calls.filter(q => q.table === table).length, 1);
  }
  const empty = overtimeMetricsFixture({employees: 0, cards: 0, planned: 0});
  assert.deepEqual((await empty.read()).items, []); assert.equal(empty.calls.length, 5);
});

test('datasets just below the existing ceilings remain available', async () => {
  const x = overtimeMetricsFixture({employees: 1999, cards: 9999, planned: 9999});
  const result = await x.read();
  assert.equal(result.items.length, 1999); assert.equal(result.items[0].confirmedMinutes, 9999);
  assert.equal(result.items[0].plannedMinutes, 18998);
});

test('alerts endpoint retains its manager guard and returns 503 for incomplete metrics', async () => {
  for (const denied of [true, false]) {
    const fixture = overtimeMetricsFixture({missingCount: true}); let settingsReads = 0;
    const {GET} = loadTs('app/api/v1/overtime/alerts/route.ts', {
      '../../../../../lib/time-tracking/server': {
        json: (body, status = 200) => Response.json(body, {status}),
        ttActor: async (req, org, options) => {
          assert.equal(org, 'requested-org'); assert.equal(options.need, 'manager'); assert.equal(options.mutating, false);
          return denied ? {error: Response.json({error: 'FORBIDDEN'}, {status: 403})} : {
            org: overtimeOrg, admin: {from: table => {
              settingsReads++; assert.equal(table, 'tt_organization_settings');
              return {select: () => ({eq: (key, value) => {
                assert.equal(key, 'organization_id'); assert.equal(value, overtimeOrg);
                return {maybeSingle: async () => ({data: {default_timezone: 'America/Mexico_City'}, error: null})};
              }})};
            }},
          };
        },
      },
      '../../../../../lib/time-tracking/overtime-metrics': {loadOvertimeMetrics: async (admin, org) => {
        assert.equal(org, overtimeOrg); return fixture.read();
      }},
    });
    const response = await GET(new Request('https://fixture.invalid/api/v1/overtime/alerts?organizationId=requested-org'));
    assert.equal(response.status, denied ? 403 : 503);
    assert.equal(settingsReads, denied ? 0 : 1);
    if (denied) assert.equal(fixture.calls.length, 0);
    else assert.equal((await response.json()).error, 'OVERTIME_METRICS_UNAVAILABLE');
  }
});
