import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const uri=new URL('../scripts/qa-master-remote-sandbox.mjs',import.meta.url);
const src=readFileSync(uri,'utf8');
test('remote runner is inert unless the QA branch explicitly starts one run',()=>{
 const r=spawnSync(process.execPath,[uri.pathname],{
  encoding:'utf8',timeout:8000,env:{PATH:process.env.PATH??'',VERCEL_ENV:'production'}
 });
 assert.equal(r.status,0,r.stderr);
 assert.match(r.stdout,/SKIPPED/);
});
test('an untrusted preview can never launch a remote privileged VM',()=>{
 const r=spawnSync(process.execPath,[uri.pathname,'--qa-once'],{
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
  "networkPolicy:{mode:'allow-all'}",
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
 const deps=src.indexOf("stage='DEPENDENCIES'");
 const copy=src.indexOf("stage='COPY_AUDITED_SOURCE'");
 assert.ok(workspace>0&&workspace<deps&&deps<copy);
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
test('Chromium host libraries use supported Amazon Linux package manager, not apt',()=>{
 assert.match(src,/CHROMIUM_LIBRARIES','dnf'/);
 assert.match(src,/--only-shell chromium/);
 assert.doesNotMatch(src,/--with-deps chromium/);
 assert.match(src,/\{sudo:true\}/);
});

test('Sandbox OS is determined at runtime, supporting Ubuntu and Amazon Linux safely',()=>{
 assert.match(src,/\. \/etc\/os-release; printf/);
 assert.match(src,/host==='ubuntu'\|\|host==='debian'/);
 assert.match(src,/\['amzn','fedora','rhel'\]\.includes\(host\)/);
 assert.match(src,/npx playwright install-deps chromium/);
 assert.match(src,/npx playwright install --only-shell chromium/);
 assert.match(src,/UNSUPPORTED_CHROMIUM_HOST/);
 const detect=src.indexOf("stage='HOST_IDENTIFICATION'");
 const libs=src.indexOf("stage='CHROMIUM_DEPENDENCIES'");
 const browser=src.indexOf("stage='CHROMIUM'");
 assert.ok(detect>=0&&detect<libs&&libs<browser);
});
