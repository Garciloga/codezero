#!/usr/bin/env node
/**
 * Orbit X local Analytics gate: zero GitHub Actions minutes, no DB or network.
 * Runs the actual Node tests for the company comparison and heatmap.
 * Usage: node scripts/orbit-x-local-analytics-check.mjs
 *
 * PASS    Both Node test suites were executed and exited successfully.
 * FAIL    One or more tests executed and failed.
 * BLOCKED Required files/runtime are missing or the process cannot spawn.
 */
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const checks=[
 'tests/orbit-x-business-comparison.test.mjs',
 'tests/orbit-x-business-heatmap.test.mjs',
 'lib/business-intelligence/engine.mjs',
 'lib/orbit-bi-view.ts',
 'lib/orbit-business-comparison.ts',
 'lib/orbit-business-heatmap.ts',
 'app/components/orbit-business-comparison.tsx',
 'app/components/orbit-business-heatmap.tsx',
 'app/components/orbit-surface.module.css',
 'app/components/orbit-business-panel.tsx',
 'lib/localization/en-client-extension.json',
 'lib/localization/pt-client-extension.json',
 'lib/localization/fr-client-extension.json'
];
if(process.argv.length!==2){
 console.error('BLOCKED ORBIT_X_UNSUPPORTED_ARGUMENTS');
 process.exitCode=2;
}else if(Number(process.versions.node.split('.')[0])<22){
 console.error('BLOCKED ORBIT_X_NODE_22_REQUIRED');
 process.exitCode=2;
}else{
 const missing=checks.filter(path=>!existsSync(resolve(root,path)));
 if(missing.length){
  console.error('BLOCKED ORBIT_X_MISSING_FILES',missing.join(', '));
  process.exitCode=2;
 }else{
  // Tests consume only local fixtures and authorized projection logic.
  // Keep remote app credentials out of the test subprocess.
  const safeEnv=Object.fromEntries(Object.entries(process.env).filter(([name])=>
   !/^(?:SUPABASE|STRIPE|GITHUB|GH_|VERCEL|RESEND|OPENAI)(?:_|$)/i.test(name)));
  const args=['--experimental-strip-types','--test',...checks.slice(0,2)];
  console.log('ORBIT_X_LOCAL_ANALYTICS_CHECK',process.execPath,args.join(' '));
  const result=spawnSync(process.execPath,args,{cwd:root,env:safeEnv,stdio:'inherit'});
  if(result.error||result.signal||result.status===null){
   console.error('BLOCKED ORBIT_X_TEST_RUNNER_UNAVAILABLE',result.error?.message??result.signal);
   process.exitCode=2;
  }else{
   console.log(result.status===0?'PASS ORBIT_X_ANALYTICS_TESTS':'FAIL ORBIT_X_ANALYTICS_TESTS',result.status);
   process.exitCode=result.status===0?0:1;
  }
 }
}
