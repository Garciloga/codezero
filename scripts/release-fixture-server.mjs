import http from 'node:http';
import { spawn } from 'node:child_process';

import { createSupabaseFixture } from './release-supabase-fixture.mjs';
import {companyLifecycleReleaseTables} from './company-lifecycle-release-fixture.mjs';
import {supportReleaseTables} from './support-release-fixture.mjs';

// Anonymous visitors receive 401 from Auth. RV-4 personas sign in through the real
// login form against this synthetic Auth/PostgREST; no live project is contacted.
const supportFixture=process.env.CODEZERO_RELEASE_SUPPORT_FIXTURE==='1';
const lifecycleFixture=process.env.CODEZERO_RELEASE_LIFECYCLE_FIXTURE==='1';
const fixture = createSupabaseFixture({ tableOverrides:{...(supportFixture?supportReleaseTables():{}),...(lifecycleFixture?companyLifecycleReleaseTables():{})},log: process.env.RELEASE_FIXTURE_TRACE ? line => console.log('[supabase-fixture] ' + line) : undefined });
const db = http.createServer(fixture.handle);
await new Promise((resolve, reject) => { db.once('error', reject); db.listen(5495, '127.0.0.1', resolve); });
// Allowlist instead of inheriting live Stripe, Supabase, worker keys or feature flags.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  ['PATH', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'COMSPEC', 'CI'].includes(key.toUpperCase())));
Object.assign(env, {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:5495',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'validation-placeholder',
  SUPABASE_SECRET_KEY: 'validation-placeholder',
  NEXT_PUBLIC_APP_URL: 'http://127.0.0.1:3295',
  NEXT_TELEMETRY_DISABLED: '1',
  GARCILOGA_BUILD_CPUS: '2',
  CODEZERO_ENVIRONMENT: 'sandbox',
  CODEZERO_WORKSPACE_SANDBOX: '1',
  CODEZERO_SANDBOX_PROJECT_REF: 'local',
  CODEZERO_ROLE_TRAINING: '1',
  ...(supportFixture?{GARCILOGA_SUPPORT_OPERATOR_DESK:'1',GARCILOGA_SUPPORT_CUSTOMER_STATE:'1'}:{})
});
// Production bundles are essential: Next dev needs eval, which the real CSP rejects.
// Build with these same synthetic public settings rather than reuse a live bundle.
async function prepare(args) {
  const code = await new Promise((resolve, reject) => {
    const job = spawn(process.execPath, args, { env, stdio: 'inherit' });
    job.once('error', reject);
    job.once('exit', resolve);
  });
  if (code !== 0) throw Error('Release fixture build failed');
}
try {
  if(process.env.CODEZERO_UI_REUSE_BUILD!=='1'){
  await prepare(['scripts/localization-sections.mjs']);
  await prepare(['node_modules/next/dist/bin/next', 'build']);
  }
} catch (error) {
  db.close();
  throw error;
}
const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3295'], { env, stdio: 'inherit' });
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  child.kill('SIGTERM');
  db.close();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
child.on('error', error => { console.error(error.message); stop(); process.exitCode = 1; });
child.on('exit', code => { if (fixture.unknown.size) console.log('[supabase-fixture] unseeded: ' + [...fixture.unknown].sort().join(', '));
  db.close(); process.exitCode = stopping ? 0 : code ?? 1; });
