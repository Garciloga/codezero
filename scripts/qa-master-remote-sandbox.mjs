#!/usr/bin/env node
/**
 * One-shot QA Chrome runner: from the Vercel QA Build (OIDC), create an
 * ephemeral Vercel Sandbox with Chromium and safe credential brokering.
 * No plaintext credentials are written into the Sandbox VM, artifacts or logs.
 * The sandbox can reach ONLY its previously attested QA Preview and QA Supabase.
 */
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdirSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {QA_REF,QA_URL} from '../lib/qa-master/provision.mjs';
import {validatedQAPreview,verifyServerAttestation} from '../lib/qa-master/target.mjs';

const e=process.env,repo=fileURLToPath(new URL('../',import.meta.url));
if(process.argv.length!==3||process.argv[2]!=='--qa-once'){
 console.log('NARA_QA_SANDBOX_BROWSER SKIPPED · single QA-only opt-in required');
 process.exit(0);
}
const runnerSha=e.VERCEL_GIT_COMMIT_SHA,targetSha=e.GARCILOGA_QA_BROWSER_TARGET_SHA;
const target=validatedQAPreview({
 GARCILOGA_QA_BASE_URL:e.GARCILOGA_QA_BROWSER_TARGET_URL,
 GARCILOGA_QA_APPROVED_HOST:e.GARCILOGA_QA_BROWSER_TARGET_HOST,
 GARCILOGA_QA_PROJECT_REF:e.CODEZERO_SANDBOX_PROJECT_REF,
 GARCILOGA_QA_DEPLOYMENT_ID:e.GARCILOGA_QA_BROWSER_TARGET_DEPLOYMENT_ID,
 GARCILOGA_QA_DEPLOYMENT_SHA:targetSha,
 GARCILOGA_QA_ENV_CONFIRMED:'1'
},{sha:targetSha,clean:true});
const guarded=e.VERCEL_ENV==='preview'&&
 e.VERCEL_GIT_COMMIT_REF==='feat/nara-qa-master-modular-certification-20261031'&&
 e.CODEZERO_ENVIRONMENT==='sandbox'&&e.GARCILOGA_QA_MASTER_ATTEST==='1'&&
 e.CODEZERO_SANDBOX_PROJECT_REF===QA_REF&&e.NEXT_PUBLIC_SUPABASE_URL===QA_URL&&
 /^[0-9a-f]{40}$/i.test(runnerSha??'')&&/^[0-9a-f]{40}$/i.test(targetSha??'')&&
 runnerSha!==targetSha&&target&&e.VERCEL_OIDC_TOKEN?.length>80&&
 e.GARCILOGA_QA_FIXTURE_AGENT_KEY?.length>=48;
