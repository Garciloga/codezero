// Imports the TypeScript module directly (Node type stripping).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const org = '00000000-0000-4000-8000-000000000001';
const emp = { id: '00000000-0000-4000-9000-000000000001', organization_id: org, active: true };
const B = n => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`;
const TOKEN = '00000000-0000-4000-c000-000000000001';

function fakeAdmin({ challenges = {}, branches = [], enabled = [] } = {}) {
  const tables = {
    tt_presence_shield_challenges: Object.entries(challenges).map(([token, branch_id]) => ({ organization_id: org, token, branch_id })),
    tt_branches: branches.map(([id, active]) => ({ id, organization_id: org, active })),
    tt_presence_settings: enabled.map(id => ({ organization_id: org, branch_id: id, enabled: true })),
  };
  return {
    from(name) {
      let rows = tables[name] ?? [];
      const q = {
        select() { return q; },
        eq(col, v) { rows = rows.filter(r => r[col] === v); return q; },
        in(col, vs) { rows = rows.filter(r => vs.includes(r[col])); return q; },
        maybeSingle() { return Promise.resolve({ data: rows[0] ?? null, error: null }); },
        then(res) { return Promise.resolve({ data: rows, error: null }).then(res); },
      };
      return q;
    },
  };
}
const { decideClockInSite } = await import('../lib/time-tracking/multisite-presence.ts');
const policy = (mode, ids, source = 'DEPARTMENT') => ({ source, mode, authorizedBranchIds: ids });

test('no policy keeps the legacy home-branch flow', async () => {
  assert.deepEqual(await decideClockInSite(fakeAdmin(), { organizationId: org, employee: emp, token: null, policy: null }), { kind: 'LEGACY' });
});

test('the site comes from the QR token branch and must be authorized and configured', async () => {
  const admin = fakeAdmin({ challenges: { [TOKEN]: B(2) }, branches: [[B(1), true], [B(2), true], [B(3), true]], enabled: [B(1), B(2)] });
  assert.deepEqual(await decideClockInSite(admin, { organizationId: org, employee: emp, token: TOKEN, policy: policy('REQUIRED', [B(1), B(2)]) }),
    { kind: 'VERIFY', branchId: B(2), source: 'DEPARTMENT' });
  const other = fakeAdmin({ challenges: { [TOKEN]: B(3) }, branches: [[B(1), true], [B(3), true]], enabled: [B(1), B(3)] });
  assert.equal((await decideClockInSite(other, { organizationId: org, employee: emp, token: TOKEN, policy: policy('REQUIRED', [B(1)]) })).reason, 'BRANCH_NOT_AUTHORIZED');
  const unknown = fakeAdmin({ branches: [[B(1), true]], enabled: [B(1)] });
  assert.equal((await decideClockInSite(unknown, { organizationId: org, employee: emp, token: TOKEN, policy: policy('REQUIRED', [B(1)]) })).reason, 'PRESENCE_QR_EXPIRED');
});

test('without a token: one authorized site goes to the verifier, several sites require the QR', async () => {
  const admin = fakeAdmin({ branches: [[B(1), true], [B(2), true]], enabled: [B(1), B(2)] });
  assert.deepEqual(await decideClockInSite(admin, { organizationId: org, employee: emp, token: null, policy: policy('REQUIRED', [B(1)], 'EMPLOYEE') }),
    { kind: 'VERIFY', branchId: B(1), source: 'EMPLOYEE' });
  assert.deepEqual(await decideClockInSite(admin, { organizationId: org, employee: emp, token: null, policy: policy('REQUIRED', [B(1), B(2)]) }),
    { kind: 'BLOCKED', reason: 'PRESENCE_QR_REQUIRED', source: 'DEPARTMENT' });
});

test('exempt policy skips presence; a site without Presence Shield blocks instead of passing', async () => {
  const admin = fakeAdmin({ challenges: { [TOKEN]: B(1) }, branches: [[B(1), true]], enabled: [] });
  assert.deepEqual(await decideClockInSite(admin, { organizationId: org, employee: emp, token: TOKEN, policy: policy('NOT_REQUIRED', [], 'ORGANIZATION') }),
    { kind: 'NOT_REQUIRED', source: 'ORGANIZATION' });
  assert.equal((await decideClockInSite(admin, { organizationId: org, employee: emp, token: TOKEN, policy: policy('REQUIRED', [B(1)]) })).reason, 'BRANCH_PRESENCE_NOT_CONFIGURED');
});

test('punch route resolves the site server-side and never trusts a client branch field', () => {
  const route = readFileSync(new URL('../app/api/v1/punches/route.ts', import.meta.url), 'utf8');
  assert.match(route, /decideClockInSite\(admin,\{organizationId:a\.org,employee:ctx\.employee,token:p\.presenceToken,policy:sitePolicy\}\)/);
  assert.match(route, /if\(site\.kind==="BLOCKED"&&!isExit\)return json/);
  assert.match(route, /if\(site\.kind==="VERIFY"&&!isExit\)return json\(\{error:"BRANCH_PRESENCE_NOT_CONFIGURED"/);
  assert.match(route, /const isExit=p\.type==="CLOCK_OUT"/);
  assert.doesNotMatch(route, /p\.branchId|body\.branchId/);
  const api = readFileSync(new URL('../app/api/v1/presence/policies/route.ts', import.meta.url), 'utf8');
  assert.match(api, /need: "admin"/);
});
