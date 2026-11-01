import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const url=new URL('../scripts/qa-master-oidc-preflight.mjs',import.meta.url);
const src=readFileSync(url,'utf8');
test('OIDC preflight is inert by default, even for production',()=>{
 const r=spawnSync(process.execPath,[fileURLToPath(url)],{
  encoding:'utf8',timeout:8000,env:{PATH:process.env.PATH??'',VERCEL_ENV:'production'}
 });
 assert.equal(r.status,0);
 assert.match(r.stdout,/SKIPPED/);
});
test('OIDC preflight refuses an opt-in lacking attested QA branch and target',()=>{
 const r=spawnSync(process.execPath,[fileURLToPath(url)],{
  encoding:'utf8',timeout:8000,env:{
   PATH:process.env.PATH??'',GARCILOGA_QA_BROWSER_OIDC_PREFLIGHT:'1',
   VERCEL_ENV:'production',CODEZERO_ENVIRONMENT:'production'
  }
 });
 assert.equal(r.status,2);
 assert.match(r.stderr,/BRANCH_OR_TARGET_GUARD/);
});
test('OIDC preflight verifies target SHA through remote attestation without exposing secrets',()=>{
 assert.match(src,/verifyServerAttestation\(target,sha,\{oidcToken:e\.VERCEL_OIDC_TOKEN\}\)/);
 assert.match(src,/sha!==e\.VERCEL_GIT_COMMIT_SHA/);
 assert.match(src,/GARCILOGA_QA_BROWSER_OIDC_PREFLIGHT!=='1'/);
 assert.doesNotMatch(src,/console\.(log|error)\([^\n]*(?:VERCEL_OIDC_TOKEN|SUPABASE_SECRET_KEY)/);
 assert.doesNotMatch(src,/kwfzhpapvpdatdfwhouf|STRIPE_SECRET_KEY/);
});
