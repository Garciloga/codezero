import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  APPLICATION_STAGES, TALENT_TABLES, TALENT_ROLES, CONSENT_PURPOSES, TALENT_ROLE_MATRIX, TALENT_FLAGS,
  canTransition, can, grantFor, isTalentFeatureEnabled, talentErrorFromDb, TALENT_CONTRACT_VERSION,
} from '../lib/talent/core/index.ts';

const sql = readFileSync('supabase/migrations/20261105090000_talent_foundation.sql', 'utf8');
const authz = readFileSync('lib/talent/server/authz.ts', 'utf8');

test('contract version is semver', () => assert.match(TALENT_CONTRACT_VERSION, /^\d+\.\d+\.\d+$/));

test('every contract table exists in the migration with RLS enabled', () => {
  for (const t of Object.values(TALENT_TABLES)) {
    assert.ok(new RegExp(`create (table|view) public\\.${t}\\b`).test(sql), t);
    if (t !== 'talent_consent_state') assert.ok(sql.includes(`alter table public.${t} enable row level security`), t);
  }
});

test('enums match SQL check constraints', () => {
  for (const s of APPLICATION_STAGES) assert.ok(sql.includes(`'${s}'`), s);
  for (const r of TALENT_ROLES) assert.ok(sql.includes(`'${r}'`), r);
  for (const p of CONSENT_PURPOSES) assert.ok(sql.includes(`'${p}'`), p);
});

test('TS state machine mirrors talent_private.stage_transition_allowed', () => {
  const block = sql.slice(sql.indexOf('stage_transition_allowed(p_from'), sql.indexOf('create function talent_private.guard_application'));
  const pairs = [...block.matchAll(/\('([a-z_]+)','([a-z_]+)'\)/g)].map((m) => `${m[1]}>${m[2]}`).filter((p) => p !== 'rejected>withdrawn');
  const ts = [];
  for (const a of APPLICATION_STAGES) for (const b of APPLICATION_STAGES)
    if (canTransition(a, b) && b !== 'rejected' && b !== 'withdrawn') ts.push(`${a}>${b}`);
  assert.deepEqual(ts.sort(), pairs.sort());
  assert.equal(canTransition('hired', 'rejected'), false);
  assert.equal(canTransition('screening', 'withdrawn'), true);
});

test('permission matrix: candidate never sees internal evaluation or money', () => {
  for (const p of ['assessments.read', 'evidence.read_internal', 'pipeline.read', 'billing.read', 'placements.read', 'vacancies.read'])
    assert.equal(can('candidate', p), false, p);
  assert.equal(grantFor('hiring_manager', 'applications.read'), 'scoped');
  assert.equal(can('hiring_manager', 'applications.move'), false);
  assert.equal(can('recruiter', 'billing.read'), false);
  assert.equal(can('owner', 'billing.read'), true);
  assert.equal(can(null, 'clients.read'), false);
  assert.deepEqual(Object.keys(TALENT_ROLE_MATRIX).sort(), ['candidate', 'hiring_manager', 'owner', 'recruiter']);
});

test('flags default off and require global + org core', () => {
  const on = [{flag: 'talent.core', enabled: true}, {flag: 'talent.pipeline', enabled: true}];
  assert.equal(isTalentFeatureEnabled('talent.pipeline', {}, on), false);
  assert.equal(isTalentFeatureEnabled('talent.pipeline', {TALENT_ENABLED: '1'}, on), true);
  assert.equal(isTalentFeatureEnabled('talent.pipeline', {TALENT_ENABLED: '1', TALENT_FLAGS_DISABLED: 'talent.pipeline'}, on), false);
  assert.equal(isTalentFeatureEnabled('talent.offers', {TALENT_ENABLED: '1'}, on), false);
  assert.equal(isTalentFeatureEnabled('talent.pipeline', {TALENT_ENABLED: '1'}, [{flag: 'talent.pipeline', enabled: true}]), false);
  for (const f of TALENT_FLAGS) assert.match(f, /^talent\.[a-z0-9_.]{2,60}$/);
});

test('db errors map to stable codes', () => {
  assert.equal(talentErrorFromDb('TALENT_VERSION_CONFLICT'), 'TALENT_VERSION_CONFLICT');
  assert.equal(talentErrorFromDb('new row violates row-level security policy'), 'TALENT_FORBIDDEN');
  assert.equal(talentErrorFromDb('duplicate key value violates unique constraint "talent_applications_one_active_idx"'), 'TALENT_IDEMPOTENCY_CONFLICT');
});

test('authz never trusts user_metadata and is server-only', () => {
  assert.ok(authz.startsWith('import "server-only"'));
  assert.ok(!/user_metadata|raw_user_meta_data/.test(authz.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')));
  assert.ok(!/user_metadata/.test(sql.replace(/--.*$/gm, '')));
});

test('no service_role key reaches client code under lib/talent/core', () => {
  for (const f of ['types.ts', 'errors.ts', 'pipeline.ts', 'permissions.ts', 'flags.ts'])
    assert.ok(!/SERVICE_ROLE|createAdminSupabase/.test(readFileSync(`lib/talent/core/${f}`, 'utf8')), f);
});
