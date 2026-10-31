import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const path=fileURLToPath(new URL('../scripts/qa-master-anonymous-browser.mjs',import.meta.url));
const src=readFileSync(path,'utf8');

test('anonymous smoke is inert in normal builds and production',()=>{
 const r=spawnSync(process.execPath,[path],{encoding:'utf8',timeout:10000,
  env:{PATH:process.env.PATH??'',VERCEL_ENV:'production',
   CODEZERO_ENVIRONMENT:'production',GARCILOGA_QA_ANON_BROWSER:'0'}});
 assert.equal(r.status,0,r.stderr);
 assert.match(r.stdout,/SKIPPED/);
});
test('anonymous runner requires exact, attested QA origin and single share token',()=>{
 for(const marker of ['validatedQAPreview','QA_PROJECT_REF',
  "env.CODEZERO_ENVIRONMENT==='sandbox'","env.VERCEL_ENV==='preview'",
  'share.origin===target.origin', "share.searchParams.has('_vercel_share')",
  "obj?.environment!=='qa'","obj?.sha!==sha"])
  assert.ok(src.includes(marker),marker);
 assert.doesNotMatch(src,/garciloga\.com|STRIPE_SECRET_KEY/);
});
test('no writes, no captures, no sensitive session or user information in evidence',()=>{
 assert.ok(src.includes("['GET','HEAD'].includes(request.method())"));
 assert.ok(src.includes('return route.abort()'));
 assert.ok(src.includes("certified:false,fixtureCreated:false"));
 assert.ok(src.includes("certified=false"));
 assert.doesNotMatch(src,/storageState\s*\(|screenshot\s*\(|tracing\.|page\.content\s*\(/);
 assert.doesNotMatch(src,/JSON\.stringify\(\s*(?:share|env|context|page)\b/);
});
test('covers five authenticated route boundaries as anonymous browser',()=>{
 for(const path of ['/profile','/admin','/help/tickets','/notifications','/dashboard','/inicio'])
  assert.ok(src.includes("path:'"+path+"'"),path);
 assert.ok(src.includes("finalPath==='/login'"));
 assert.ok(src.includes("await page.waitForURL(url=>url.pathname==='/login'"));
 assert.ok(src.includes("input[name=\"password\"]"));
 assert.ok(src.includes('[401,403,404].includes(code)'));
});
test('runner parses on node',()=>{
 const r=spawnSync(process.execPath,['--check',path],{encoding:'utf8',timeout:10000});
 assert.equal(r.status,0,r.stderr);
});
