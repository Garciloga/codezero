import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const p=new URL('../scripts/qa-master-readiness.mjs',import.meta.url);
const script=readFileSync(p,'utf8');
const safeEnv={
 PATH:process.env.PATH??'',VERCEL_ENV:'preview',
 VERCEL_GIT_COMMIT_REF:'feat/nara-qa-master-modular-certification-20261031',
 VERCEL_GIT_COMMIT_SHA:'a'.repeat(40),CODEZERO_ENVIRONMENT:'sandbox',
 CODEZERO_SANDBOX_PROJECT_REF:'lfbviwinvgcydgcpfezp',
 NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',
 GARCILOGA_QA_MASTER_ATTEST:'1',GARCILOGA_QA_MASTER_AUTH_SMOKE:'1',
 GARCILOGA_QA_SUPPORT_SMOKE:'1'
};
test('readiness identifies real missing image and browser authorization as BLOCKED',()=>{
 const out=spawnSync(process.execPath,[fileURLToPath(p)],{env:safeEnv,encoding:'utf8',timeout:6000});
 assert.equal(out.status,0,out.stderr);
 assert.match(out.stdout,/NARA_QA_READINESS BLOCKED/);
 assert.match(out.stdout,/browser-image-config/);
 assert.match(out.stdout,/browser-run-opt-in/);
 assert.match(out.stdout,/temporary-fixture-broker/);
});
test('even a fully configured browser cannot claim certification or deploy authorization',()=>{
 const out=spawnSync(process.execPath,[fileURLToPath(p)],{env:{
  ...safeEnv,GARCILOGA_QA_BROWSER_IMAGE:'nara-qa-browser@sha256:'+'a'.repeat(64),
  GARCILOGA_QA_BROWSER_E2E:'1',GARCILOGA_QA_AUTONOMOUS_FIXTURES:'1'
 },encoding:'utf8',timeout:6000});
 assert.equal(out.status,0,out.stderr);
 assert.match(out.stdout,/CONFIGURED_NOT_VERIFIED/);
 assert.match(script,/browserE2ECertified:false,productionAuthorized:false/);
});
test('production context never becomes QA-ready',()=>{
 const out=spawnSync(process.execPath,[fileURLToPath(p)],{env:{
  ...safeEnv,VERCEL_ENV:'production',CODEZERO_ENVIRONMENT:'production'
 },encoding:'utf8',timeout:6000});
 assert.equal(out.status,0,out.stderr);
 assert.match(out.stdout,/isolated-qa-environment/);
 assert.match(out.stdout,/BLOCKED/);
});
test('readiness is read-only and never consumes secrets',()=>{
 assert.doesNotMatch(script,/SUPABASE_SECRET_KEY|GARCILOGA_QA_FIXTURE_AGENT_KEY|STRIPE_SECRET_KEY/);
 assert.doesNotMatch(script,/fetch\(|createClient\(|provisionFixture\(|cleanupFixture\(/);
 assert.match(script,/kind:'readiness-not-certification'/);
});
