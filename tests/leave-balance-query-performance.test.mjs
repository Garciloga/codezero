import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
import {leaveBalanceFixture, BALANCE_FIXTURE as f} from './helpers/leave-balance-fixture.mjs';

function reader(fixture, {isAdmin = false, employeeId = f.employee, firstStart = f.firstStart, denied = false, unavailable = false} = {}) {
  return loadTs('app/api/v1/leave/balance/route.ts', {
    '../../../../../lib/hr/employment-window-server': {readEmployeeFirstStart: async () => {
      if (unavailable) throw Error('controlled employment lookup failure');
      return firstStart;
    }},
    '../../../../../lib/time-tracking/server': {
      ttActor: async () => denied ? {error: Response.json({error: 'FORBIDDEN'}, {status: 403})} :
        {org: f.org, employeeId, isAdmin, admin: fixture.admin},
      isUuid: value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value),
      json: (body, status = 200) => Response.json(body, {status}),
      loadEmployeeContext: async () => ({timezone: 'America/Mexico_City'}),
    },
    '../../../../../lib/leave/engine': {dateInZone: () => f.today},
  }).GET;
}
const request = (params = '') => new Request(`https://garciloga.test/api/v1/leave/balance?organizationId=${f.org}${params}`);

test('balance query filters expired rows in real SQL, preserving exact employee balances', async t => {
  const x = await leaveBalanceFixture(); t.after(() => x.db.close());
  const baseline = await x.admin.from('leave_bucket_balances')
    .select('policy_id,bucket_id,effective_from,expires_at,available_units')
    .eq('tenant_id', f.org).eq('employee_id', f.employee).lte('effective_from', f.today).gte('effective_from', f.firstStart);
  assert.equal(baseline.error, null);
  const visible = baseline.data.filter(r => !r.expires_at || r.expires_at >= f.today);
  x.requests.length = 0;
  const response = await reader(x)(request(`&policyId=${f.policy}`));
  assert.equal(response.status, 200);
  const result = await response.json(), balance = result.policies[f.policy];
  assert.equal(balance.availableUnits, 14.814);
  assert.equal(balance.buckets.length, 12);
  assert.deepEqual(balance.buckets.map(b => b.bucketId).sort(), visible.map(b => b.bucket_id).sort());
  assert.equal(x.requests.length, 1);
  const url = x.requests[0];
  assert.equal(url.searchParams.get('tenant_id'), `eq.${f.org}`);
  assert.equal(url.searchParams.get('employee_id'), `eq.${f.employee}`);
  assert.equal(url.searchParams.get('policy_id'), `eq.${f.policy}`);
  assert.deepEqual(url.searchParams.getAll('effective_from'), [`lte.${f.today}`, `gte.${f.firstStart}`]);
  assert.equal(url.searchParams.get('or'), `(expires_at.is.null,expires_at.gte.${f.today})`);
  t.diagnostic(JSON.stringify({scope: 'Supabase-to-server row JSON, synthetic fixture; not browser payload or latency',
    beforeRows: baseline.data.length, afterRows: visible.length,
    beforeBytes: Buffer.byteLength(JSON.stringify(baseline.data)), afterBytes: Buffer.byteLength(JSON.stringify(visible))}));
});

test('authorization and employment-window failures do not query balances', async t => {
  const x = await leaveBalanceFixture(); t.after(() => x.db.close());
  assert.equal((await reader(x, {denied: true})(request())).status, 403);
  assert.equal((await reader(x)(request(`&employeeId=${f.other}`))).status, 404);
  assert.equal((await reader(x, {unavailable: true})(request())).status, 503);
  assert.equal(x.requests.length, 0);
  // Use null to preserve the supported employee without a first-start date.
  x.requests.length = 0;
  assert.equal((await reader(x, {firstStart: null})(request())).status, 200);
  assert.equal(x.requests[0].searchParams.getAll('effective_from').length, 1);
});

test('admin history and database errors retain existing response semantics', async t => {
  const x = await leaveBalanceFixture(); t.after(() => x.db.close());
  const response = await reader(x, {isAdmin: true})(request());
  assert.equal((await response.json()).policies[f.policy].buckets.length, 13);
  assert.deepEqual(x.requests[0].searchParams.getAll('effective_from'), [`lte.${f.today}`]);
  await x.db.exec('delete from employee_accrual_buckets');
  const empty = await reader(x)(request());
  assert.deepEqual(await empty.json(), {employeeId: f.employee, asOf: f.today, policies: {}});
  x.fail();
  const failure = await reader(x)(request());
  assert.equal(failure.status, 503);
  assert.deepEqual(await failure.json(), {error: 'LEAVE_BALANCE_UNAVAILABLE'});
});
