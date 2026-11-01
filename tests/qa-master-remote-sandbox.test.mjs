import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const uri=new URL('../scripts/qa-master-remote-sandbox.mjs',import.meta.url);
const src=readFileSync(uri,'utf8');
test('remote runner is inert unless the QA branch explicitly starts one run',()=>{
 const r=spawnSync(process.execPath,[fileURLToPath(uri)],{
  encoding:'utf8',timeout:8000,env:{PATH:process.env.PATH??'',VERCEL_ENV:'production'}
 });
 assert.equal(r.status,0,r.stderr);
 assert.match(r.stdout,/SKIPPED/);
});
test('an untrusted preview can never launch a remote privileged VM',()=>{
 const r=spawnSync(process.execPath,[fileURLToPath(uri),'--qa-once'],{
  encoding:'utf8',timeout:8000,env:{
   PATH:process.env.PATH??'',VERCEL_ENV:'production',
   CODEZERO_ENVIRONMENT:'production'
  }
 });
 assert.equal(r.status,2,r.stderr);
 assert.match(r.stderr,/QA_BRANCH_CREDENTIAL_OR_TARGET_GUARD/);
});
test('remote E2E has independent SHA attestation and never stores QA secrets inside the VM',()=>{
 for(const x of [
  "runnerSha!==targetSha",
  'verifyServerAttestation(target,targetSha,{oidcToken:e.VERCEL_OIDC_TOKEN})',
  "process.argv[2]!=='--qa-once'",
  "e.NEXT_PUBLIC_SUPABASE_URL===QA_URL",
  "e.CODEZERO_SANDBOX_PROJECT_REF===QA_REF",
  "persistent:false",
  "networkPolicy:{mode:'deny-all'}",
  "image:browserImage,",
  "PINNED_QA_BROWSER_IMAGE_REQUIRED", 
  "await sandbox.updateNetworkPolicy({allow:",
  "match:{path:{exact:'/api/qa-master/fixtures'},method:['POST']}",
  "Authorization:'Bearer '+e.GARCILOGA_QA_FIXTURE_AGENT_KEY",
  "GARCILOGA_QA_FIXTURE_AGENT_KEY:'QA_BROKER_ONLY_'",
  "await sandbox.stop()",
  "parsed.teardown!=='PASS'",
  "parsed.certified!==false"
 ])assert.ok(src.includes(x),x);
 assert.doesNotMatch(src,/STRIPE_SECRET_KEY|kwfzhpapvpdatdfwhouf|console\.(log|error)\([^\n]*(?:e\.SUPABASE_SECRET_KEY|e\.VERCEL_OIDC_TOKEN)/);
});
test('remote browser passes only immutable QA module code and prevents secrets in logs',()=>{
 assert.match(src,/scripts\/qa-master-browser-smoke\.mjs/);
 assert.match(src,/lib\/qa-master\/provision\.mjs/);
 assert.match(src,/lib\/qa-master\/target\.mjs/);
 assert.match(src,/lib\/qa-master\/catalog\.mjs/);
 assert.match(src,/NARA_QA_BROWSER_E2E \(\?:PASS\|FAIL\|BLOCKED\)/);
 assert.doesNotMatch(src,/console\.log\(await attempt\.stdout\(\)\)|\.env\.local|writeFileSync\([^)]*SECRET/);
});

test('Sandbox workspace is created before installs, and code runs only from explicit cwd',()=>{
 const workspace=src.indexOf("await command('WORKSPACE','mkdir',['-p','/vercel/sandbox/scripts','/vercel/sandbox/lib/qa-master'])");
 const verify=src.indexOf("stage='PREBUILT_BROWSER'");
 const copy=src.indexOf("stage='COPY_AUDITED_SOURCE'");
 assert.ok(workspace>0&&workspace<verify&&verify<copy);
 assert.match(src,/cwd:'\/vercel\/sandbox'/);
 assert.doesNotMatch(src,/await sandbox\.mkDir\('scripts'\)/);
});

test('admin credentials are never injected into client requests or copied into the Sandbox',()=>{
 assert.doesNotMatch(src,/apikey\s*:\s*e\.SUPABASE_SECRET_KEY/);
 assert.doesNotMatch(src,/Authorization\s*:\s*['`]?Bearer ['`]?\s*\+\s*e\.SUPABASE_SECRET_KEY/);
 assert.doesNotMatch(src,/SUPABASE_SECRET_KEY\s*:/);
 assert.doesNotMatch(src,/e\.SUPABASE_SECRET_KEY/);
 assert.match(src,/path:\{exact:'\/api\/qa-master\/fixtures'\},method:\['POST'\]/);
 assert.match(src,/GARCILOGA_QA_FIXTURE_AGENT_KEY:'QA_BROKER_ONLY_'/);
 assert.match(src,/\[new URL\(QA_URL\)\.hostname\]:\[\]/);
});
test('runtime uses a prebuilt Chromium image; cannot fetch npm or install OS packages',()=>{
 assert.match(src,/GARCILOGA_QA_BROWSER_IMAGE/);
 assert.match(src,/image:browserImage/);
 assert.match(src,/BROWSER_IMAGE_VERIFY/);
 assert.doesNotMatch(src,/CHROMIUM_LIBRARIES|CHROMIUM_INSTALL|DEPENDENCY_INSTALL/);
 assert.doesNotMatch(src,/install-deps chromium|--only-shell chromium/);
});

test('image must be a local VCR QA-only repository tag',()=>{
 assert.match(src,/\^nara-qa-browser@sha256:/);
 assert.match(src,/validImage/);
 assert.match(src,/PINNED_QA_BROWSER_IMAGE_REQUIRED/);
 assert.doesNotMatch(src,/image:\s*['"]mcr\.|image:\s*['"]docker\.io/);
});

test('browser image is explicitly built with pinned QA packages and chromium at build time',()=>{
 const docker=readFileSync(new URL('../qa/browser/Dockerfile',import.meta.url),'utf8');
 assert.match(docker,/FROM node:24-bookworm/);
 assert.match(docker,/@playwright\/test@1\.62\.1/);
 assert.match(docker,/@supabase\/supabase-js@2\.118\.0/);
 assert.match(docker,/npx playwright install --with-deps chromium/);
 assert.doesNotMatch(docker,/SUPABASE_SECRET_KEY|STRIPE_SECRET_KEY|VERCEL_OIDC_TOKEN/);
});
