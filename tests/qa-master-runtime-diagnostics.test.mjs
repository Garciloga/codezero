import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const oidc=fileURLToPath(new URL('../scripts/qa-master-oidc-diagnose.mjs',import.meta.url));
const runtime=fileURLToPath(new URL('../scripts/qa-master-browser-runtime-check.mjs',import.meta.url));
test('OIDC diagnostic is inert outside the exact QA Actions identity and emits no token',()=>{
 for(const env of [{},{GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'other/repository',GITHUB_REF:'refs/heads/main'}]){
  const result=spawnSync(process.execPath,[oidc],{env,encoding:'utf8',timeout:10000});
  assert.equal(result.status,0);assert.equal(result.stdout.trim(),'NARA_QA_OIDC_IDENTITY SKIPPED');
 }
});
test('Chromium runtime proof script parses independently of credentials',()=>{
 const result=spawnSync(process.execPath,['--check',runtime],{encoding:'utf8',timeout:10000});
 assert.equal(result.status,0,result.stderr);
});
