import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { smokeLocalServices } from '../scripts/garciloga-local-smoke.mjs';

const expected = ['AUTH_LOCAL', 'MAILPIT_LOCAL', 'WEB_LOCAL'];
const baseUrl = [
  'http://127.0.0.1:54321/auth/v1/health',
  'http://127.0.0.1:54324/',
  'http://127.0.0.1:3000/login'
];
const response = (status = 200, location = null) => ({ status, headers: { get: () => location } });

test('only three hardcoded loopback URLs and safe GETs are probed', async () => {
  const seen = [];
  const report = await smokeLocalServices(async (url, options) => {
    seen.push(url);
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.cache, 'no-store');
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.body, undefined);
    assert.equal(options.headers, undefined);
    return response();
  });
  assert.deepEqual(seen, baseUrl);
  assert.deepEqual(report.checks.map(x => x.id), expected);
  assert.equal(report.transport_ready, true);
  assert.equal(report.e2e_certified, false);
  assert.equal(report.commercial_release_approved, false);
  assert.equal(report.production_approved, false);
});

test('outage returns a sanitized noncertifying report', async () => {
  const report = await smokeLocalServices(async () => { throw new Error('TOKEN_DO_NOT_LEAK https://cloud.invalid'); });
  assert.equal(report.transport_ready, false);
  assert.equal(report.checks.length, 3);
  assert.ok(report.checks.every(x => x.code === 'LOCAL_SERVICE_UNREACHABLE' && x.status === null));
  assert.doesNotMatch(JSON.stringify(report), /TOKEN_DO_NOT_LEAK|cloud.invalid/);
});

test('remote redirects are rejected and never followed', async () => {
  const report = await smokeLocalServices(async () => response(302, 'https://remote.invalid/'));
  assert.equal(report.transport_ready, false);
  assert.ok(report.checks.every(x => !x.ok && x.code === 'UNEXPECTED_REDIRECT'));
});

test('local redirect of WEB is allowed only for the same origin', async () => {
  const report = await smokeLocalServices(async (url) => url.endsWith('/login') ? response(307, '/inicio') : response());
  assert.equal(report.transport_ready, true);
  assert.equal(report.checks[2].status, 307);
  const changedPort = await smokeLocalServices(async (url) => url.endsWith('/login') ? response(302, 'http://127.0.0.1:3001/') : response());
  assert.equal(changedPort.checks[2].ok, false);
  const userInfo = await smokeLocalServices(async (url) => url.endsWith('/login') ? response(302, 'http://a:b@127.0.0.1:3000/') : response());
  assert.equal(userInfo.checks[2].ok, false);
});

test('auth and mail must not redirect, even to their own host', async () => {
  const report = await smokeLocalServices(async (url) => url.includes('54321') ? response(301, '/') : response());
  assert.equal(report.checks[0].code, 'UNEXPECTED_REDIRECT');
  assert.equal(report.transport_ready, false);
});

test('unhealthy HTTP statuses and malformed responses fail closed', async () => {
  for (const status of [0, 101, 400, 401, 403, 404, 429, 500, 700, Number.NaN]) {
    const report = await smokeLocalServices(async () => response(status));
    assert.equal(report.transport_ready, false, `status=${status}`);
    assert.equal(report.e2e_certified, false);
  }
});

test('caller cannot supply remote target, arbitrary timeout or broken fetch', async () => {
  for (const timeoutMs of [0, 99, 30001, NaN, 1.5, '1000']) {
    await assert.rejects(() => smokeLocalServices(() => response(), { timeoutMs }), /INVALID_LOCAL_SMOKE_OPTIONS/);
  }
  await assert.rejects(() => smokeLocalServices(null), /INVALID_LOCAL_SMOKE_OPTIONS/);
});

test('CLI has no implicit network execution and requires explicit --run', () => {
  const file = fileURLToPath(new URL('../scripts/garciloga-local-smoke.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [file], { encoding: 'utf8', timeout: 10000 });
  assert.equal(run.status, 2);
  const report = JSON.parse(run.stdout);
  assert.equal(report.code, 'USAGE_REQUIRES_EXPLICIT_RUN');
  assert.deepEqual(report.checks, []);
  assert.equal(report.production_approved, false);
});

test('script does not print raw env, credentials or response content', async () => {
  const report = await smokeLocalServices(async () => ({ status: 503, headers: { get: () => 'SECRET' }, body: 'PASSWORD' }));
  assert.doesNotMatch(JSON.stringify(report), /SECRET|PASSWORD/);
});
