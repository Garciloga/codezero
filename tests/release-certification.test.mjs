import test from 'node:test';
import assert from 'node:assert/strict';
import { RELEASE_CHECKS, certification } from '../lib/release-certification.mjs';
test('partial, failed, skipped and stale evidence cannot certify a release', () => {
  const good = RELEASE_CHECKS.map(({ id }) => ({ id, status: 'passed' }));
  assert.equal(certification(good).localStatus, 'passed');
  for (const status of ['failed', 'skipped', 'stale', 'running']) {
    const rows = good.map((row, index) => index ? row : { ...row, status });
    assert.equal(certification(rows).localStatus, 'blocked');
  }
  assert.equal(certification(good.slice(1)).localStatus, 'blocked');
  assert.equal(certification([...good, good[0]]).localStatus, 'blocked');
  assert.equal(certification([...good, { ...good[0], status: 'failed' }]).localStatus, 'blocked');
});
test('local checks never authorize deployment or accept external providers', () => {
  const result = certification(RELEASE_CHECKS.map(({ id }) => ({ id, status: 'passed' })));
  assert.equal(result.deploymentAuthorized, false);
  assert.equal(result.productionStatus, 'pending-external-acceptance');
  assert.deepEqual(result.externalAcceptance.map(row => row.id), ['usd', 'fiscal', 'stripe', 'ios', 'android-physical', 'production-auth']);
});
