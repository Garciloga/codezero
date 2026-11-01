import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const uri=new URL('../scripts/qa-master-autonomous-browser.mjs',import.meta.url);
const source=readFileSync(uri,'utf8');
const run=env=>spawnSync(process.execPath,[fileURLToPath(uri)],{
 encoding:'utf8',timeout:6000,env:{PATH:process.env.PATH??'',...env}
});
test('ordinary builds never launch privileged Chromium',()=>{
 const r=run({VERCEL_ENV:'preview'});
 assert.equal(r.status,0,r.stderr);
 assert.match(r.stdout,/SKIPPED/);
});
test('production cannot opt in to the QA browser',()=>{
 const r=run({GARCILOGA_QA_BROWSER_AUTORUN:'1',VERCEL_ENV:'production'});
 assert.equal(r.status,2,r.stderr);
 assert.match(r.stderr,/QA_PREVIEW_GUARDS_OR_IMAGE_NOT_READY/);
});
test('QA browser opt-in still requires signed target, image, broker and two independent flags',()=>{
 const r=run({
  GARCILOGA_QA_BROWSER_AUTORUN:'1',VERCEL_ENV:'preview',
  VERCEL_GIT_COMMIT_REF:'feat/nara-qa-master-modular-certification-20261031',
  CODEZERO_ENVIRONMENT:'sandbox',
  CODEZERO_SANDBOX_PROJECT_REF:'lfbviwinvgcydgcpfezp',
  NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',
  GARCILOGA_QA_MASTER_ATTEST:'1'
 });
 assert.equal(r.status,2,r.stderr);
 assert.match(r.stderr,/BLOCKED/);
 assert.match(source,/e.GARCILOGA_QA_BROWSER_E2E==='1'/);
 assert.match(source,/e.GARCILOGA_QA_AUTONOMOUS_FIXTURES==='1'/);
 assert.match(source,/e.GARCILOGA_QA_FIXTURE_AGENT_KEY\?\.length>=48/);
 assert.match(source,/VERCEL_OIDC_TOKEN/);
 assert.match(source,/GARCILOGA_QA_BROWSER_IMAGE/);
});
test('run invokes only the guarded QA remote script, never main or production deployment',()=>{
 assert.match(source,/qa-master-remote-sandbox.mjs','--qa-once'/);
 assert.doesNotMatch(source,/vercel deploy|git push|merge_pull_request|STRIPE_SECRET_KEY|SUPABASE_SECRET_KEY/);
});
