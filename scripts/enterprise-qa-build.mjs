import { spawnSync } from 'node:child_process';

const suites = [
  'tests/enterprise-qa-guard.test.mjs',
  'tests/enterprise-qa-http-e2e.test.mjs',
  'tests/enterprise-qa-auth-probes.test.mjs',
  'tests/enterprise-qa-server-key-check.test.mjs',
  'tests/enterprise-qa-public-indexing.test.mjs',
  'tests/enterprise-qa-browser-access.test.mjs',
  'tests/enterprise-qa-cross-browser.test.mjs',
  'tests/enterprise-qa-visitor-security.test.mjs',
  'tests/company-invitation-acceptance.test.mjs',
  'tests/stripe-test-readiness.test.mjs',
];
const tasks = [
  ['QA isolation', 'node', ['scripts/enterprise-qa-guard.mjs']],
  ['Deterministic contracts (no remote secrets)', 'node', ['--test', ...suites]],
  ['TypeScript', 'npm', ['run', 'typecheck']],
  ['Next.js build', 'npm', ['run', 'build']],
];
for (const [label, executable, args] of tasks) {
  console.log('[GARCILOGA_QA_GATE] Running '+label);
  const child = spawnSync(executable,args,{stdio:'inherit',env:process.env});
  if (child.error) {console.error('[GARCILOGA_QA_GATE] '+label+': '+child.error.message);process.exit(1);}
  if (child.status!==0){console.error('[GARCILOGA_QA_GATE] FAILED '+label+' exit '+child.status);process.exit(child.status||1);}
}
console.log('[GARCILOGA_QA_GATE] PASS: isolated checks, deterministic tests, typecheck and build');
