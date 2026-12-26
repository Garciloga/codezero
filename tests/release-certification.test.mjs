import test from 'node:test';
import assert from 'node:assert/strict';
import { RELEASE_CHECKS, certification } from '../lib/release-certification.mjs';
const completed = { finished: true, sourceStable: true };
test('partial, failed, skipped and stale evidence cannot certify a release', () => {
  const good = RELEASE_CHECKS.map(({ id }) => ({ id, status: 'passed' }));
  assert.equal(certification(good, [], completed).localStatus, 'passed');
  for (const status of ['failed', 'skipped', 'stale', 'running']) {
    const rows = good.map((row, index) => index ? row : { ...row, status });
    assert.equal(certification(rows, [], completed).localStatus, 'blocked');
  }
  assert.equal(certification(good.slice(1), [], completed).localStatus, 'blocked');
  assert.equal(certification([...good, good[0]], [], completed).localStatus, 'blocked');
  assert.equal(certification([...good, { ...good[0], status: 'failed' }], [], completed).localStatus, 'blocked');
});
test('local checks never authorize deployment or accept external providers', () => {
  const result = certification(RELEASE_CHECKS.map(({ id }) => ({ id, status: 'passed' })), [], completed);
  assert.equal(result.deploymentAuthorized, false);
  assert.equal(result.productionStatus, 'pending-external-acceptance');
  assert.deepEqual(result.externalAcceptance.map(row => row.id), ['usd', 'fiscal', 'stripe', 'ios', 'android-physical', 'production-auth']);
});
test('all-passed checks remain provisional until final source verification', () => {
  const good = RELEASE_CHECKS.map(({ id }) => ({ id, status: 'passed' }));
  for (const run of [undefined, {}, { finished: false, sourceStable: true }, { finished: true },
    { finished: true, sourceStable: false }, { finished: 'true', sourceStable: true }]) {
    assert.equal(certification(good, [], run).localStatus, 'blocked');
  }
  assert.equal(certification(good).runStatus, 'incomplete');
  assert.equal(certification(good, [], { finished: true }).runStatus, 'source-unverified');
  assert.equal(certification(good, [], completed).runStatus, 'complete');
});
test('verified local completion never grants deployment permission', () => {
  const good = RELEASE_CHECKS.map(({ id }) => ({ id, status: 'passed' }));
  const result = certification(good, [], completed);
  assert.equal(result.localStatus, 'passed');
  assert.equal(result.deploymentAuthorized, false);
  assert.equal(result.productionStatus, 'pending-external-acceptance');
});

