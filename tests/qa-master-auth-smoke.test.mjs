import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const file=new URL('../scripts/qa-master-auth-smoke.mjs',import.meta.url);
const source=readFileSync(file,'utf8');
test('real QA Auth smoke is opt-in and inert in all non-QA builds',()=>{
 const r=spawnSync(process.execPath,[fileURLToPath(file)],{encoding:'utf8',timeout:7000,env:{
  PATH:process.env.PATH??'',VERCEL_ENV:'production',
  NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'
 }});
 assert.equal(r.status,0,r.stderr);
 assert.match(r.stdout,/SKIPPED/);
});
test('real QA run is restricted to exact isolated branch and Supabase QA',()=>{
 for(const marker of [
  'GARCILOGA_QA_MASTER_AUTH_SMOKE',
  "env.VERCEL_ENV==='preview'",
  'env.VERCEL_GIT_COMMIT_REF===branch',
  "env.CODEZERO_ENVIRONMENT==='sandbox'",
  'env.NEXT_PUBLIC_SUPABASE_URL===QA_URL',
  'env.CODEZERO_SANDBOX_PROJECT_REF===QA_REF',
  'env.GARCILOGA_QA_MASTER_ATTEST',
  'admin.auth.admin.listUsers',
  'provisionFixture(admin',
  'cleanupFixture(admin',
  'auth.signOut()',
  'QA_CROSS_ORGANIZATION_RLS_LEAK'
 ])assert.ok(source.includes(marker),marker);
 assert.doesNotMatch(source,/https:\/\/kwfzhpapvpdatdfwhouf|process\.env\.STRIPE_SECRET_KEY|@gmail\.com|console\.log\(.*password/);
});
test('script syntax passes node parser without contacting QA',()=>{
 const r=spawnSync(process.execPath,['--check',fileURLToPath(file)],{encoding:'utf8',timeout:7000});
 assert.equal(r.status,0,r.stderr);
});
