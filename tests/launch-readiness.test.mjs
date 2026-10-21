import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LAUNCH_GATES, evaluateLaunch, progressBar} from '../lib/launch-readiness.ts';
import {platformConfigFailures, androidReleaseFailures, legalPagesFailures} from '../scripts/launch-static-checks.mjs';

const sha = 'a'.repeat(40);
const other = 'b'.repeat(40);
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
let n = 0;
const hash = () => (++n).toString(16).padStart(64, '0');
const pass = (gateId, extra = {}) => ({gateId, sha, status: 'pass', recordedAt: '2026-10-21T10:00:00Z', source: 'test', artifactSha256: hash(), ...extra});
const allPass = () => LAUNCH_GATES.filter(g => g.mandatory).map(g => {
  const extra = {};
  if (g.minimumTotal) Object.assign(extra, {passed: g.minimumTotal, total: g.minimumTotal});
  if (g.kind === 'human') extra.reviewer = 'Revisora QA';
  if (g.kind === 'owner') Object.assign(extra, {reviewer: 'Propietario', recordedAt: '2026-10-21T12:00:00Z'});
  return pass(g.id, extra);
});

test('catalog covers F10–F14 with unique ids and only #85 optional', () => {
  assert.deepEqual([...new Set(LAUNCH_GATES.map(g => g.front))], ['F10', 'F11', 'F12', 'F13', 'F14']);
  assert.equal(new Set(LAUNCH_GATES.map(g => g.id)).size, LAUNCH_GATES.length);
  assert.deepEqual(LAUNCH_GATES.filter(g => !g.mandatory).map(g => g.id), ['F10-GITHUB-ACTIONS']);
  assert.ok(LAUNCH_GATES.filter(g => g.kind === 'local').every(g => g.command));
  assert.equal(LAUNCH_GATES.find(g => g.id === 'F14-E2E-ENTERPRISE').minimumTotal, 35);
});

test('no evidence is NO-GO with every mandatory gate pending', () => {
  const report = evaluateLaunch(sha, []);
  assert.equal(report.decision, 'NO-GO');
  assert.equal(report.passed, 0);
  assert.equal(report.blockers.length, report.mandatory);
  assert.ok(report.blockers.every(b => b.state === 'pending'));
});

test('complete evidence for the exact SHA is GO; optional Actions never counted', () => {
  const report = evaluateLaunch(sha, allPass());
  assert.equal(report.decision, 'GO');
  assert.equal(report.percent, 100);
  assert.equal(report.mandatory, LAUNCH_GATES.length - 1);
  assert.equal(report.fronts.find(f => f.front === 'F10').gates.find(r => r.gate.id === 'F10-GITHUB-ACTIONS').state, 'pending');
});

test('evidence from another SHA is stale and never extrapolated', () => {
  const report = evaluateLaunch(sha, allPass().map(e => e.gateId === 'F10-BUILD' ? {...e, sha: other} : e));
  assert.equal(report.decision, 'NO-GO');
  assert.deepEqual(report.blockers.map(b => [b.gate.id, b.state]), [['F10-BUILD', 'stale']]);
});

test('malformed release SHA fails closed', () => {
  assert.equal(evaluateLaunch('HEAD', allPass()).decision, 'NO-GO');
  assert.equal(evaluateLaunch(sha.toUpperCase(), allPass()).decision, 'NO-GO');
});

test('34/35 enterprise E2E or a short matrix is not a pass', () => {
  for (const counts of [{passed: 34, total: 35}, {passed: 8, total: 8}]) {
    const report = evaluateLaunch(sha, allPass().map(e => e.gateId === 'F14-E2E-ENTERPRISE' ? {...e, ...counts} : e));
    assert.equal(report.blockers[0].gate.id, 'F14-E2E-ENTERPRISE');
    assert.equal(report.blockers[0].state, 'invalid');
  }
});

test('human reviews need a named reviewer and skipped is never a pass', () => {
  let report = evaluateLaunch(sha, allPass().map(e => e.gateId === 'F13-LEGAL-REVIEW' ? {...e, reviewer: ' '} : e));
  assert.deepEqual(report.blockers.map(b => b.gate.id), ['F13-LEGAL-REVIEW']);
  report = evaluateLaunch(sha, allPass().map(e => e.gateId === 'F14-STRIPE-TEST' ? {...e, status: 'skipped'} : e));
  assert.equal(report.blockers[0].state, 'pending');
});

test('reused artifact hashes across gates invalidate both records', () => {
  const evidence = allPass();
  evidence.find(e => e.gateId === 'F14-ROLLBACK-DRILL').artifactSha256 = evidence.find(e => e.gateId === 'F14-STRIPE-TEST').artifactSha256;
  const report = evaluateLaunch(sha, evidence);
  assert.deepEqual(report.blockers.map(b => b.gate.id).sort(), ['F14-ROLLBACK-DRILL', 'F14-STRIPE-TEST']);
});

test('latest record wins and a newer failure after authorization blocks GO', () => {
  const evidence = allPass();
  evidence.push({...pass('F14-UNIT-SUITE'), status: 'fail', recordedAt: '2026-10-21T13:00:00Z'});
  const report = evaluateLaunch(sha, evidence);
  assert.deepEqual(report.blockers.map(b => [b.gate.id, b.state]).sort(), [['F14-OWNER-AUTHORIZATION', 'invalid'], ['F14-UNIT-SUITE', 'fail']]);
});

test('per-front percentages use mandatory gates only', () => {
  const report = evaluateLaunch(sha, allPass().filter(e => e.gateId.startsWith('F10-')));
  const f10 = report.fronts.find(f => f.front === 'F10');
  assert.equal(f10.passed, 5);
  assert.equal(f10.mandatory, 5);
  assert.equal(f10.percent, 100);
  assert.equal(report.fronts.find(f => f.front === 'F14').percent, 0);
  assert.equal(progressBar(33.9), '███░░░░░░░');
  assert.equal(progressBar(150), '██████████');
});

test('static platform, Android and legal checks pass on this repository', () => {
  assert.deepEqual(platformConfigFailures(read), []);
  assert.deepEqual(androidReleaseFailures(read), []);
  assert.deepEqual(legalPagesFailures(read), []);
});

test('static checks detect regressions', () => {
  const tampered = (path, from, to) => file => file === path ? read(file).replace(from, to) : read(file);
  assert.ok(platformConfigFailures(tampered('next.config.ts', "frame-ancestors 'none'", "frame-ancestors *")).length);
  assert.ok(platformConfigFailures(file => file === 'vercel.json' ? JSON.stringify({git: {deploymentEnabled: {'sandbox/x': true}}}) : read(file)).length);
  assert.ok(androidReleaseFailures(tampered('mobile/android/app/src/main/AndroidManifest.xml', 'usesCleartextTraffic="false"', 'usesCleartextTraffic="true"')).length);
  assert.ok(legalPagesFailures(tampered('app/sitemap.ts', '"/refunds", ', '')).length);
});

test('runner never deploys and local gates cannot be overridden by manual files', () => {
  const runner = read('scripts/launch-gate.mjs');
  assert.doesNotMatch(runner, /git push|vercel deploy|gh pr merge|stripe\.com/);
  assert.match(runner, /records\.filter\(item => !local\.has\(item\.gateId\)\)/);
  assert.match(read('.gitignore'), /^\.launch-evidence\/$/m);
});
