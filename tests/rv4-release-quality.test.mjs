import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { ANDROID_PHYSICAL_SCENARIOS, androidEvidenceTemplate, validateAndroidEvidence } from '../lib/android-physical-acceptance.mjs';
import { RELEASE_CHECKS, androidPhysicalStatus, certification } from '../lib/release-certification.mjs';
import { RELEASE_FIXTURE_LOGIN, RELEASE_PERSONAS, createSupabaseFixture } from '../scripts/release-supabase-fixture.mjs';

const complete = () => ({
  ...androidEvidenceTemplate(),
  tester: 'QA Garciloga', testedOn: '2026-10-24', webCommit: 'a'.repeat(40),
  device: { manufacturer: 'Fabricante', model: 'Modelo 1', androidVersion: '14', webViewVersion: '130.0.6723.58', emulator: false },
  apk: { versionCode: 4, versionName: '1.0.3' },
  results: ANDROID_PHYSICAL_SCENARIOS.map(({ id }) => ({ id, status: 'passed' })),
});

test('RV-4 Android template is never accepted and lists every scenario once', () => {
  const template = androidEvidenceTemplate();
  assert.deepEqual(template.results.map(row => row.id), ANDROID_PHYSICAL_SCENARIOS.map(row => row.id));
  assert.equal(validateAndroidEvidence(template).accepted, false);
  assert.equal(new Set(ANDROID_PHYSICAL_SCENARIOS.map(row => row.id)).size, ANDROID_PHYSICAL_SCENARIOS.length);
  assert.deepEqual(JSON.parse(readFileSync(new URL('../docs/qa/android-physical/TEMPLATE.json', import.meta.url), 'utf8')), template);
});
test('RV-4 Android evidence: complete all-passed physical record is accepted', () => {
  assert.deepEqual(validateAndroidEvidence(complete()), { valid: true, accepted: true, errors: [] });
});
test('RV-4 Android evidence rejects emulators, missing, duplicated and unexplained failures', () => {
  const emulator = complete(); emulator.device.emulator = true;
  assert.equal(validateAndroidEvidence(emulator).valid, false);
  const missing = complete(); missing.results.pop();
  assert.equal(validateAndroidEvidence(missing).valid, false);
  const duplicated = complete(); duplicated.results.push({ id: 'A01', status: 'passed' });
  assert.equal(validateAndroidEvidence(duplicated).valid, false);
  const unexplained = complete(); unexplained.results[2] = { id: 'A03', status: 'failed' };
  assert.equal(validateAndroidEvidence(unexplained).valid, false);
  const explained = complete(); explained.results[2] = { id: 'A03', status: 'failed', note: 'Ticket QA-12: el login no responde' };
  assert.deepEqual([validateAndroidEvidence(explained).valid, validateAndroidEvidence(explained).accepted], [true, false]);
  const shortSha = complete(); shortSha.webCommit = 'abc123';
  assert.equal(validateAndroidEvidence(shortSha).valid, false);
  for (const bad of [null, [], 'texto']) assert.equal(validateAndroidEvidence(bad).valid, false);
});
test('RV-4 certification reports Android status without authorizing deployment', () => {
  const passed = RELEASE_CHECKS.map(({ id }) => ({ id, status: 'passed' }));
  assert.equal(androidPhysicalStatus([]), 'pending');
  assert.equal(androidPhysicalStatus([{ valid: true, accepted: false }]), 'incomplete');
  assert.equal(androidPhysicalStatus([{ valid: true, accepted: true }, { valid: false, accepted: false }]), 'invalid');
  const pending = certification(passed);
  assert.equal(pending.androidPhysical, 'pending');
  assert.ok(pending.externalAcceptance.some(item => item.id === 'android-physical'));
  const accepted = certification(passed, [{ valid: true, accepted: true }]);
  assert.equal(accepted.androidPhysical, 'accepted');
  assert.ok(!accepted.externalAcceptance.some(item => item.id === 'android-physical'));
  assert.ok(accepted.externalAcceptance.some(item => item.id === 'production-auth'));
  assert.equal(accepted.deploymentAuthorized, false);
  assert.equal(accepted.productionStatus, 'pending-external-acceptance');
});
test('RV-4 E2E config runs authenticated journeys on desktop, Android and WebKit projects', () => {
  const config = readFileSync(new URL('../playwright.release.config.mjs', import.meta.url), 'utf8');
  assert.match(config, /'authenticated\.spec\.mjs'/);
  for (const project of ['desktop', 'android', 'iphone-webkit']) assert.match(config, new RegExp(`name: '${project}'`));
  const spec = readFileSync(new URL('./e2e/authenticated.spec.mjs', import.meta.url), 'utf8');
  for (const width of [320, 360, 390, 412]) assert.match(spec, new RegExp(String(width)));
});

