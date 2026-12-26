import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { RELEASE_CHECKS, certification } from '../lib/release-certification.mjs';
import { readAndroidEvidence } from './android-physical-evidence.mjs';

const args = process.argv.slice(2);
const selection = args.find(arg => arg.startsWith('--only='))?.slice(7).split(',');
if (args.some(arg => !arg.startsWith('--only=') && arg !== '--list') || selection?.some(id => !RELEASE_CHECKS.some(check => check.id === id))) throw Error('Use --list or --only=unit,types,...');
if (args.includes('--list')) { console.log(RELEASE_CHECKS.map(check => check.id).join('\n')); process.exit(0); }
const root = resolve(import.meta.dirname, '..');
process.chdir(root);
const output = resolve(root, 'reports/release');
mkdirSync(output, { recursive: true });
const git = (...params) => {
  const result = spawnSync('git', params, { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) throw Error('Git evidence unavailable');
  return result.stdout.trim();
};
function revision() {
  const files = git('ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean)
    .filter(file => file !== 'next-env.d.ts' && !file.startsWith('reports/') && !file.endsWith('.tsbuildinfo') && !file.startsWith('lib/localization/sections/')).sort();
  const hash = createHash('sha256');
  for (const file of files) { hash.update(file + '\0'); hash.update(existsSync(file) ? readFileSync(file) : '<deleted>'); }
  return { commit: git('rev-parse', 'HEAD'), sourceDigest: hash.digest('hex'), dirty: Boolean(git('status', '--porcelain', '--untracked-files=normal')) };
}
const source = revision();
// RV-4: physical Android records are reported, never inferred from emulated runs.
const androidRows = readAndroidEvidence([]);
const report = { schemaVersion: 2, startedAt: new Date().toISOString(), source, sourceVerified: false, results: [], androidEvidence: androidRows.map(row => ({ file: row.path.slice(root.length + 1), valid: row.valid, accepted: row.accepted, errors: row.errors })), ...certification([], androidRows) };
function save() {
  Object.assign(report, certification(report.results, androidRows, {
    finished: Boolean(report.finishedAt), sourceStable: report.sourceVerified === true,
  }));
  writeFileSync(resolve(output, 'certification.json'), JSON.stringify(report, null, 2) + '\n');
}
save(); // Immediately invalidate any prior certificate, even if interrupted.
// Fixed local values; no application secrets or live flags inherited by checks.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  ['PATH', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'COMSPEC', 'CI', 'PLAYWRIGHT_BROWSERS_PATH'].includes(key.toUpperCase())));
Object.assign(env, { NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:5495', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'validation-placeholder', SUPABASE_SECRET_KEY: 'validation-placeholder', NEXT_PUBLIC_APP_URL: 'http://127.0.0.1:3295', NEXT_TELEMETRY_DISABLED: '1', GARCILOGA_BUILD_CPUS: '2' });
for (const check of RELEASE_CHECKS) {
  if (selection && !selection.includes(check.id)) { report.results.push({ id: check.id, status: 'skipped' }); save(); continue; }
  // Build's generated localization files are required even when invoked directly.
  const commands = check.id === 'build' ? [['scripts/localization-sections.mjs'], check.args] : [check.args];
  const log = createWriteStream(resolve(output, check.id + '.log'));
  const start = Date.now();
  let status = 'passed';
  for (const command of commands) {
    const code = await new Promise(resolveCode => {
      const child = spawn(process.execPath, command, { cwd: root, env: { ...env, ...check.env }, stdio: ['ignore', 'pipe', 'pipe'] });
      child.stdout.pipe(log, { end: false }); child.stderr.pipe(log, { end: false });
      child.on('error', error => { log.write(error.message); resolveCode(1); });
      child.on('close', code => resolveCode(code ?? 1));
    });
    if (code !== 0) { status = 'failed'; break; }
  }
  await new Promise(done => log.end(done));
  report.results.push({ id: check.id, status, durationMs: Date.now() - start, log: check.id + '.log' });
  save();
  console.log(`${status.toUpperCase()} ${check.id}`);
}
const finalSource = revision();
if (finalSource.commit !== source.commit || finalSource.sourceDigest !== source.sourceDigest) {
  report.sourceChangedDuringRun = true;
  report.results = report.results.map(row => row.status === 'passed' ? { ...row, status: 'stale' } : row);
}
report.sourceVerified = !report.sourceChangedDuringRun;
report.finishedAt = new Date().toISOString();
save();
console.log(`Local: ${report.localStatus}; Android físico: ${report.androidPhysical}; production: ${report.productionStatus}. Report: reports/release/certification.json`);
process.exitCode = report.localStatus === 'passed' ? 0 : 1;

