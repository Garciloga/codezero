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
  "await sandbox.update({networkPolicy:{allow:",
  "apikey:e.SUPABASE_SECRET_KEY",
  "Authorization:'Bearer '+e.SUPABASE_SECRET_KEY",
  "SUPABASE_SECRET_KEY:'QA_BROKER_ONLY_'",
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