async function withFixture(run) {
  const fixture = createSupabaseFixture();
  const server = http.createServer(fixture.handle);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await run(base, fixture); } finally { server.close(); }
}
const post = (url, data, headers = {}) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data) });

test('RV-4 synthetic Auth issues sessions only for fixture personas', async () => {
  await withFixture(async base => {
    assert.equal((await post(base + '/auth/v1/token?grant_type=password', { email: RELEASE_PERSONAS.learner.email, password: RELEASE_FIXTURE_LOGIN + '-incorrecta' })).status, 400);
    assert.equal((await post(base + '/auth/v1/token?grant_type=password', { email: 'desconocida@release.invalid', password: RELEASE_FIXTURE_LOGIN })).status, 400);
    const session = await (await post(base + '/auth/v1/token?grant_type=password', { email: RELEASE_PERSONAS.owner.email, password: RELEASE_FIXTURE_LOGIN })).json();
    assert.equal(session.user.id, RELEASE_PERSONAS.owner.id);
    assert.equal(JSON.parse(Buffer.from(session.access_token.split('.')[0], 'base64url')).alg, 'HS256');
    const auth = { Authorization: 'Bearer ' + session.access_token };
    assert.equal((await (await fetch(base + '/auth/v1/user', { headers: auth })).json()).email, RELEASE_PERSONAS.owner.email);
    assert.equal((await fetch(base + '/auth/v1/user')).status, 401);
    const refreshed = await (await post(base + '/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token })).json();
    assert.equal(refreshed.user.id, RELEASE_PERSONAS.owner.id);
    assert.equal((await post(base + '/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token })).status, 400, 'refresh tokens rotate');
    assert.equal((await post(base + '/auth/v1/logout', {}, auth)).status, 204);
    assert.equal((await fetch(base + '/auth/v1/user', { headers: auth })).status, 401);
  });
});
test('RV-4 synthetic PostgREST filters rows and honours single-object requests', async () => {
  await withFixture(async (base, fixture) => {
    const id = RELEASE_PERSONAS.learner.id;
    const one = await fetch(`${base}/rest/v1/profiles?select=role,status&id=eq.${id}`, { headers: { Accept: 'application/vnd.pgrst.object+json' } });
    assert.equal(one.status, 200);
    assert.equal((await one.json()).email, RELEASE_PERSONAS.learner.email);
    const none = await fetch(`${base}/rest/v1/profiles?id=eq.00000000-0000-4000-8000-000000000999`, { headers: { Accept: 'application/vnd.pgrst.object+json' } });
    assert.equal(none.status, 406);
    const plans = await (await fetch(`${base}/rest/v1/plans?active=eq.true&name=in.%28free%2Cpro%29`)).json();
    assert.deepEqual(plans.map(plan => plan.name), ['free', 'pro']);
    assert.deepEqual(await (await fetch(`${base}/rest/v1/profiles?status=not.eq.active`)).json().then(rows => rows.map(row => row.id)), [RELEASE_PERSONAS.suspended.id]);
    assert.deepEqual(await (await fetch(`${base}/rest/v1/unknown_table`)).json(), []);
    assert.ok(fixture.unknown.has('table:unknown_table'));
    assert.equal((await (await post(base + '/rest/v1/rpc/consume_api_rate_limit', {})).json()).allowed, true);
  });
});
