/**
 * Plataforma y lanzamiento · local release gate (no GitHub Actions required, see #85).
 *
 *   npm run launch:gate                       # run local gates on HEAD, print report
 *   npm run launch:gate -- --skip-build       # skip `next build` (gate stays pending)
 *   npm run launch:gate -- --evidence qa.json # merge QA/human/owner records for this SHA
 *   npm run launch:gate -- --report-only      # only evaluate existing evidence
 *
 * Writes .launch-evidence/<sha>/{<gate>.log,evidence.json,report.json}. Exit 1 on NO-GO.
 * It never deploys, merges, pushes or contacts Stripe/Supabase.
 */
import {execSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {LAUNCH_GATES, evaluateLaunch, progressBar} from '../lib/launch-readiness.ts';
import {STATIC_CHECKS} from './launch-static-checks.mjs';

const args = process.argv.slice(2);
const flag = name => args.includes(name);
const option = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

const sha = execSync('git rev-parse HEAD', {encoding: 'utf8'}).trim();
const dir = path.join('.launch-evidence', sha);
fs.mkdirSync(dir, {recursive: true});
const evidenceFile = path.join(dir, 'evidence.json');
const stored = fs.existsSync(evidenceFile) ? JSON.parse(fs.readFileSync(evidenceFile, 'utf8')) : [];
const read = file => fs.readFileSync(file, 'utf8');
const digest = text => createHash('sha256').update(text).digest('hex');

function record(gate, status, log, extra = {}) {
  const file = path.join(dir, `${gate.id}.log`);
  // The SHA and gate id are part of the artifact, so identical outputs never share a hash.
  const body = `# ${gate.id} @ ${sha}\n$ ${gate.command}\n${log}`;
  fs.writeFileSync(file, body);
  return {gateId: gate.id, sha, status, recordedAt: new Date().toISOString(), source: `local:${gate.command}`, artifactSha256: digest(body), ...extra};
}

function runLocal(gate) {
  if (gate.id === 'F10-CLEAN-TREE') {
    const dirty = execSync('git status --porcelain', {encoding: 'utf8'}).split('\n').filter(line => line && !line.includes('.launch-evidence'));
    return record(gate, dirty.length ? 'fail' : 'pass', dirty.join('\n') || 'clean');
  }
  if (gate.command.startsWith('static:')) {
    const failures = STATIC_CHECKS[gate.command](read);
    return record(gate, failures.length ? 'fail' : 'pass', failures.join('\n') || 'no findings');
  }
  const started = Date.now();
  const run = spawnSync(gate.command, {shell: true, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024});
  const log = `${run.stdout ?? ''}${run.stderr ?? ''}\nexit=${run.status} duration_ms=${Date.now() - started}`;
  const extra = {};
  const tests = log.match(/^(?:ℹ|#) tests (\d+)$/m), passes = log.match(/^(?:ℹ|#) pass (\d+)$/m);
  if (tests && passes) Object.assign(extra, {total: Number(tests[1]), passed: Number(passes[1])});
  return record(gate, run.status === 0 ? 'pass' : 'fail', log, extra);
}

let evidence = stored.filter(item => item.sha === sha);
if (!flag('--report-only')) {
  for (const gate of LAUNCH_GATES.filter(g => g.kind === 'local')) {
    if (gate.id === 'F10-BUILD' && flag('--skip-build')) continue;
    process.stdout.write(`… ${gate.id} (${gate.command})\n`);
    const result = runLocal(gate);
    evidence = evidence.filter(item => item.gateId !== gate.id).concat(result);
    process.stdout.write(`  ${result.status.toUpperCase()}\n`);
  }
}
const external = option('--evidence');
if (external) {
  const records = JSON.parse(read(external));
  if (!Array.isArray(records)) throw new Error('--evidence must be a JSON array of evidence records');
  const local = new Set(LAUNCH_GATES.filter(g => g.kind === 'local').map(g => g.id));
  // Local gates are only accepted from this runner; manual files cannot override them.
  evidence = evidence.concat(records.filter(item => !local.has(item.gateId)));
}
fs.writeFileSync(evidenceFile, JSON.stringify(evidence, null, 2) + '\n');
const report = evaluateLaunch(sha, evidence);
fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2) + '\n');

console.log(`\nPlatform and launch · ${sha}`);
for (const front of report.fronts) {
  console.log(`\n${front.front} · ${front.name}  ${progressBar(front.percent)} ${front.passed}/${front.mandatory} (${front.percent} %)`);
  for (const r of front.gates) console.log(`  ${r.state.toUpperCase().padEnd(7)} ${r.gate.id}${r.gate.mandatory ? '' : ' (optional)'}${r.reason ? ` — ${r.reason}` : ''}`);
}
console.log(`\nMandatory ${report.passed}/${report.mandatory} (${report.percent} %) · Decision: ${report.decision}`);
process.exitCode = report.decision === 'GO' ? 0 : 1;
