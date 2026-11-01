import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {validatedQAPreview,verifyPrivateFileTarget,verifyServerAttestation} from '../lib/qa-master/target.mjs';
const sha='a'.repeat(40);
const valid={
 GARCILOGA_QA_BASE_URL:'https://codezero-qa-abc-codezerov1.vercel.app',
 GARCILOGA_QA_APPROVED_HOST:'codezero-qa-abc-codezerov1.vercel.app',
 GARCILOGA_QA_PROJECT_REF:'lfbviwinvgcydgcpfezp',
 GARCILOGA_QA_DEPLOYMENT_SHA:sha,
 GARCILOGA_QA_DEPLOYMENT_ID:'dpl_abcdefgh12345678',
 GARCILOGA_QA_ENV_CONFIRMED:'1'
};
test('Preview guard refuses live domains, SHA drift, unconfirmed bindings and dirty trees',()=>{
 assert.ok(validatedQAPreview(valid,{sha,clean:true}));
 for(const change of [
  {GARCILOGA_QA_BASE_URL:'https://garciloga.com',GARCILOGA_QA_APPROVED_HOST:'garciloga.com'},
  {GARCILOGA_QA_BASE_URL:'https://codezero-git-main-codezerov1.vercel.app',GARCILOGA_QA_APPROVED_HOST:'codezero-git-main-codezerov1.vercel.app'},
  {GARCILOGA_QA_BASE_URL:'http://codezero-qa-abc-codezerov1.vercel.app'},
  {GARCILOGA_QA_BASE_URL:'https://evil.example.invalid'},
  {GARCILOGA_QA_PROJECT_REF:'kwfzhpapvpdatdfwhouf'},
  {GARCILOGA_QA_DEPLOYMENT_ID:'unknown'},
  {GARCILOGA_QA_DEPLOYMENT_SHA:'b'.repeat(40)},
  {GARCILOGA_QA_ENV_CONFIRMED:'0'}
 ])assert.equal(validatedQAPreview({...valid,...change},{sha,clean:true}),null);
 assert.equal(validatedQAPreview(valid,{sha,clean:false}),null);
});
test('real captured sessions must stay outside repository',()=>{
 assert.equal(verifyPrivateFileTarget('/codezero/reports/qa-master/foo.json','/codezero'),false);
 assert.equal(verifyPrivateFileTarget('/private/nara-qa-session.json','/codezero'),true);
 assert.equal(verifyPrivateFileTarget('../outside.json','/codezero'),false);
});
test('capture helper restricts browser network to login and stores only private state',()=>{
 const src=readFileSync(new URL('../scripts/qa-master-capture.mjs',import.meta.url),'utf8');
 for(const p of ['validatedQAPreview','validateManifest','verifyPrivateFileTarget','lstatSync','chromium.launch','ctx.storageState','mode:0o600']){
  assert.ok(src.includes(p),p);
 }
 assert.match(src,/u\.origin!==target\.origin/);
 assert.match(src,/req\.method\(\)==='POST'&&u\.pathname==='\/api\/auth\/login'/);
 assert.doesNotMatch(src,/createUser|deleteUser|auth\.admin|stripe\.checkout|https:\/\/garciloga\.com/);
 const check=spawnSync(process.execPath,['--check',fileURLToPath(new URL('../scripts/qa-master-capture.mjs',import.meta.url))],{encoding:'utf8',timeout:7000});
 assert.equal(check.status,0,check.stderr);
});

test('attestation verifies SHA and QA project from server, never from client-set flags alone',async()=>{
 const target=validatedQAPreview(valid,{sha,clean:true});
 const makeFetch=body=>async()=>({status:200,headers:{get:()=> 'application/json'},json:async()=>body});
 const correct={schemaVersion:1,environment:'qa',projectRef:'lfbviwinvgcydgcpfezp',sha};
 assert.equal(await verifyServerAttestation(target,sha,{fetcher:makeFetch(correct)}),true);
 assert.equal(await verifyServerAttestation(target,sha,{fetcher:makeFetch({...correct,projectRef:'kwfzhpapvpdatdfwhouf'})}),false);
 assert.equal(await verifyServerAttestation(target,sha,{fetcher:makeFetch({...correct,sha:'b'.repeat(40)})}),false);
 assert.equal(await verifyServerAttestation(target,sha,{fetcher:async()=>({status:404})}),false);
 assert.equal(await verifyServerAttestation(target,sha,{fetcher:async()=>{throw Error('SSO');}}),false);
 const route=readFileSync(new URL('../app/api/qa-master/attestation/route.ts',import.meta.url),'utf8');
 for(const key of ['VERCEL_ENV','CODEZERO_ENVIRONMENT','GARCILOGA_QA_MASTER_ATTEST','NEXT_PUBLIC_SUPABASE_URL','VERCEL_GIT_COMMIT_SHA'])
  assert.ok(route.includes(key),key);
 assert.match(route,/status:404/);
 assert.match(route,/SUPABASE_SECRET_KEY/);
 assert.match(route,/auth\.admin\.listUsers/);
 assert.match(route,/blocked\("QA_ADMIN_REJECTED"\)/);
 assert.doesNotMatch(route,/console\.log|console\.error|GARCILOGA_QA_SERVICE_ROLE_KEY|STRIPE_SECRET_KEY/);
 const runner=readFileSync(new URL('../scripts/qa-master.mjs',import.meta.url),'utf8');
 const capture=readFileSync(new URL('../scripts/qa-master-capture.mjs',import.meta.url),'utf8');
 assert.match(runner,/!serverAttested/);
 assert.match(capture,/!serverAttested/);
});
