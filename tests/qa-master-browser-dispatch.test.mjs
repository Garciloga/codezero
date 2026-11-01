import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const entry=new URL('../scripts/qa-master-browser-dispatch.mjs',import.meta.url);
const src=readFileSync(entry,'utf8');
test('QA build defaults to disabled local browser; no network or users',()=>{
 const r=spawnSync(process.execPath,[fileURLToPath(entry)],{
  encoding:'utf8',timeout:8000,env:{PATH:process.env.PATH??''}
 });
 assert.equal(r.status,0,r.stderr);
 assert.match(r.stdout,/NARA_QA_BROWSER_E2E SKIPPED/);
});
test('remote opt-in triggers guarded remote preflight, not the local browser',()=>{
 const r=spawnSync(process.execPath,[fileURLToPath(entry)],{
  encoding:'utf8',timeout:8000,env:{
   PATH:process.env.PATH??'',GARCILOGA_QA_BROWSER_AUTORUN:'1',
   VERCEL_ENV:'production'
  }
 });
 assert.equal(r.status,2,r.stderr);
 assert.match(r.stderr,/QA_PREVIEW_GUARDS_OR_IMAGE_NOT_READY/);
 assert.doesNotMatch(r.stdout,/NARA_QA_BROWSER_E2E SKIPPED/);
});
test('dispatcher selects exactly one engine and has no direct privileges',()=>{
 assert.match(src,/remote\?'scripts\/qa-master-autonomous-browser.mjs':'scripts\/qa-master-browser-smoke.mjs'/);
 assert.doesNotMatch(src,/SUPABASE_SECRET_KEY|STRIPE_SECRET_KEY|vercel deploy|git push/);
});
