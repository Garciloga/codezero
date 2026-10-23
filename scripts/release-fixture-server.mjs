import http from 'node:http';
import { spawn } from 'node:child_process';

// Anonymous browser target only. Authenticated role and RLS suites run separately.
const db = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const url = new URL(req.url, 'http://127.0.0.1:5495');
  if (url.pathname.startsWith('/auth/')) {
    res.writeHead(401);
    return res.end(JSON.stringify({ message: 'Synthetic anonymous session' }));
  }
  if (url.pathname === '/rest/v1/plans') {
    return res.end(JSON.stringify([
      { name: 'free', price_monthly_cents: 0, exercise_limit: 20, exam_limit: 1, project_limit: 0 },
      { name: 'starter', price_monthly_cents: 24900, exercise_limit: 200, exam_limit: 10, project_limit: 5 },
      { name: 'pro', price_monthly_cents: 69900, exercise_limit: 1000, exam_limit: 50, project_limit: 20 },
    ]));
  }
  return res.end('[]');
});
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
child.on('exit', code => { db.close(); process.exitCode = stopping ? 0 : code ?? 1; });
