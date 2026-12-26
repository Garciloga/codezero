import test from 'node:test';
import assert from 'node:assert/strict';
import {readCompetencyCatalogPort, trainingCompetencyCatalog, PERSONAL_CATALOG_SCOPE} from '../lib/detroid/competency-catalog-reader.ts';
import {findTrainingActivity, TRAINING_ACTIVITIES} from '../lib/role-training-content.ts';
import {PROFESSIONAL_ACTIVITIES} from '../lib/professional-route-content.ts';
import {publishedWeeklyCases, WEEKLY_CASES} from '../lib/weekly-cases.ts';

const U = '00000000-0000-4000-8000-000000000001', OUT = '00000000-0000-4000-8000-000000000003';
const ORG = '00000000-0000-4000-8000-000000000011';
const NOW = new Date('2026-10-27T20:00:00.000Z');
const ON = {CODEZERO_ROLE_TRAINING: '1', CODEZERO_WORKSPACE_SANDBOX: '1', CODEZERO_ENVIRONMENT: 'sandbox',
  CODEZERO_SANDBOX_PROJECT_REF: 'local', NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321'};
const OFF = {};
function session(user, {member = true, orgActive = true, error = false} = {}) {
  const calls = [];
  const supabase = {from(table) {
    const filters = []; calls.push({table, filters});
    const q = {select() { return q; }, eq(k, v) { filters.push([k, v]); return q; },
      async maybeSingle() {
        if (error) return {data: null, error: Error('provider')};
        if (table === 'organization_memberships') return {data: member && filters.some(([k, v]) => k === 'user_id' && v === user) ? {user_id: user} : null, error: null};
        if (table === 'organizations') return {data: orgActive ? {id: ORG} : null, error: null};
        return {data: null, error: null};
      }};
    return q;
  }};
  return {calls, s: {supabase, user: {id: user}, profile: {id: user, status: 'active'}}};
}

test('catalog equals the set findTrainingActivity validates against (no drift with the plan API)', async () => {
  const port = await readCompetencyCatalogPort(session(U).s, ORG, {now: NOW, env: ON});
  const all = [...TRAINING_ACTIVITIES, ...PROFESSIONAL_ACTIVITIES, ...publishedWeeklyCases(NOW)];
  for (const a of all) {
    const r = port.resolve(a.key);
    assert.ok(r, a.key);
    assert.deepEqual([...r.competencyKeys].sort(), [...findTrainingActivity(a.key).competencies].sort(), a.key);
  }
});
test('weekly cases not yet released are not resolvable', async () => {
  const port = await readCompetencyCatalogPort(session(U).s, ORG, {now: NOW, env: ON});
  const future = WEEKLY_CASES.filter(c => !publishedWeeklyCases(NOW).includes(c));
  assert.ok(future.length > 0);
  for (const c of future) assert.equal(port.resolve(c.key), null, c.key);
});
test('feature switch off: catalog loads but nothing resolves', async () => {
  const port = await readCompetencyCatalogPort(session(U).s, ORG, {now: NOW, env: OFF});
  assert.equal(port.resolve(TRAINING_ACTIVITIES[0].key), null);
});
test('organization scope requires active membership and active organization; errors fail closed', async () => {
  assert.equal(await readCompetencyCatalogPort(session(OUT, {member: false}).s, ORG, {now: NOW, env: ON}), null);
  assert.equal(await readCompetencyCatalogPort(session(U, {orgActive: false}).s, ORG, {now: NOW, env: ON}), null);
  await assert.rejects(readCompetencyCatalogPort(session(U, {error: true}).s, ORG, {now: NOW, env: ON}), /CATALOG_UNAVAILABLE/);
});
test('personal scope needs no organization query', async () => {
  const {s, calls} = session(U);
  const port = await readCompetencyCatalogPort(s, null, {now: NOW, env: ON});
  assert.equal(port.organizationId, PERSONAL_CATALOG_SCOPE); assert.equal(calls.length, 0);
});
test('revision is deterministic and changes with released content or the switch', () => {
  const src = {training: TRAINING_ACTIVITIES, professional: PROFESSIONAL_ACTIVITIES, weekly: publishedWeeklyCases(NOW)};
  const a = trainingCompetencyCatalog(ORG, NOW, true, src), b = trainingCompetencyCatalog(ORG, new Date(NOW.getTime() + 1000), true, src);
  assert.equal(a.revision, b.revision);
  assert.notEqual(a.revision, trainingCompetencyCatalog(ORG, NOW, false, src).revision);
  assert.notEqual(a.revision, trainingCompetencyCatalog(ORG, NOW, true, {...src, weekly: WEEKLY_CASES}).revision);
});
