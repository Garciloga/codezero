import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const path=new URL('../scripts/qa-master-contract-matrix.mjs',import.meta.url);
const code=readFileSync(path,'utf8');
test('production cannot run the QA unit matrix against external services',()=>{
 const r=spawnSync(process.execPath,[fileURLToPath(path)],{
  encoding:'utf8',timeout:8000,env:{PATH:process.env.PATH??'',VERCEL_ENV:'production'}
 });
 assert.equal(r.status,0,r.stderr);
 assert.match(r.stdout,/SKIPPED/);
});
test('the matrix discovers tests from every QA module and executes rather than guessing',()=>{
 assert.match(code,/QA_MODULES\.flatMap\(m=>m\.unit\)/);
 assert.match(code,/spawnSync\(process\.execPath,\['--experimental-strip-types','--test',file\]/);
 assert.match(code,/distinctTestFiles:safeFiles\.length/);
 assert.match(code,/unitStatus:status/);
});
test('contract matrix does not read credentials or claim certification',()=>{
 assert.match(code,/NEXT_PUBLIC_SUPABASE_URL:'http:\/\/127\.0\.0\.1:5495'/);
 assert.match(code,/SUPABASE_SECRET_KEY:'validation-placeholder'/);
 assert.doesNotMatch(code,/e\.SUPABASE_SECRET_KEY|e\.STRIPE_SECRET_KEY|https:\/\/kwfzhpapvpdatdfwhouf/);
 assert.match(code,/browserE2ECertified:false,productionAuthorized:false/);
 assert.match(code,/GARCILOGA_QA_CONTRACTS_STRICT==='1'/);
});