if(!guarded){
 console.error('NARA_QA_SANDBOX_BROWSER BLOCKED · QA_BRANCH_CREDENTIAL_OR_TARGET_GUARD');process.exit(2);
}
if(!await verifyServerAttestation(target,targetSha,{oidcToken:e.VERCEL_OIDC_TOKEN})){
 console.error('NARA_QA_SANDBOX_BROWSER BLOCKED · TARGET_QA_OIDC_ATTESTATION_REJECTED');process.exit(2);
}
let sandbox=null,finished=false,stage='SDK';
try{
 // SDK is installed in an isolated ephemeral directory, never added to the
 // application's runtime dependencies or production package-lock.
 const sdkDir='/tmp/nara-qa-sandbox-sdk';
 mkdirSync(sdkDir,{recursive:true});
 const install=spawnSync('npm',['install','--prefix',sdkDir,'--no-save',
  '--no-package-lock','--ignore-scripts','--no-audit','--no-fund',
  '@vercel/sandbox@3.9.1'],{encoding:'utf8',stdio:'ignore',timeout:120000});
 if(install.status!==0)throw Error('SDK_INSTALL_FAILED');
 const {createRequire}=await import('node:module');
 const req=createRequire(sdkDir+'/package.json');
 const pkg=req.resolve('@vercel/sandbox');
 const sdk=await import(pathToFileURL(pkg).href);
 const Sandbox=sdk.Sandbox??sdk.default?.Sandbox;
 if(!Sandbox)throw Error('SDK_MISSING');
 stage='CREATE';
 sandbox=await Sandbox.create({
  projectId:e.VERCEL_PROJECT_ID,
  persistent:false,resources:{vcpus:2},
  timeout:720000,
  networkPolicy:{mode:'allow-all'},
  env:{
   GARCILOGA_QA_BROWSER_E2E:'1',
   VERCEL_ENV:'preview',
   VERCEL_GIT_COMMIT_REF:e.VERCEL_GIT_COMMIT_REF,
   VERCEL_GIT_COMMIT_SHA:runnerSha,
   CODEZERO_ENVIRONMENT:'sandbox',
   GARCILOGA_QA_MASTER_ATTEST:'1',
   CODEZERO_SANDBOX_PROJECT_REF:QA_REF,
   NEXT_PUBLIC_SUPABASE_URL:QA_URL,
   GARCILOGA_QA_BROWSER_TARGET_URL:target.origin,
   GARCILOGA_QA_BROWSER_TARGET_HOST:target.hostname,
   GARCILOGA_QA_BROWSER_TARGET_SHA:targetSha,
   GARCILOGA_QA_BROWSER_TARGET_DEPLOYMENT_ID:e.GARCILOGA_QA_BROWSER_TARGET_DEPLOYMENT_ID,
   // Nonfunctional broker placeholder. The actual QA-only fixture-agent token
   // is injected only for POST /api/qa-master/fixtures, never inside the VM.
   GARCILOGA_QA_FIXTURE_AGENT_KEY:'QA_BROKER_ONLY_'+randomBytes(32).toString('hex')
  },
  tags:{environment:'qa',purpose:'nara-auth-browser'}
 });
 const command=async(id,cmd,args,options={})=>{
  const r=await sandbox.runCommand({cmd,args,...options});
  if(r.exitCode!==0)throw Error(id+'_FAILED');
 };
 stage='WORKSPACE';
 // New Vercel Sandboxes start in /vercel; an explicit cwd must exist
 // before any install command is run. This is safe before credentials.
 await command('WORKSPACE','mkdir',['-p','/vercel/sandbox/scripts','/vercel/sandbox/lib/qa-master']);
 stage='DEPENDENCIES';
 // No secrets have been routed to the VM. Only public packages can download.
 await command('DEPENDENCY_INSTALL','npm',['install','--ignore-scripts','--no-audit','--no-fund',
  '--no-save','@playwright/test@1.62.1','@supabase/supabase-js@2.118.0'],
  {cwd:'/vercel/sandbox'});
 stage='HOST_IDENTIFICATION';
 // Vercel's public images can change. Detect the actual OS in the VM,
 // do not assume Amazon Linux from an older Sandbox reference.
 const probe=await sandbox.runCommand({cmd:'bash',args:[
  '-lc','. /etc/os-release; printf "%s" "$ID"'
 ]});
 if(probe.exitCode!==0)throw Error('HOST_DETECTION_FAILED');
 const host=(await probe.stdout()).trim();
 stage='CHROMIUM_DEPENDENCIES';
 if(host==='ubuntu'||host==='debian'){
  // Root installs apt libraries. Install Playwright's browser separately
  // as the ordinary VM user to avoid a root-only browser cache.
  await command('CHROMIUM_LIBRARIES','bash',
   ['-lc','npx playwright install-deps chromium'],
   {cwd:'/vercel/sandbox',sudo:true});
 }else if(['amzn','fedora','rhel'].includes(host)){
  await command('CHROMIUM_LIBRARIES','dnf',['install','-y',
   'alsa-lib','at-spi2-atk','atk','cairo','cups-libs','dbus-libs',
   'libXcomposite','libXdamage','libXrandr','libxkbcommon',
   'mesa-libgbm','nspr','nss','pango'],{sudo:true});
 }else{
  throw Error('UNSUPPORTED_CHROMIUM_HOST');
 }
 stage='CHROMIUM';
 await command('CHROMIUM_INSTALL','bash',['-lc','npx playwright install --only-shell chromium'],
  {cwd:'/vercel/sandbox'});
 stage='COPY_AUDITED_SOURCE';
 // QA source is copied into the absolute workspace created above.
 const files=['scripts/qa-master-browser-smoke.mjs','lib/qa-master/provision.mjs',
  'lib/qa-master/target.mjs','lib/qa-master/catalog.mjs'];
 await sandbox.writeFiles(files.map(path=>({path,content:readFileSync(resolve(repo,path))})));
 stage='BROKER';
 // Credentials are held by Vercel's outbound network transformer, never
 // available inside the Sandbox. Egress to npm and all other hosts is now denied.
 await sandbox.updateNetworkPolicy({allow:{
  [target.hostname]:[
   {match:{path:{exact:'/api/qa-master/fixtures'},method:['POST']},
    transform:[{headers:{
     'x-vercel-trusted-oidc-idp-token':e.VERCEL_OIDC_TOKEN,
     Authorization:'Bearer '+e.GARCILOGA_QA_FIXTURE_AGENT_KEY
    }}]},
   // Protected preview GETs, login and logout receive OIDC only, not the
   // fixture-agent credential. A wrong endpoint must never inherit it.
   {transform:[{headers:{
    'x-vercel-trusted-oidc-idp-token':e.VERCEL_OIDC_TOKEN
   }}]}
  ],
  // Frontend QA Supabase calls have only their normal publishable-key scope.
  [new URL(QA_URL).hostname]:[]
 }});
 stage='REAL_CHROMIUM';
 const attempt=await sandbox.runCommand({cmd:'node',
  args:['scripts/qa-master-browser-smoke.mjs'],cwd:'/vercel/sandbox'});
 // Only the explicit allowlisted summary is forwarded into Vercel logs.
 const summary=(await attempt.stdout()).split('\n').find(line=>
  /^NARA_QA_BROWSER_E2E (?:PASS|FAIL|BLOCKED) · target=[a-f0-9]{12} · checks=/.test(line));
 console.log(summary??'NARA_QA_BROWSER_E2E BLOCKED · SUMMARY_NOT_VERIFIABLE');
 const evidence=await sandbox.readFileToBuffer({path:'reports/qa-master/browser-evidence.json'});
 let parsed;
 try{parsed=JSON.parse(evidence?.toString('utf8')??'');}catch{throw Error('EVIDENCE_MISSING');}
 if(parsed?.schemaVersion!==1||parsed?.runnerSha!==runnerSha||
    parsed.targetSha!==targetSha||parsed.certified!==false||
    !Array.isArray(parsed.checks)||parsed.checks.some(x=>
      !['PASS','FAIL','BLOCKED'].includes(x.status))||
    parsed.teardown!=='PASS')throw Error('EVIDENCE_OR_TEARDOWN_UNVERIFIED');
 const checks=parsed.checks.map(x=>x.id+':'+x.status).join(',');
 console.log('NARA_QA_SANDBOX_BROWSER '+parsed.overall+' · checks='+checks+
  ' · teardown='+parsed.teardown+' · source='+runnerSha.slice(0,12));
 finished=attempt.exitCode===0&&parsed.overall==='PASS';
 if(!finished)process.exitCode=2;
}catch(err){
 // Never print tokens, raw error strings, subprocess stdout or PII.
 console.error('NARA_QA_SANDBOX_BROWSER BLOCKED · stage='+stage+
  ' · code='+(['SDK_INSTALL_FAILED','SDK_MISSING','EVIDENCE_MISSING',
  'EVIDENCE_OR_TEARDOWN_UNVERIFIED'].includes(err?.message)?err.message:'REMOTE_RUNNER_UNAVAILABLE'));
 process.exitCode=2;
}finally{
 if(sandbox){
  try{await sandbox.stop();console.log('NARA_QA_SANDBOX_STOP PASS');}
  catch{console.error('NARA_QA_SANDBOX_STOP BLOCKED');process.exitCode=2;}
 }
}
