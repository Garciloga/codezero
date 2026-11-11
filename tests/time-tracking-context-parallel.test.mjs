import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';

function fixture({user = {id: 'user-a'}, role = 'learner', licensed = true, requested = 'org-a'} = {}) {
  const calls = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const supabase = {
    auth: {getUser: async () => ({data: {user}})},
    from(table) {
      const filters = [];
      const query = {
        select(columns) { calls.push({table, columns, filters}); return this; },
        eq(key, value) { filters.push([key, value]); return this; },
        then(resolve, reject) {
          return Promise.resolve({data: [{organization_id: 'org-a', role: 'learner'}]}).then(resolve, reject);
        },
        async maybeSingle() {
          calls.push(table);
          await gate;
          return {data: table === 'organizations' ? {name: 'Company A'} : {default_timezone: 'America/Mexico_City'}};
        },
      };
      return query;
    },
    async rpc(name, args) {
      calls.push({name, args});
      return {data: name === 'has_module_access' ? licensed : {role, employee_id: 'employee-a'}};
    },
  };
  const {asistenciaContext} = loadTs('lib/time-tracking/page-context.ts', {
    'next/headers': {cookies: async () => ({get: () => ({value: 'org-a'})})},
    'next/navigation': {redirect: () => {throw Error('REDIRECT_LOGIN');}},
    '../supabase-server': {createServerSupabase: async () => supabase},
    '../workforce-permissions-server': {readWorkforcePermission: async (org, userId, actorRole, module) => {
      calls.push({permission: module, org, userId, role: actorRole});
      await gate;
      return {canView: module === 'time_off', canEdit: false};
    }},
  });
  return {calls, release, run: () => asistenciaContext(requested)};
}

test('authorized context starts both permissions and both scoped reads in one dependency wave', async () => {
  const x = fixture();
  const pending = x.run();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(x.calls.filter(c => typeof c === 'string'), ['organizations', 'tt_organization_settings']);
  assert.equal(x.calls.filter(c => c.permission).length, 2);
  x.release();
  const result = await pending;
  assert.equal(result.organizationId, 'org-a');
  assert.equal(result.userId, 'user-a');
  assert.equal(result.canViewTimeOff, true);
  assert.equal(result.canViewTimeTracking, false);
  assert.equal(result.canEditTimeOff, false);
  assert.equal(result.isAdmin, false);
  for (const call of x.calls.filter(c => c.table && c.table !== 'organization_memberships')) {
    assert.deepEqual(call.filters, [[call.table === 'organizations' ? 'id' : 'organization_id', 'org-a']]);
  }
});

for (const options of [{licensed: false}, {requested: 'org-b'}, {role: null}]) {
  test(`rejected context never starts private context reads: ${JSON.stringify(options)}`, async () => {
    const x = fixture(options);
    assert.equal(await x.run(), null);
    assert.equal(x.calls.some(c => c.permission || c.table === 'organizations' || c.table === 'tt_organization_settings'), false);
  });
}

test('anonymous request redirects before loading memberships or permissions', async () => {
  const x = fixture({user: null});
  await assert.rejects(x.run(), /REDIRECT_LOGIN/);
  assert.equal(x.calls.length, 0);
});
